import {describe,it,expect} from "vitest";
import {referenceMaterialPlan} from "../giosafe-materials";
import {referenceCostAnalysis,referenceMaterialNetCost} from "../reference-material-report";
import {studioProfit} from "../studio-profit";
import {calcQuoteTotals} from "../pricing";
import {DEFAULT_WORKSHOP_SETTINGS} from "../workshop-settings";

// Actual 27 December supplied Winnice 2800×2301 sample. Prices are the
// document's KDV-exclusive historical values, NOT universal tariff defaults.
const item={seriesId:"giosafe-giyotin",mechType:"giyotin",panels:3,quantity:1,glassType:"4+12+4",glassColor:"Füme+Şeffaf",aluminumColor:"Antrasit Gri",angleDeg:0,motorized:true,openingDirection:"Yukarı Açılır",widthCm:280,heightCm:230.1,glassReferenceId:"giosafe-2800x2301-3-4+12+4-v1",unitPrice:10500};
const plan=referenceMaterialPlan([item],{kerfMm:3,trimTotalMm:20,maxScrapLengthMm:300})!;
const rates={glass:1625,aluminum:366.74,accessories:6733.90};
describe("reference consumption cost transfer",()=>{
  it("uses actual documented EX-VAT rates for exact sample, with approximate stock-derived kg and net scrap",()=>{
    expect(plan.glassM2).toBeCloseTo(5.448118,6);
    expect(plan.netKg).toBeCloseTo(56.19483,4);
    const c=referenceMaterialNetCost(plan,rates)!;
    expect(c).toEqual({total:36339.27,glass:8853.19,aluminum:20608.89,scrap:143.29,accessories:6733.90});
    // Winnice printed 36,368.53 in its net report because it still carries
    // gross scrap 172.03; here all transferred material is strictly EX-VAT.
    expect(Math.abs(c.total-36368.53)).toBeLessThan(30);
  });
  it("excludes labor, other, VAT and full purchase and does not add legacy base/fire again",()=>{
    const material=referenceMaterialNetCost(plan,rates)!;
    const report=referenceCostAnalysis(plan,{...rates,labor:3000,other:200,netSales:67649.4,vatRate:20,vatGlass:true,vatAluminum:true,vatAccessories:true})!;
    expect(report.cost).toBe(material.total+3200);
    expect(report.procurementCash).toBeGreaterThan(report.cost);
    const profit=studioProfit([item],[{id:"giosafe-giyotin",baseCostPerM2:8400,weightPerM2:5.6,mechType:"giyotin"}],{glassPricePerM2:850,aluminumKgPrice:450,workshop:DEFAULT_WORKSHOP_SETTINGS,travelCost:200,teamSize:2,workDays:1,dailyAllowance:1500,materialOverride:material.total},calcQuoteTotals([item]));
    expect(profit.material).toBe(material.total);
    expect(profit.scrap).toBe(0);
    expect(profit.totalCost).toBeCloseTo(report.cost,2);
  });
  it("rejects non-finite/negative and all-zero material transfers",()=>{
    expect(referenceMaterialNetCost(plan,{...rates,glass:-1})).toBeNull();
    expect(referenceMaterialNetCost(plan,{...rates,aluminum:NaN})).toBeNull();
    expect(referenceMaterialNetCost(plan,{glass:0,aluminum:0,accessories:0})).toBeNull();
  });
});
