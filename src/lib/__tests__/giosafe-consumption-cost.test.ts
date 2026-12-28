import {describe,it,expect} from "vitest";
import {gioSafeConsumptionPlan,parseExplicitNetRate} from "../giosafe-consumption-cost";
import {referenceMaterialPlan} from "../giosafe-materials";
import {referenceMaterialNetCost} from "../reference-material-report";
import {seedManualCutDraft,verifyManualCutList} from "../manual-cut-list";

const configuration={seriesId:"giosafe-giyotin",mechType:"giyotin",panels:3,quantity:1,glassType:"4+12+4",glassColor:"Füme+Şeffaf",aluminumColor:"Antrasit Gri",angleDeg:0,motorized:true,openingDirection:"Yukarı Açılır",widthCm:280,heightCm:230.1};
const exact={...configuration,glassReferenceId:"giosafe-2800x2301-3-4+12+4-v1"};
const settings={kerfMm:3,trimTotalMm:20,maxScrapLengthMm:300};
describe("Gio-Safe financial-only calibrated consumption",()=>{
 it("reproduces exact sample consumption and net material cost using documented historical rates",()=>{
   const plan=gioSafeConsumptionPlan([exact],settings)!;
   const reference=referenceMaterialPlan([exact],settings)!;
   expect(plan).toMatchObject({source:"giosafe-calibrated",glassM2:reference.glassM2,systems:1,facades:1});
   expect(plan.netKg).toBeCloseTo(reference.netKg,10);
   expect(plan.wasteKg).toBeCloseTo(reference.wasteKg,10);
   expect(referenceMaterialNetCost(plan,{glass:1625,aluminum:366.74,accessories:6733.90})?.total).toBe(36339.27);
   expect(Object.keys(plan).sort()).toEqual(["exteriorM2","facades","glassM2","netKg","purchasedKg","reusableKg","source","systems","wasteKg"].sort());
 });
 it("estimates only an in-range compatible configuration, preserving total systems and grouping scrap once",()=>{
   const item={...configuration,widthCm:320,heightCm:245,glassColor:"Şeffaf+Füme"};
   const one=gioSafeConsumptionPlan([item],settings)!;
   const multi=gioSafeConsumptionPlan([item,{...item,quantity:2}],settings)!;
   expect(one.source).toBe("giosafe-calibrated");
   expect(one.glassM2).toBeGreaterThan(0);
   expect(multi.systems).toBe(3);
   expect(multi.facades).toBe(2);
   expect(multi.glassM2).toBeCloseTo(one.glassM2*3,10);
   expect(multi.netKg).toBeCloseTo(one.netKg*3,10);
   expect(multi.wasteKg).toBeGreaterThanOrEqual(0);
   // Input accessories are the whole project, not multiplied a second time.
   expect(referenceMaterialNetCost(multi,{glass:0,aluminum:0,accessories:7000})?.total).toBe(7000);
 });
 it("fails closed for any unsupported facade, outside observed range, stale references, different finish or invalid fields",()=>{
   for(const patch of [{widthCm:279},{widthCm:351},{heightCm:219},{heightCm:281},{panels:4},{motorized:false},{glassType:"8mm"},{glassColor:"Şeffaf"},{aluminumColor:"Eloksal"},{holeNote:"delik"},{angleDeg:15},{openingDirection:"Aşağı Toplanır"},{quantity:0},{quantity:1.5},{quantity:501},{glassReferenceId:"other"}]){
     expect(gioSafeConsumptionPlan([configuration,{...configuration,...patch}],settings)).toBeNull();
   }
   expect(gioSafeConsumptionPlan([],settings)).toBeNull();
   expect(gioSafeConsumptionPlan([configuration],{kerfMm:-1})).toBeNull();
 });
 it("permits only explicit financial extrapolation down to the user's 3000×2000 example",()=>{
   const item={...configuration,widthCm:300,heightCm:200,glassColor:"Şeffaf+Füme"};
   expect(gioSafeConsumptionPlan([item],settings)).toBeNull();
   const option={...settings,allowShortHeightExtrapolation:true};
   const plan=gioSafeConsumptionPlan([item],option)!;
   expect(plan.source).toBe("giosafe-extrapolated");
   expect(plan.exteriorM2).toBe(6);
   // Observed UI estimate: 2844×586, 2844×585, 2850×587 (all mm).
   expect(plan.glassM2).toBeCloseTo((2844*586+2844*585+2850*587)/1e6,10);
   expect(plan.netKg).toBeGreaterThan(0);
   expect(plan.wasteKg).toBeGreaterThanOrEqual(0);
   const cost=referenceMaterialNetCost(plan,{glass:1625,aluminum:366.74,accessories:6733.90})!;
   expect(cost.total).toBeGreaterThan(0);
   expect(cost.total).toBeLessThan(75349); // legacy general material estimate
   expect(gioSafeConsumptionPlan([configuration,item],option)?.source).toBe("giosafe-extrapolated");
   expect(gioSafeConsumptionPlan([configuration],option)?.source).toBe("giosafe-calibrated");
   for(const patch of [{heightCm:199.9},{heightCm:281},{widthCm:279},{widthCm:351},{panels:4},{motorized:false},{glassType:"8mm"},{aluminumColor:"Eloksal"},{glassReferenceId:"stale"},{quantity:501}]){
     expect(gioSafeConsumptionPlan([{...item,...patch}],option)).toBeNull();
   }
 });
 it("does not supersede incompatible manually verified manufacturing rows",()=>{
   const draft=seedManualCutDraft(exact)!;
   const rows=draft.rows.map((r,i)=>({...r,leftAngleDeg:90,rightAngleDeg:90,lengthMm:i===0?r.lengthMm!+1:r.lengthMm}));
   const verified=verifyManualCutList(exact,{...draft,source:"Sentetik test",verifiedBy:"Sentetik usta",rows});
   expect(verified.ok).toBe(true);
   expect(gioSafeConsumptionPlan([{...exact,manualCutList:verified.list} as typeof exact],settings)).toBeNull();
 });
 it("requires explicit nonnegative numeric input, supports TR decimal comma without thousands guesses",()=>{
   expect(parseExplicitNetRate("366,74")).toBe(366.74);
   expect(parseExplicitNetRate("1625")).toBe(1625);
   expect(parseExplicitNetRate("0")).toBe(0);
   for(const s of ["","-1","1.625,00","1.625","1e5","Infinity","abc"])expect(parseExplicitNetRate(s)).toBeNull();
 });
});
