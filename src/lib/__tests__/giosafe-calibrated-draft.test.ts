import { describe, expect, it } from "vitest";
import { calibratedGioSafeDraft } from "../giosafe-calibrated-draft";
import { matchingGioSafeReference,gioSafeReferenceRows,gioSafeReferenceProfiles } from "../giosafe-reference";

const sample={seriesId:"giosafe-giyotin",mechType:"giyotin",widthCm:350,heightCm:280,panels:3,quantity:1,
 glassType:"4+12+4",glassColor:"Şeffaf+Füme",aluminumColor:"Antrasit Gri",angleDeg:0,motorized:true,openingDirection:"Yukarı Açılır"};
const dimensions=[[325,250],[300,250],[325,220],[280,230],[350,280],[280,230.1],[312.7,253.7],[400,270],[325,270]];

describe("Gio-Safe empirical draft, never a certified production result",()=>{
 it("reproduces all 9 supplied exact glass and profile references at their observed configurations",()=>{
   for(const [widthCm,heightCm] of dimensions){
     const item={...sample,widthCm,heightCm,glassColor:heightCm===230.1?"Füme+Şeffaf":"Şeffaf+Füme"};
     const ref=matchingGioSafeReference(item)!;
     const calibrated=calibratedGioSafeDraft(item)!;
     const selected={...item,glassReferenceId:ref.id};
     expect(calibrated.glass.map(x=>[x.widthMm,x.heightMm,x.perSystem])).toEqual(gioSafeReferenceRows(selected).map(x=>[x.widthMm,x.heightMm,x.quantity]));
     expect(calibrated.profiles).toEqual(gioSafeReferenceProfiles(selected));
     expect(calibrated.warning).toContain("kesin kesim ölçüsü değildir");
   }
 });
 it("distinguishes unseen size/rounding and refuses different technical configurations",()=>{
   const result=calibratedGioSafeDraft({...sample,widthCm:400,heightCm:280.2})!;
   expect(result.insideObservedRange).toBe(false);
   expect(result.remainderObserved).toBe(true);
   expect(result.warning).toContain("Gözlenen ölçü aralığı dışında");
   expect(result.warning).toContain("kesin kesim ölçüsü değildir");
   expect(result.glass.reduce((sum,x)=>sum+x.heightMm*x.perSystem,0)).toBe(2802-242);
   for(const change of [{glassType:"8mm"},{panels:2},{seriesId:"vela-giyotin"},{angleDeg:90},{holeNote:"delik"},{motorized:false},{openingDirection:"Aşağı Toplanır"}])
     expect(calibratedGioSafeDraft({...sample,...change})).toBeUndefined();
 });
});
