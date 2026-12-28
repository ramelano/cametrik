import {describe,it,expect} from "vitest";
import {automaticGioSafeCost} from "../giosafe-automatic-cost";
import {gioSafeConsumptionPlan} from "../giosafe-consumption-cost";
import {DEFAULT_GIOSAFE_PROCUREMENT,GIOSAFE_EXCLUDED_MOTOR,gioSafeEquipmentChoices,gioSafeEquipmentCost,normalizeGioSafeProcurement,type GioSafeProcurement} from "../giosafe-procurement";
import {costSignature,readCostEstimate,studioProfit,planStudioTargetPrices} from "../studio-profit";
import {calcQuoteTotals} from "../pricing";
import {packWorkflowMeta,unpackWorkflowMeta,withQuoteRevision} from "../quote-workflow";
import {seedManualCutDraft,verifyManualCutList} from "../manual-cut-list";
import {DEFAULT_WORKSHOP_SETTINGS} from "../workshop-settings";
import type {GioSafeCatalogRow,GioSafePriceCatalog} from "../giosafe-price-catalog";

// Geometry from the 28 Dec six-system test; all tariffs below are synthetic.
const facade={seriesId:"giosafe-giyotin",mechType:"giyotin",glassType:"4+12+4",glassColor:"Şeffaf+Füme",aluminumColor:"Antrasit Gri",panels:3,openingDirection:"Yukarı Açılır",motorized:true,angleDeg:0,widthCm:400,heightCm:270,quantity:4,unitPrice:13300};
const items=[facade,{...facade,widthCm:325,quantity:2}];
const series=[{id:"giosafe-giyotin",mechType:"giyotin",baseCostPerM2:8400,weightPerM2:5.6}];
const rates=(netUnitPrice:number)=>({netUnitPrice,vatRate:20,grossUnitPrice:Math.round(netUnitPrice*120)/100});
const row=(code:string,kind:GioSafeCatalogRow["kind"],unit:GioSafeCatalogRow["unit"],price:number):GioSafeCatalogRow=>({code,name:"QA-"+code,kind,unit,kgPerM:0,stockMm:0,...rates(price)});
const syntheticRows=[
  row("153-15-10-02","accessory","piece",100),row("153-15-21-18","accessory","m",20),row("153-15-21-01","accessory","m",3),
  row("153-15-21-16","accessory","m",5),row("153-04-01-08","accessory","m",2),row("153-04-01-05","accessory","m",4),
  row(DEFAULT_GIOSAFE_PROCUREMENT.motorCode,"motor","piece",1000),row("qa-remote","remote","piece",100),
];
const synthetic:GioSafePriceCatalog={version:1,currency:"TRY",sourceDate:"2026-01-01",finishes:{Eloksal:syntheticRows,Bronz:syntheticRows,"Antrasit Gri":syntheticRows,Pres:syntheticRows,RAL:syntheticRows},glass:[{glassType:"4+12+4",glassColor:"Şeffaf+Füme",unit:"m2",sourceDate:"2026-01-01",...rates(500)}],calibratedProfileRates:[{finish:"Antrasit Gri",scope:"153-15-03",unit:"kg",sourceDate:"2026-01-01",...rates(70)},{finish:"Eloksal",scope:"153-15-03",unit:"kg",sourceDate:"2026-01-01",...rates(80)}]};
const p={...DEFAULT_GIOSAFE_PROCUREMENT,remoteCode:"qa-remote",remoteQuantity:2};
const cash=()=>automaticGioSafeCost(items,{},synthetic,undefined,p);
const excluded={...DEFAULT_GIOSAFE_PROCUREMENT,motorCode:GIOSAFE_EXCLUDED_MOTOR};
const settings={workshop:{...DEFAULT_WORKSHOP_SETTINGS,installLaborPerM2:0},travelCost:0,teamSize:2,workDays:1,dailyAllowance:1500,glassPricePerM2:850,aluminumKgPrice:450,requiresExplicitMaterial:true};
function catalogMaterial(result:ReturnType<typeof cash>){
  return {...result.cost!,extrapolated:result.plan!.source==="giosafe-extrapolated",usedReverseGlassRate:!!result.usedReverseGlassRate,usedFinishProxy:!!result.usedFinishProxy,accessoryBasis:result.accessoryBasis};
}

describe("Gio-Safe explicit equipment, term and consumed/full-stock separation",()=>{
  it("matches all six systems' measured glass area and independent profile usage; no extra motor in kit",()=>{
    const net=cash();
    const without=automaticGioSafeCost(items,{},synthetic,undefined,excluded);
    expect(net.reason).toBeNull();expect(net.plan!.glassM2).toBeCloseTo(53.033832,8);
    expect(net.plan!.netKg).toBeCloseTo(435.77,0);expect(net.plan!.purchasedKg).toBeCloseTo(602.17,0);
    expect(net.plan!.netKg+net.plan!.wasteKg+net.plan!.reusableKg).toBeCloseTo(net.plan!.purchasedKg,8);
    expect(net.cost!.motor).toBe(6000);expect(net.cost!.motorQuantity).toBe(6);
    expect(net.cost!.remote).toBe(200);expect(net.cost!.remoteQuantity).toBe(2);
    // 6 systems, separate motor per system and project-wide remote count.
    expect(net.cost!.total-without.cost!.total).toBeCloseTo(6200,2);
    expect(net.cost!.accessories).toBe(without.cost!.accessories);
    const qty=(w:number)=>[1,2*w/1000,2*820/1000,w/1000,(3*(w-184)+(w-176))/1000,((3*(w-184)+(w-176))+16*(2700-173)+18*(819+819+10))/1000];
    const independent=4000; const acc=(w:number)=>qty(w).reduce((n,x,i)=>n+x*syntheticRows[i].netUnitPrice,0);
    expect(net.cost!.accessories).toBeCloseTo(acc(independent)*4+acc(3250)*2,2);
    expect(net.cost!.fullStockTotal).toBeCloseTo(net.cost!.glass+net.cost!.fullStockAluminum+net.cost!.accessories+6200,2);
    expect(net.cost!.fullStockTotal-net.cost!.total).toBeCloseTo(net.plan!.reusableKg*70,1);
  });
  it("21% purchasing term only changes evidenced aluminum, scrap and accessories; customer VAT/discount separate",()=>{
    const peşin=cash(),vadeli=automaticGioSafeCost(items,{},synthetic,undefined,{...p,termMonths:12});
    const c=vadeli.cost!,base=peşin.cost!;
    expect(c.procurementTermMonths).toBe(12);expect(c.procurementUpliftPct).toBe(21);
    for(const key of ["aluminum","scrap","accessories","fullStockAluminum"] as const)expect(c[key]).toBeCloseTo(base[key]*1.21,1);
    expect(c.glass).toBe(base.glass);expect(c.motor).toBe(base.motor);expect(c.remote).toBe(base.remote);
    expect(c.total).toBeCloseTo(c.glass+c.aluminum+c.scrap+c.accessories+c.motor+c.remote,2);
    for(const discount of [0,7.5,15,60])for(const vat of [0,10,20]){
      const totals=calcQuoteTotals(items,discount,true,vat);
      const summary=studioProfit(items,series,{...settings,catalogMaterial:catalogMaterial(vadeli),procurement:{...p,termMonths:12}},totals);
      expect(summary.costValid).toBe(true);
      expect(summary.netSales).toBe(totals.grandTotal-totals.vatAmount);
      expect(summary.profit).toBeCloseTo(summary.netSales-c.total-3000,2);
      const plan=planStudioTargetPrices(items,summary.totalCost,25000,discount)!;
      const planned=studioProfit(plan.items,series,{...settings,catalogMaterial:catalogMaterial(vadeli),procurement:{...p,termMonths:12}},calcQuoteTotals(plan.items,discount,true,vat));
      expect(planned.profit).toBeGreaterThanOrEqual(25000-0.01);
    }
  });
  it("fails closed for unknown motors/remotes, invalid quantities, wrong types and mismatched remote finish prices",()=>{
    for(const choice of [{...p,motorCode:"missing"},{...p,remoteCode:"missing"},{...p,remoteQuantity:1.5},{...p,remoteQuantity:0},{...p,termMonths:6}]){
      expect(automaticGioSafeCost(items,{},synthetic,undefined,choice as GioSafeProcurement).reason).toBe("equipment");
    }
    const bad={...synthetic,finishes:{...synthetic.finishes,"Antrasit Gri":syntheticRows.map(r=>r.kind==="motor"?{...r,unit:"m" as const}:r)}};
    expect(gioSafeEquipmentChoices(items,bad,"motor")).toHaveLength(0);
    expect(automaticGioSafeCost(items,{},bad,undefined,p).reason).toBe("equipment");
    const mixed=[items[0],{...items[1],aluminumColor:"Eloksal"}];
    expect(gioSafeEquipmentCost(mixed,synthetic,p)?.motor).toBe(6000);
    const differ={...synthetic,finishes:{...synthetic.finishes,Eloksal:syntheticRows.map(r=>r.kind==="remote"?{...r,...rates(200)}:r)}};
    expect(gioSafeEquipmentChoices(mixed,differ,"remote")).toHaveLength(0);
    expect(gioSafeEquipmentCost(mixed,differ,p)).toBeNull();
    expect(normalizeGioSafeProcurement({motorCode:"",remoteCode:"",remoteQuantity:0,termMonths:0})).toBeUndefined();
  });
  it("preserves snapshot on reload, new quote choices in workflow metadata and stale signature protection",()=>{
    const totals=calcQuoteTotals(items);
    const initial=studioProfit(items,series,{...settings,catalogMaterial:catalogMaterial(cash()),procurement:p},totals);
    const saved={items,costEstimate:initial.estimate,procurement:p,customerName:"QA",revision:1};
    const restored=unpackWorkflowMeta({items:packWorkflowMeta(items,saved)}) as any;
    expect(restored.procurement).toEqual(p);expect(restored.items).toEqual(items);
    expect(studioProfit(items,series,{...settings,procurement:p},totals,restored.costEstimate).fromSavedEstimate).toBe(true);
    const changed=studioProfit(items,series,{...settings,procurement:excluded},totals,restored.costEstimate);
    expect(changed.fromSavedEstimate).toBe(false);expect(changed.costValid).toBe(false);
    expect(readCostEstimate({...initial.estimate,catalogMaterial:{...initial.estimate!.catalogMaterial,motor:1}})).toBeNull();
    expect(readCostEstimate({...initial.estimate,catalogMaterial:{...initial.estimate!.catalogMaterial,fullStockTotal:1}})).toBeNull();
    expect(withQuoteRevision(saved,{...saved,procurement:excluded}).revisions[0].snapshot.procurement).toEqual(p);
    const override=studioProfit(items,series,{...settings,materialOverride:50000,procurement:p,catalogMaterial:catalogMaterial(cash())},totals);
    expect(override.totalCost).toBe(53000);expect(override.catalogMaterial).toBeUndefined();
    const legacy=studioProfit(items,series,{...settings,materialOverride:50000},totals);
    expect(studioProfit(items,series,{...settings,materialOverride:50000},totals,legacy.estimate).fromSavedEstimate).toBe(true);
  });
  it("hole/manual cut signature changes invalidate stale estimated geometry",()=>{
    const initial=costSignature(items,settings);
    expect(costSignature([{...items[0],holeNote:"delik"},items[1]],settings)).not.toBe(initial);
    const single={...facade,widthCm:280,heightCm:230.1,quantity:1,glassColor:"Füme+Şeffaf"};
    const seed=seedManualCutDraft(single)!;
    const reviewed=verifyManualCutList(single,{...seed,source:"QA teknik liste",verifiedBy:"Usta",rows:seed.rows.map(r=>({...r,leftAngleDeg:90,rightAngleDeg:90}))}).list;
    const verified={...single,manualCutList:reviewed};
    const stale={...verified,manualCutList:{...reviewed,invalidated:true}};
    expect(costSignature([verified],settings)).not.toBe(costSignature([single],settings));
    expect(gioSafeConsumptionPlan([stale],{allowBroadFinancialEstimate:true})).toBeNull();
  });
});
