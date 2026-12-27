import {describe,it,expect} from "vitest";
import { blankManualCutRow, carryManualCutList, manualCutListStatus, manualFacadeFingerprint, normalizeManualCutList, seedManualCutDraft, verifyManualCutList, saveManualCutDraft } from "../manual-cut-list";
import { packQuoteItemsForCloud, stripPackedDeliveryDate } from "../quote-schedule";
import { packWorkflowMeta, unpackWorkflowMeta } from "../quote-workflow";
import { GIOSAFE_REFERENCE_PROFILES } from "../giosafe-reference";

const config={
 id:"f1",facadeName:"Salon",seriesId:"giosafe-giyotin",seriesName:"Gio-Safe",mechType:"giyotin",widthCm:350,heightCm:280,panels:3,quantity:3,
 glassType:"4+12+4",glassColor:"Şeffaf+Füme",aluminumColor:"Antrasit Gri",motorized:true,openingDirection:"Yukarı Açılır",angleDeg:0,
 unitPrice:987654,areaM2:29.4,
};
// 17 lengths and quantities transcribed from the user's actual 3500×2800 ×3 PDF;
// angles are NOT shown in that PDF and must remain empty in the transcribed draft.
const lengths=[3478,3470,2627,2626,1714,1714,1714,872,898,892,856,3311,3316,3316,3322,3322,3439];
const sourceRows=GIOSAFE_REFERENCE_PROFILES.map(([code,name,,perSystem],i)=>({...blankManualCutRow("p"+(i+1)),code,name,lengthMm:lengths[i],quantity:perSystem*3}));
const original={rows:sourceRows,source:"WinNice 3500×2800 imalat örneği, sayfa 1",verifiedBy:"Test doğrulayıcı"};
// Synthetic angles used to test the validation path ONLY; not actual production values.
const syntheticComplete={...original,source:"Sentetik doğrulama senaryosu",rows:sourceRows.map((r,i)=>({...r,leftAngleDeg:i%2?45:90,rightAngleDeg:90,note:"Sentetik işleme notu"}))};
const verified=()=>verifyManualCutList(config,syntheticComplete,"2026-12-27T10:00:00Z");

describe("manual manufacturing cut list",()=>{
 it("retains all 17 reference rows and all 87 pieces; incomplete source angles cannot become verified",()=>{
   expect(sourceRows).toHaveLength(17);
   expect(sourceRows.reduce((sum,r)=>sum+r.quantity,0)).toBe(87);
   const result=verifyManualCutList(config,original);
   expect(result.ok).toBe(false);
   expect(result.errors.filter(s=>s.includes("uç açısı"))).toHaveLength(17);
   expect(result.list.rows).toEqual(sourceRows);
   expect(manualCutListStatus({...config,manualCutList:result.list}).state).toBe("draft");
 });
 it("permits genuinely entered exact rows with source and reviewer for any valid configuration",()=>{
   const result=verified();
   expect(result.ok).toBe(true);
   expect(manualCutListStatus({...config,manualCutList:result.list}).state).toBe("verified");
   expect(manualCutListStatus({...config,manualCutList:result.list}).list?.rows).toEqual(syntheticComplete.rows);
   const different={...config,widthCm:352};
   expect(verifyManualCutList(different,syntheticComplete).ok).toBe(true);
 });
 it("invalidates review on configuration, count, material or row modification without recalculating lengths/quantity",()=>{
   const saved={...config,manualCutList:verified().list};
   for(const patch of [{widthCm:351},{heightCm:279},{panels:4},{quantity:2},{glassType:"8mm"},{glassColor:"Şeffaf"},{aluminumColor:"Beyaz"},{angleDeg:45},{motorized:false},{openingDirection:"Aşağı Toplanır"},{holeNote:"delik"},{facadeName:"Mutfak"}]){
     const changed={...saved,...patch};
     expect(manualCutListStatus(changed).state).toBe("stale");
     const carried=carryManualCutList(saved,changed);
     expect(carried.manualCutList?.rows).toEqual(saved.manualCutList.rows);
     expect(manualCutListStatus(carried).state).toBe("stale");
     const returned=carryManualCutList(carried,{...carried,...config});
     expect(manualCutListStatus(returned).state).toBe("stale");
   }
   const edited={...saved.manualCutList,rows:saved.manualCutList.rows.map((r,i)=>i===0?{...r,lengthMm:3479}:r)};
   expect(manualCutListStatus({...saved,manualCutList:edited}).state).toBe("stale");
   expect(manualCutListStatus({...saved,manualCutList:saveManualCutDraft(edited)}).state).toBe("draft");
 });
 it("retains verification through price-only changes and old Studio drafts with no manual list",()=>{
   const saved={...config,manualCutList:verified().list};
   const carried=carryManualCutList(saved,{...config,unitPrice:12345});
   expect(manualCutListStatus(carried).state).toBe("verified");
   expect(manualFacadeFingerprint(saved)).toBe(manualFacadeFingerprint(carried));
   expect(carried.unitPrice).toBe(12345);
 });
 it("rejects invalid or missing code, length, count, both angles, reviewer or source",()=>{
   const defaults={...syntheticComplete,rows:[syntheticComplete.rows[0]]};
   for(const row of [{code:"—"},{lengthMm:0},{quantity:1.5},{leftAngleDeg:181},{rightAngleDeg:null},{name:""}]){
     expect(verifyManualCutList(config,{...defaults,rows:[{...defaults.rows[0],...row}]}).ok).toBe(false);
   }
   expect(verifyManualCutList(config,{...defaults,source:""}).ok).toBe(false);
   expect(verifyManualCutList(config,{...defaults,verifiedBy:""}).ok).toBe(false);
   expect(verifyManualCutList(config,{...defaults,rows:[{...defaults.rows[0],leftAngleDeg:0,rightAngleDeg:180}]}).ok).toBe(true);
 });
 it("normalizes saved data, preserves full manual list through quote JSON cloud/backup metadata and excludes prices from review",()=>{
   const item={...config,manualCutList:verified().list};
   const quote={orderCode:"FIXTURE",revision:3,items:[item],deliveryDate:"2027-01-01"};
   const packed=packWorkflowMeta(packQuoteItemsForCloud(quote.items,quote.deliveryDate),quote);
   const received=unpackWorkflowMeta(JSON.parse(JSON.stringify({...quote,items:packed})));
   const unpacked=stripPackedDeliveryDate(received.items)[0] as typeof item;
   expect(normalizeManualCutList(unpacked.manualCutList)).toEqual(item.manualCutList);
   expect(manualCutListStatus(unpacked).state).toBe("verified");
   expect(JSON.stringify(unpacked.manualCutList)).not.toContain("987654");
 });
 it("seeds exact samples or calibrated estimates without angles or approval",()=>{
   const exact={...config,widthCm:325,heightCm:250};
   const seed=seedManualCutDraft(exact);
   expect(seed?.rows).toHaveLength(17);
   expect(seed?.rows.reduce((s,r)=>s+(r.quantity||0),0)).toBe(87);
   expect(seed?.rows.every(r=>r.leftAngleDeg===null&&r.rightAngleDeg===null)).toBe(true);
   expect(manualCutListStatus({...exact,manualCutList:seed}).state).toBe("draft");
   const estimated=seedManualCutDraft({...exact,widthCm:326})!;
   expect(estimated.rows).toHaveLength(17);expect(estimated.source).toBe("");
   expect(estimated.verification).toBeNull();expect(estimated.rows.every(r=>r.leftAngleDeg===null&&r.rightAngleDeg===null)).toBe(true);
   expect(verifyManualCutList({...exact,widthCm:326},estimated).ok).toBe(false);
   expect(seedManualCutDraft({...exact,glassType:"8mm"})).toBeUndefined();
 });
});
