import {describe,it,expect} from "vitest";
import {calibratedGioSafeDraft} from "../giosafe-calibrated-draft";
import {matchingDocumentReference,documentReferenceProfiles,documentReferenceRows,documentAccessoryRows} from "../document-reference";
import {referenceMaterialPlan} from "../giosafe-materials";
import {referenceReportRows,referenceCostAnalysis} from "../reference-material-report";
import {buildGlassLinesFromQuoteItems,quoteGlassEstimates,reviewGlassDocumentLine,normalizeGlassOrder} from "../glass-order";
import {seedManualCutDraft} from "../manual-cut-list";
const base={seriesId:"giosafe-giyotin",mechType:"giyotin",panels:3,quantity:1,glassType:"4+12+4",aluminumColor:"Antrasit Gri",angleDeg:0,motorized:true,openingDirection:"Yukarı Açılır"};
const cases=[
  {item:{...base,widthCm:280,heightCm:230.1,glassColor:"Füme+Şeffaf",glassReferenceId:"giosafe-2800x2301-3-4+12+4-v1"},glass:[[2644,686,2],[2650,687,1]],profiles:[2778,2770,2128,2127,1382,1382,1382,706,732,726,689,2611,2616,2616,2622,2622,2739],area:5.448118,profileTotal:51884},
  {item:{...base,widthCm:312.7,heightCm:253.7,glassColor:"Şeffaf+Füme",glassReferenceId:"giosafe-3127x2537-3-4+12+4-v1"},glass:[[2971,765,1],[2971,764,1],[2977,766,1]],profiles:[3105,3097,2364,2363,1539,1539,1539,785,811,804,768,2938,2943,2943,2949,2949,3066],area:6.823041,profileTotal:57997},
];
const counts=[1,2,2,2,2,2,2,2,2,2,2,1,1,3,1,1,1];
const opts={kerfMm:3,trimTotalMm:20,maxScrapLengthMm:300};
describe("27 December independent glass, manufacturing and procurement fixtures",()=>{
  for(const {item,glass,profiles,area,profileTotal} of cases)it(`${item.widthCm*10}×${item.heightCm*10} matches all 3 panes and 29 pieces`,()=>{
    expect(matchingDocumentReference(item)?.id).toBe(item.glassReferenceId);
    expect(documentReferenceRows(item).map(r=>[r.widthMm,r.heightMm,r.quantity])).toEqual(glass);
    expect(documentReferenceProfiles(item).map(r=>[r[2],r[3]])).toEqual(profiles.map((n,i)=>[n,counts[i]]));
    expect(calibratedGioSafeDraft(item)?.profiles).toEqual(documentReferenceProfiles(item));
    expect(calibratedGioSafeDraft(item)?.remainderObserved).toBe(true);
    const lines=buildGlassLinesFromQuoteItems([item],{cutAllowanceMm:20});expect(lines.map(r=>[r.widthMm,r.heightMm,r.quantity])).toEqual(glass);expect(lines.every(x=>x.glassColor===item.glassColor)).toBe(true);
    const order=normalizeGlassOrder({id:"test",quoteId:"quote-test",orderStatus:"draft",lines});
    const reviewed=reviewGlassDocumentLine(order,order.lines[0],{id:"quote-test",items:[item]},20);
    expect(reviewed?.measureReview?.evidence).toContain(item.glassReferenceId);
    expect(reviewGlassDocumentLine(order,{...order.lines[0],glassColor:item.glassColor==="Füme+Şeffaf"?"Şeffaf+Füme":"Füme+Şeffaf"},{id:"quote-test",items:[item]},20)).toBeNull();
    const plan=referenceMaterialPlan([item],opts)!;expect(plan.glassM2).toBeCloseTo(area,6);expect(plan.usedMm).toBe(profileTotal);
    expect(plan.usedMm+plan.wasteMm+plan.reusableMm).toBe(plan.purchaseMm);
    const manual=seedManualCutDraft(item)!;expect(manual.verification).toBeNull();expect(manual.rows.every(x=>x.leftAngleDeg===null&&x.rightAngleDeg===null)).toBe(true);
    expect(quoteGlassEstimates([{...item,glassReferenceId:undefined}],20)[0].reference).toBe(false);
    expect(matchingDocumentReference({...item,glassColor:item.glassColor==="Füme+Şeffaf"?"Şeffaf+Füme":"Füme+Şeffaf"})).toBeUndefined();
  });
  it("reproduces the 15-bar 104 m optimization and separately tracks reusable stock and actual scrap",()=>{
    const plan=referenceMaterialPlan([cases[0].item],opts)!;
    expect(plan).toMatchObject({bars:15,purchaseMm:104000,usedMm:51884,wasteMm:387,reusableMm:51729});
    expect(plan.profiles.find(p=>p.code==="153-15-03-11")?.name).toContain("uzun / kısa");
    expect(plan.netKg).toBeCloseTo(56.20,1);expect(plan.purchaseKg).toBeCloseTo(107.51,1);expect(plan.wasteKg).toBeCloseTo(.39,1);
    expect(plan.profiles.reduce((n,p)=>n+p.trimMm,0)).toBe(300);expect(plan.profiles.reduce((n,p)=>n+p.sawMm,0)).toBe(87);
    expect(documentAccessoryRows(cases[0].item)).toHaveLength(10);expect(documentAccessoryRows(cases[1].item)).toEqual([]);
  });
  it("technical outputs filter only selected profiles, and internal analysis distinguishes net sales, VAT and purchase cash",()=>{
    const plan=referenceMaterialPlan([cases[0].item],opts)!;
    const filter={codes:["153-15-03-03"],glass:false,accessories:false};
    const technical=referenceReportRows(plan,"purchase",filter);expect(technical.some(x=>x.label.includes("153-15-03-03"))).toBe(true);expect(technical.some(x=>x.label.includes("153-15-03-04"))).toBe(false);expect(JSON.stringify(technical)).not.toContain("₺");
    expect(referenceReportRows(plan,"optimization",{codes:[],glass:false,accessories:false})).toEqual([]);
    const input={glass:1000,aluminum:300,accessories:100,other:200,labor:300,netSales:50000,vatRate:20,vatGlass:true,vatAluminum:true,vatAccessories:true};
    const cost=referenceCostAnalysis(plan,input)!;expect(cost.profit).toBeCloseTo(input.netSales-cost.cost,2);expect(cost.procurementCash).toBeGreaterThan(cost.costWithMaterialVat);expect(cost.materialVat).toBeGreaterThan(0);expect(cost.margin).not.toBe(cost.markup);expect(referenceReportRows(plan,"cost",filter,input).some(x=>x.label.includes("Kâr marjı")||x.label.includes("kâr marjı"))).toBe(true);
    expect(referenceCostAnalysis(plan,{...input,aluminum:-1})).toBeNull();expect(referenceCostAnalysis(plan,{...input,aluminum:1e300})).toBeNull();
  });
});
