import { describe, expect, it } from "vitest";
import { matchingDocumentReference, documentReferenceRows, documentReferenceProfiles, documentReferenceNote } from "../document-reference";
import { quoteGlassEstimates, buildGlassLinesFromQuoteItems } from "../glass-order";
import { profileCutPlans } from "../system-opening";

const observed={
  seriesId:"giosafe-giyotin",mechType:"giyotin",widthCm:350,heightCm:280,
  panels:3,quantity:3,glassType:"4+12+4",glassColor:"Şeffaf+Füme",
  aluminumColor:"Antrasit Gri",angleDeg:0,motorized:true,openingDirection:"Yukarı Açılır",
  glassReferenceId:"giosafe-3500x2800-3-4+12+4-v1",
};
const observedLengths=[3478,3470,2627,2626,1714,1714,1714,872,898,892,856,3311,3316,3316,3322,3322,3439];
const observedCounts=[3,6,6,6,6,6,6,6,6,6,6,3,3,9,3,3,3];

describe("27 December reference: three Gio-Safe 3500 × 2800 systems",()=>{
  it("selects only the observed configuration and reproduces exact pane dimensions and technical area",()=>{
    expect(matchingDocumentReference(observed)?.id).toBe(observed.glassReferenceId);
    expect(documentReferenceRows(observed).map(x=>[x.widthMm,x.heightMm,x.quantity])).toEqual([[3344,852,6],[3350,854,3]]);
    const area=documentReferenceRows(observed).reduce((sum,x)=>sum+x.widthMm*x.heightMm*x.quantity/1e6,0);
    expect(area).toBeCloseTo(25.677228,6);
    expect(Math.round(area*100)/100).toBe(25.68);
    expect(observed.widthCm*observed.heightCm*observed.quantity/1e4).toBe(29.4);
    expect(quoteGlassEstimates([observed],20)[0]).toMatchObject({reference:true,valid:true});
    expect(buildGlassLinesFromQuoteItems([observed],{cutAllowanceMm:20}).map(x=>[x.widthMm,x.heightMm,x.quantity])).toEqual([[3344,852,6],[3350,854,3]]);
  });
  it("reproduces all 17 profile lengths (87 exact parts), not generic profile deductions",()=>{
    expect(documentReferenceProfiles(observed).map(x=>x[2])).toEqual(observedLengths);
    expect(profileCutPlans(observed).map(p=>p.lengths.length)).toEqual(observedCounts);
    expect(profileCutPlans(observed).reduce((sum,p)=>sum+p.lengths.length,0)).toBe(87);
    expect(documentReferenceNote(observed)).not.toContain("5 kanallı");
  });
  it("does not select it implicitly or extrapolate into other configurations",()=>{
    expect(documentReferenceRows({...observed,glassReferenceId:undefined})).toEqual([]);
    expect(documentReferenceProfiles({...observed,glassReferenceId:undefined})).toEqual([]);
    for(const changes of [{widthCm:349},{heightCm:281},{glassType:"4+22+4"},{panels:2},{angleDeg:90},{openingDirection:"Aşağı Toplanır"},{holeNote:"Delik"}]){
      expect(matchingDocumentReference({...observed,...changes})).toBeUndefined();
      expect(documentReferenceRows({...observed,...changes})).toEqual([]);
    }
  });
});
