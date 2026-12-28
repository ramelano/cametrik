import {describe,it,expect} from "vitest";
import {GIOSAFE_FINISHES,normalizeGioSafePriceCatalog,getGioSafeCatalogRow,getGioSafeGlassRate,getGioSafeUniformProfileRate,getGioSafeCalibratedProfileRate,setGioSafeCalibratedProfileRate,setGioSafeCatalogPrice,setGioSafeGlassRate,applyGioSafeCatalogOverrides,setGioSafeAccessoryMotorAllowance,type GioSafePriceCatalog,type GioSafeCatalogRow} from "../giosafe-price-catalog";

// Entirely synthetic fixtures: no tenant-supplied business prices in source.
const profile:GioSafeCatalogRow={code:"SYN-01",name:"Synthetic profile",kind:"profile",unit:"kg",kgPerM:1.23,stockMm:6000,netUnitPrice:100,vatRate:10,grossUnitPrice:110};
const piece:GioSafeCatalogRow={code:"SYN-02",name:"Synthetic item",kind:"accessory",unit:"piece",kgPerM:0,stockMm:0,netUnitPrice:30,vatRate:10,grossUnitPrice:33};
const fixture=():GioSafePriceCatalog=>({
 version:1,sourceDate:"2025-01-01",currency:"TRY",finishes:Object.fromEntries(GIOSAFE_FINISHES.map(f=>[f,[{...profile},{...piece},{...profile,code:"SYN-03"}]])) as GioSafePriceCatalog["finishes"],
 glass:[{glassType:"Synthetic glass",glassColor:"A+B",unit:"m2",sourceDate:"2025-01-01",netUnitPrice:40,vatRate:10,grossUnitPrice:44}],
});
describe("private Gio-Safe catalogue schema",()=>{
 it("normalizes all finish rows and drops any unrelated metadata without altering printed net/gross",()=>{
   const c=fixture();
   const input={...c,contact:"unrelated metadata",finishes:{...c.finishes,Pres:[{...profile,grossUnitPrice:110.01,secret:"drop"},{...piece}]}};
   const normalized=normalizeGioSafePriceCatalog(input)!;
   expect(normalized.finishes.Pres[0]).toEqual({...profile,grossUnitPrice:110.01});
   expect(JSON.stringify(normalized)).not.toContain("unrelated metadata");
   expect(JSON.stringify(normalized)).not.toContain("secret");
 });
 it("rejects invalid date, secret extra finish, duplicate code, invalid price, wrong gross and missing profile mass",()=>{
   expect(normalizeGioSafePriceCatalog({...fixture(),sourceDate:"2025-02-30"})).toBeNull();
   const c=fixture();
   expect(normalizeGioSafePriceCatalog({...c,finishes:{...c.finishes,unknown:[]}})).toBeNull();
   for(const changed of [[profile,profile],[{...profile,netUnitPrice:-1}],[{...profile,grossUnitPrice:99}],[{...profile,kgPerM:0}],[{...profile,stockMm:1.5}],[{...profile,netUnitPrice:"100"}],[{...profile,code:"__proto__"}]]){
     expect(normalizeGioSafePriceCatalog({...c,finishes:{...c.finishes,Pres:changed}})).toBeNull();
   }
   expect(normalizeGioSafePriceCatalog({...c,glass:[c.glass[0],c.glass[0]]})).toBeNull();
 });
 it("keeps finish/code and glass color order exact, never substitutes another row",()=>{
   const c=fixture();
   expect(getGioSafeCatalogRow(c,"Eloksal","SYN-01")).toEqual(profile);
   expect(getGioSafeCatalogRow(c,"Eloksal","SYN-001")).toBeUndefined();
   expect(getGioSafeGlassRate(c,"Synthetic glass","B+A")).toBeUndefined();
   expect(getGioSafeGlassRate(c,"Synthetic glass","A+B")?.netUnitPrice).toBe(40);
 });
 it("updates just one finish/code, recalculates gross and rejects invalid inputs",()=>{
   const c=fixture();
   const next=setGioSafeCatalogPrice(c,"Bronz","SYN-01",123.5,20)!;
   expect(getGioSafeCatalogRow(next,"Bronz","SYN-01")).toEqual({...profile,netUnitPrice:123.5,vatRate:20,grossUnitPrice:148.2});
   expect(c.finishes.Bronz[0].netUnitPrice).toBe(100);
   expect(next.finishes.Eloksal[0].netUnitPrice).toBe(100);
   expect(setGioSafeCatalogPrice(c,"Bronz","missing",200)).toBeNull();
   expect(setGioSafeCatalogPrice(c,"Bronz","SYN-01",10.123)).toBeNull();
   expect(setGioSafeCatalogPrice(c,"Bronz","SYN-01",100,101)).toBeNull();
   expect(normalizeGioSafePriceCatalog(next)).toEqual(next);
   expect(getGioSafeUniformProfileRate(c,"Bronz")).toBe(100);
   expect(getGioSafeUniformProfileRate(next,"Bronz")).toBeUndefined();
 });
 it("adds only an explicit new matching glass rate and retains existing VAT when edited",()=>{
   const c=fixture();
   expect(setGioSafeGlassRate(c,"Synthetic glass","B+A",55)).toBeNull();
   const next=setGioSafeGlassRate(c,"Synthetic glass","B+A",55,10,"2025-02-02")!;
   expect(next.glass).toHaveLength(2);
   expect(getGioSafeGlassRate(next,"Synthetic glass","B+A")?.grossUnitPrice).toBe(60.5);
   expect(getGioSafeGlassRate(next,"Synthetic glass","A+B")?.netUnitPrice).toBe(40);
   expect(setGioSafeGlassRate(next,"Synthetic glass","B+A",60)?.glass[1].vatRate).toBe(10);
 });
 it("uses only an explicitly documented 03 tariff, separate from same-finish catalogue prices",()=>{
   const c=fixture();
   expect(getGioSafeUniformProfileRate(c,"Antrasit Gri")).toBe(100);
   expect(getGioSafeCalibratedProfileRate(c,"Antrasit Gri")).toBeUndefined();
   expect(setGioSafeCalibratedProfileRate(c,"Antrasit Gri",200)).toBeNull();
   const next=setGioSafeCalibratedProfileRate(c,"Antrasit Gri",200,10,"2025-03-01")!;
   expect(getGioSafeCalibratedProfileRate(next,"Antrasit Gri")).toEqual({finish:"Antrasit Gri",scope:"153-15-03",unit:"kg",sourceDate:"2025-03-01",netUnitPrice:200,vatRate:10,grossUnitPrice:220});
   expect(getGioSafeCalibratedProfileRate(next,"Bronz")).toBeUndefined();
   expect(getGioSafeUniformProfileRate(next,"Antrasit Gri")).toBe(100);
   expect(normalizeGioSafePriceCatalog(next)).toEqual(next);
   expect(normalizeGioSafePriceCatalog({...next,calibratedProfileRates:[next.calibratedProfileRates![0],next.calibratedProfileRates![0]]})).toBeNull();
   expect(normalizeGioSafePriceCatalog({...next,calibratedProfileRates:[{...next.calibratedProfileRates![0],scope:"153-15-01"}]})).toBeNull();
 });
 it("applies exact overrides atomically, failing invalid and duplicate edits",()=>{
   const c=fixture();
   const edit={finish:"RAL" as const,code:"SYN-01",netUnitPrice:0};
   expect(applyGioSafeCatalogOverrides(c,[edit,edit])).toBeNull();
   expect(applyGioSafeCatalogOverrides(c,[edit,{...edit,code:"missing"}])).toBeNull();
   expect(applyGioSafeCatalogOverrides(c,[edit])?.finishes.RAL[0].netUnitPrice).toBe(0);
   expect(c.finishes.RAL[0].netUnitPrice).toBe(100);
 });
});

describe("estimated motor and accessory defaults",()=>{
  it("validates source geometry, keeps default private and supports explicit net edits",()=>{
    const allowance={netPerSystem:1234.56,sourceDate:"2025-01-01",sourceWidthMm:2800,sourceHeightMm:2301};
    const source={...fixture(),accessoryMotorAllowance:allowance};
    expect(normalizeGioSafePriceCatalog(source)).toEqual(source);
    expect(normalizeGioSafePriceCatalog({...source,accessoryMotorAllowance:{...allowance,netPerSystem:0}})).toBeNull();
    expect(normalizeGioSafePriceCatalog({...source,accessoryMotorAllowance:{...allowance,sourceWidthMm:-1}})).toBeNull();
    expect(setGioSafeAccessoryMotorAllowance(source,1500)?.accessoryMotorAllowance).toEqual({...allowance,netPerSystem:1500});
    expect(source.accessoryMotorAllowance.netPerSystem).toBe(1234.56);
    expect(setGioSafeAccessoryMotorAllowance(source,0)).toBeNull();
  });
});
