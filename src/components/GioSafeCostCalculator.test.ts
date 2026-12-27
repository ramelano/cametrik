import { describe, expect, it } from "vitest";
import { catalogAccessoryOptions, catalogCostDefaults } from "./GioSafeCostCalculator";
import { accessoryQuantityKind, accessorySelectionTotal } from "./GioSafeAccessoryPicker";
import type { GioSafeCatalogRow, GioSafePriceCatalog } from "../lib/giosafe-price-catalog";

const rate=(netUnitPrice:number)=>({netUnitPrice,vatRate:20,grossUnitPrice:Math.round(netUnitPrice*120)/100});
const row=(code:string,name:string,kind:GioSafeCatalogRow["kind"],unit:GioSafeCatalogRow["unit"],net:number):GioSafeCatalogRow=>({code,name,kind,unit,kgPerM:kind==="profile"?1:0,stockMm:kind==="profile"?7000:0,...rate(net)});
const catalog:GioSafePriceCatalog={version:1,currency:"TRY",sourceDate:"2026-01-01",finishes:{"Eloksal":[row("E-M","Other motor","motor","piece",999)],"Bronz":[],"Antrasit Gri":[row("A-01","Unrelated profile","profile","kg",111),row("A-M","Test motor","motor","piece",123),row("A-R","Test remote","remote","piece",24),row("A-L","Test seal","accessory","m",2.5),row("A-U","Unknown unit","accessory","unknown",45)],"Pres":[],"RAL":[]},
  glass:[{glassType:"4+12+4",glassColor:"Füme+Şeffaf",unit:"m2",sourceDate:"2026-01-01",...rate(537.25)}],
  calibratedProfileRates:[{finish:"Antrasit Gri",scope:"153-15-03",unit:"kg",sourceDate:"2026-01-01",...rate(71.42)}]};
const item={seriesId:"giosafe-giyotin",glassType:"4+12+4",glassColor:"Füme+Şeffaf",aluminumColor:"Antrasit Gri"};

describe("private catalogue cost defaults",()=>{
  it("uses only exact glass layer order and separate 03 project tariff",()=>{
    expect(catalogCostDefaults([item],catalog)).toEqual({glass:"537,25",aluminum:"71,42"});
    expect(catalogCostDefaults([{...item,glassColor:"Şeffaf+Füme"}],catalog)).toEqual({glass:"",aluminum:"71,42"});
    expect(catalogCostDefaults([item,{...item,glassColor:"Şeffaf+Füme"}],catalog)).toEqual({glass:"",aluminum:"71,42"});
    expect(catalogCostDefaults([item],{...catalog,calibratedProfileRates:[]})).toEqual({glass:"537,25",aluminum:""});
    expect(catalogCostDefaults([{...item,aluminumColor:"Eloksal"}],catalog)).toEqual({glass:"",aluminum:""});
    expect(catalogCostDefaults([item],null)).toEqual({glass:"",aluminum:""});
  });
  it("takes edited prices without falling back to old examples",()=>{
    const changed={...catalog,glass:[{...catalog.glass[0],...rate(600)}],calibratedProfileRates:catalog.calibratedProfileRates?.map(r=>({...r,...rate(82)}))};
    expect(catalogCostDefaults([item],changed)).toEqual({glass:"600",aluminum:"82"});
  });
  it("uses only selected finish's non-profiles; quantity is explicit",()=>{
    const options=catalogAccessoryOptions(catalog);
    expect(options.map(o=>o.id)).toEqual(["A-M","A-R","A-L","A-U"]);
    expect(options.map(o=>o.unit)).toEqual(["adet","adet","m",null]);
    expect(accessorySelectionTotal([{...options[0],quantity:"2"},{...options[1],quantity:"3"},{...options[2],quantity:"1,5"}])).toBe(321.75);
    expect(accessorySelectionTotal([{...options[0],quantity:"1,5"}])).toBeNull();
    expect(accessorySelectionTotal([{...options[2],quantity:""}])).toBeNull();
    expect(accessorySelectionTotal([{...options[3],quantity:"1"}])).toBeNull();
    expect(accessorySelectionTotal([{...options[0],quantity:"0"}])).toBeNull();
    expect(accessoryQuantityKind("unknown")).toBeNull();
    expect(accessorySelectionTotal([])).toBeNull();
  });
});
