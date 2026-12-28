import {describe,expect,it} from "vitest";
import {automaticGioSafeCost,estimateGioSafeAccessories} from "../giosafe-automatic-cost";
import {gioSafeConsumptionPlan} from "../giosafe-consumption-cost";
import {matchingGioSafeReference} from "../giosafe-reference";
import {studioProfit} from "../studio-profit";
import {calcQuoteTotals} from "../pricing";
import {DEFAULT_WORKSHOP_SETTINGS} from "../workshop-settings";
import type {GioSafePriceCatalog,GioSafeCatalogRow} from "../giosafe-price-catalog";
const item={seriesId:"giosafe-giyotin",mechType:"giyotin",glassType:"4+12+4",glassColor:"Şeffaf+Füme",aluminumColor:"Antrasit Gri",panels:3,openingDirection:"Yukarı Açılır",motorized:true,angleDeg:0,widthCm:400,heightCm:270,quantity:4,unitPrice:13300};
const items=[item,{...item,widthCm:325,quantity:2}];
const rates=(netUnitPrice:number)=>({netUnitPrice,vatRate:0,grossUnitPrice:netUnitPrice});
const catalog:GioSafePriceCatalog={version:1,currency:"TRY",sourceDate:"2026-01-01",finishes:{Eloksal:[],Bronz:[],"Antrasit Gri":[],Pres:[],RAL:[]},
  glass:[{glassType:"4+12+4",glassColor:"Füme+Şeffaf",unit:"m2",sourceDate:"2026-01-01",...rates(500)}],
  calibratedProfileRates:[{finish:"Antrasit Gri",scope:"153-15-03",unit:"kg",sourceDate:"2026-01-01",...rates(70)}]};
const series=[{id:"giosafe-giyotin",mechType:"giyotin",baseCostPerM2:8400,weightPerM2:5.6}];
const settings={workshop:DEFAULT_WORKSHOP_SETTINGS,travelCost:0,teamSize:2,workDays:1,dailyAllowance:1500,glassPricePerM2:850,aluminumKgPrice:450,requiresExplicitMaterial:true};
describe("broad financial-only Gio-Safe estimate",()=>{
  it("handles the exact 60.75 m² combined case without selecting a production reference",()=>{
    expect(gioSafeConsumptionPlan(items)).toMatchObject({exteriorM2:60.75,systems:6});
    expect(matchingGioSafeReference(item)?.id).toBe("giosafe-4000x2700-3-4+12+4-v1");
    expect("glassReferenceId" in item).toBe(false);
    const result=automaticGioSafeCost(items,{},catalog,100);
    expect(result.plan).toMatchObject({source:"giosafe-calibrated",exteriorM2:60.75,systems:6});
    expect(result.cost?.accessories).toBe(600);
    expect(result.cost!.total).toBeGreaterThan(600);
    expect(result.usedReverseGlassRate).toBe(true);
    expect(result.cost!.glass).toBeCloseTo(result.plan!.glassM2*500,2);
    const automatic={...result.cost!,extrapolated:true,usedReverseGlassRate:true,usedFinishProxy:false};
    const summary=studioProfit(items,series,{...settings,catalogMaterial:automatic},calcQuoteTotals(items));
    expect(summary.netSales).toBe(807975);expect(summary.material).toBeCloseTo(automatic.total,2);
    expect(summary.scrap).toBeCloseTo(automatic.scrap,2);expect(summary.costValid).toBe(true);
    expect(summary.estimate?.catalogMaterial).toEqual(automatic);
    const saved=studioProfit(items,series,{...settings,catalogMaterial:{...automatic,total:automatic.total+100,accessories:automatic.accessories+100}},calcQuoteTotals(items),summary.estimate);
    expect(saved.fromSavedEstimate).toBe(true);expect(saved.material).toBeCloseTo(automatic.total,2);
  });
  it("refuses missing allowances, unrelated colors, unsupported system and impossible stock fit",()=>{
    expect(automaticGioSafeCost(items,{},catalog,undefined).reason).toBe("accessories");
    expect(automaticGioSafeCost([{...item,glassColor:"Mavi"}],{},catalog,100).reason).toBe("glass");
    expect(automaticGioSafeCost([{...item,panels:4}],{},catalog,100).reason).toBe("geometry");
    expect(automaticGioSafeCost([{...item,widthCm:800}],{},catalog,100).reason).toBe("geometry");
    expect(automaticGioSafeCost(items,{},null,100).reason).toBe("catalog");
    const missing=studioProfit(items,series,settings,calcQuoteTotals(items));
    expect(missing.materialMissing).toBe(true);expect(missing.costValid).toBe(false);
    expect(missing.estimate).toBeNull();expect(missing.profit).toBeNaN();
    const manual=studioProfit(items,series,{...settings,materialOverride:50000},calcQuoteTotals(items));
    expect(manual.costValid).toBe(true);expect(manual.material).toBe(50000);expect(manual.scrap).toBe(0);
  });
});


describe("dynamic catalogue accessory consumption",()=>{
  const codes=["153-15-10-02","153-15-21-18","153-15-21-01","153-15-21-16","153-04-01-08","153-04-01-05"];
  const rows:GioSafeCatalogRow[]=codes.map((code,index)=>({code,name:"QA "+code,kind:"accessory",unit:index===0?"piece":"m",kgPerM:0,stockMm:0,...rates(index===0?100:10)}));
  const dynamic={...catalog,finishes:{...catalog.finishes,"Antrasit Gri":rows}};
  it("uses exact reference quantities and edited catalog amounts without allowance",()=>{
    const reference={...item,widthCm:280,heightCm:230.1,quantity:1};
    // 1 kit + 5.6 m, 1.374 m, 2.8 m, 10.472 m, 69.396 m flexible material.
    const expected=Math.round((100+10*(5.6+1.374+2.8+10.472+69.396))*100)/100;
    expect(estimateGioSafeAccessories([reference],dynamic,undefined)).toEqual({total:expected,basis:"catalog-rows"});
    const result=automaticGioSafeCost(items,{},dynamic,undefined);
    expect(result.cost?.accessories).toBeGreaterThan(expected*6);
    expect(result.accessoryBasis).toBe("catalog-rows");
    const edited={...dynamic,finishes:{...dynamic.finishes,"Antrasit Gri":rows.map((row,index)=>index===0?{...row,...rates(150)}:row)}};
    expect(automaticGioSafeCost(items,{},edited,undefined).cost!.accessories-result.cost!.accessories).toBeCloseTo(300,2);
  });
  it("uses a whole-project fallback only if any exact known price or unit is absent",()=>{
    const missing={...dynamic,finishes:{...dynamic.finishes,"Antrasit Gri":rows.slice(1)}};
    expect(estimateGioSafeAccessories(items,missing,123)).toEqual({total:738,basis:"allowance"});
    expect(estimateGioSafeAccessories(items,missing,undefined)).toBeNull();
    const unknownUnit={...dynamic,finishes:{...dynamic.finishes,"Antrasit Gri":rows.map((row,index)=>index===1?{...row,unit:"unknown" as const}:row)}};
    expect(estimateGioSafeAccessories(items,unknownUnit,123)).toEqual({total:738,basis:"allowance"});
  });
});
