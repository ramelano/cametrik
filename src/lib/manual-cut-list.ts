import { calibratedGioSafeDraft } from "./giosafe-calibrated-draft";
// Manual manufacturing records. Dimensions are transcribed/verified, never inferred.
// A review fingerprint binds them to the specific facade and every entered field.
import { documentReferenceProfiles, matchingDocumentReference, type ReferenceItem } from "./document-reference";

export type ManualCutRow = {
  id: string;
  code: string;
  name: string;
  lengthMm: number | null;
  quantity: number | null;
  leftAngleDeg: number | null;
  rightAngleDeg: number | null;
  note: string;
};
export type ManualCutList = {
  rows: ManualCutRow[];
  source: string;
  verifiedBy: string;
  verification?: { fingerprint: string; verifiedAt: string } | null;
  invalidated?: boolean;
};
export type ManualCutState = "missing" | "draft" | "stale" | "verified";
const asObject = (v: unknown): Record<string, unknown> => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string,unknown> : {};
const trim = (v: unknown) => typeof v === "string" ? v.trim() : "";
const number = (v: unknown): number|null => typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null;
const validPositive = (v: number|null) => v !== null && v > 0 && Number.isFinite(v) && v <= 100000;
const validCount = (v: number|null) => v !== null && Number.isSafeInteger(v) && v > 0 && v <= 100000;
const validAngle = (v: number|null) => v !== null && Number.isFinite(v) && v >= 0 && v <= 180;
export const MAX_MANUAL_CUT_ROWS = 500;

export function blankManualCutRow(id: string): ManualCutRow {
  return {id,code:"",name:"",lengthMm:null,quantity:null,leftAngleDeg:null,rightAngleDeg:null,note:""};
}
export function normalizeManualCutList(value: unknown): ManualCutList | undefined {
  const raw = asObject(value);
  if (!Array.isArray(raw.rows)) return undefined;
  const verification = asObject(raw.verification);
  return {
    rows: raw.rows.map((value,index)=>{
      const row=asObject(value);
      return {id:trim(row.id)||"p-"+(index+1),code:trim(row.code),name:trim(row.name),lengthMm:number(row.lengthMm),quantity:number(row.quantity),leftAngleDeg:number(row.leftAngleDeg),rightAngleDeg:number(row.rightAngleDeg),note:trim(row.note)};
    }),
    source:trim(raw.source),verifiedBy:trim(raw.verifiedBy),
    verification: typeof verification.fingerprint==="string" && typeof verification.verifiedAt==="string" ? {fingerprint:verification.fingerprint,verifiedAt:verification.verifiedAt} : null,
    invalidated:raw.invalidated===true,
  };
}
export function manualFacadeFingerprint(value: unknown): string {
  const item = asObject(value);
  return JSON.stringify(["manual-cut-v1",trim(item.facadeName),trim(item.seriesId)||trim(item.seriesName),trim(item.mechType),
    number(item.widthCm),number(item.heightCm),number(item.panels),number(item.quantity) ?? 1,
    trim(item.glassType),trim(item.glassColor),trim(item.aluminumColor),item.motorized===true,
    trim(item.openingDirection),number(item.angleDeg)??0,trim(item.hole),trim(item.holeNote),trim(item.glassReferenceId)]);
}
function manualReviewFingerprint(item:unknown,list:ManualCutList) {
  return JSON.stringify([manualFacadeFingerprint(item),list.source,list.verifiedBy,list.rows.map(r=>[r.id,r.code,r.name,r.lengthMm,r.quantity,r.leftAngleDeg,r.rightAngleDeg,r.note])]);
}
export function manualCutListErrors(itemValue: unknown, list: ManualCutList | undefined): string[] {
  const item=asObject(itemValue);
  const width=number(item.widthCm),height=number(item.heightCm),panels=number(item.panels),copies=number(item.quantity)??1;
  const errors:string[]=[];
  if(!trim(item.seriesId) && !trim(item.seriesName) || !validPositive(width)||!validPositive(height)||!validCount(panels)||!validCount(copies)) errors.push("Cephe sistemi, dış ölçüleri, kanat ve sistem adedini doğrulayın.");
  if(!list?.source || list.source.length>500) errors.push("Üretici kesim listesi / katalog sayfası veya ölçüm belgesi kaynağı girin (en çok 500 karakter).");
  if(!list?.verifiedBy || list.verifiedBy.length>120) errors.push("Doğrulayan ustanın adını girin (en çok 120 karakter).");
  if(!list?.rows.length || list.rows.length>MAX_MANUAL_CUT_ROWS) errors.push("1–"+MAX_MANUAL_CUT_ROWS+" profil satırı gerekli.");
  const ids=new Set<string>();
  for(const [i,row] of (list?.rows||[]).entries()) {
    const fields=[];
    if(ids.has(row.id)) fields.push("benzersiz satır");
    ids.add(row.id);
    if(!row.code || row.code==="—" || row.code.length>100) fields.push("gerçek katalog kodu");
    if(!row.name || row.name.length>180) fields.push("profil adı");
    if(!validPositive(row.lengthMm)) fields.push("pozitif kesin boy");
    if(!validCount(row.quantity)) fields.push("tam sayı toplam adet");
    if(!validAngle(row.leftAngleDeg)||!validAngle(row.rightAngleDeg)) fields.push("sol ve sağ uç açısı (0–180°)");
    if(row.note.length>500) fields.push("not (en çok 500 karakter)");
    if(fields.length) errors.push("P"+String(i+1).padStart(2,"0")+": "+fields.join(", ")+" gerekli.");
  }
  return errors;
}
export function manualCutListStatus(item: unknown): {state:ManualCutState;list?:ManualCutList;errors:string[]} {
  const list=normalizeManualCutList(asObject(item).manualCutList);
  const errors=manualCutListErrors(item,list);
  if(!list) return {state:"missing",errors};
  if(list.invalidated || list.verification && (errors.length>0 || !Number.isFinite(Date.parse(list.verification.verifiedAt)) || list.verification.fingerprint!==manualReviewFingerprint(item,list))) return {state:"stale",list,errors};
  return {state:list.verification?"verified":"draft",list,errors};
}
/** Edits deliberately remove approval. The data remains a draft, including incomplete rows. */
export function saveManualCutDraft(value: unknown): ManualCutList {
  const list=normalizeManualCutList(value)||{rows:[],source:"",verifiedBy:""};
  return {...list,verification:null,invalidated:false};
}
export function verifyManualCutList(item: unknown,value:unknown,now=new Date().toISOString()): {ok:boolean;list:ManualCutList;errors:string[]} {
  const list=saveManualCutDraft(value);
  const errors=manualCutListErrors(item,list);
  if(!Number.isFinite(Date.parse(now))) errors.push("Doğrulama tarihi geçersiz.");
  if(errors.length) return {ok:false,list,errors};
  return {ok:true,list:{...list,verification:{fingerprint:manualReviewFingerprint(item,list),verifiedAt:now}},errors:[]};
}
/** Retain earlier measurements for review, but persist invalidation when a saved facade changes. */
export function carryManualCutList<T extends Record<string,any>>(previous: unknown,next:T):T {
  const prior=normalizeManualCutList(asObject(previous).manualCutList);
  const list=prior??normalizeManualCutList(next.manualCutList);
  if(!list) return next;
  const changed=prior && manualFacadeFingerprint(previous)!==manualFacadeFingerprint(next);
  const stale=Boolean(changed || list.invalidated || list.verification && list.verification.fingerprint!==manualReviewFingerprint(next,list));
  return {...next,manualCutList:stale?{...list,verification:null,invalidated:true}:list};
}
/** Exact matching example or calibrated preliminary draft. Neither is verified automatically. */
export function seedManualCutDraft(itemValue: unknown): ManualCutList | undefined {
  const item=asObject(itemValue) as ReferenceItem;
  const reference=matchingDocumentReference(item);
  const copies=number(item.quantity)??1;
  if(!validCount(copies))return undefined;
  const calibrated = reference ? undefined : calibratedGioSafeDraft(item);
  const profiles=reference ? documentReferenceProfiles({...item,glassReferenceId:reference.id}) : calibrated?.profiles || [];
  if(!profiles.length || profiles.length>MAX_MANUAL_CUT_ROWS)return undefined;
  const rows=profiles.map(([code,name,lengthMm,perSystem],index)=>({...blankManualCutRow("reference-"+(index+1)),code,name,lengthMm,quantity:perSystem*copies}));
  return {rows,source:reference ? "WinNice örnek imalat formu: "+reference.id+" (örnek, teyit gerekli)" : "",verifiedBy:"",verification:null};
}
