// Schema and immutable edits for a tenant-provided price catalogue.
// Actual supplier rates must be obtained from authorized private tenant
// settings. Never embed private pricing lists in the public application bundle.
export const GIOSAFE_FINISHES=["Eloksal","Bronz","Antrasit Gri","Pres","RAL"] as const;
export type GioSafeFinish=typeof GIOSAFE_FINISHES[number];
export const GIOSAFE_CATALOG_KINDS=["profile","accessory","motor","remote","other"] as const;
export const GIOSAFE_CATALOG_UNITS=["kg","m","piece","unknown"] as const;
export type GioSafeCatalogRow={
  code:string;name:string;kind:typeof GIOSAFE_CATALOG_KINDS[number];unit:typeof GIOSAFE_CATALOG_UNITS[number];
  kgPerM:number;stockMm:number;
  netUnitPrice:number;vatRate:number;grossUnitPrice:number;
};
export type GioSafeGlassRate={
  glassType:string;glassColor:string;unit:"m2";sourceDate:string;
  netUnitPrice:number;vatRate:number;grossUnitPrice:number;
};
/** A separately evidenced 03-series aggregate tariff; NEVER inferred from
 * 01 profile SKUs in a similarly named finish catalogue. */
export type GioSafeCalibratedProfileRate={
  finish:GioSafeFinish;scope:"153-15-03";unit:"kg";sourceDate:string;
  netUnitPrice:number;vatRate:number;grossUnitPrice:number;
};
/** Historical project-wide motor + accessories per system; an estimated
 * allowance for costing, not a verified bill of materials or ordering rule. */
export type GioSafeAccessoryMotorAllowance={
  netPerSystem:number;sourceDate:string;sourceWidthMm:number;sourceHeightMm:number;
};
export type GioSafePriceCatalog={
  version:1;sourceDate:string;currency:"TRY";
  finishes:Record<GioSafeFinish,GioSafeCatalogRow[]>;
  glass:GioSafeGlassRate[];calibratedProfileRates?:GioSafeCalibratedProfileRate[];accessoryMotorAllowance?:GioSafeAccessoryMotorAllowance;
};
export type GioSafeCatalogPriceOverride={finish:GioSafeFinish;code:string;netUnitPrice:number;vatRate?:number};
export type GioSafeGlassRateOverride={glassType:string;glassColor:string;netUnitPrice:number;vatRate?:number;sourceDate?:string};
export type GioSafeCalibratedProfileRateOverride={finish:GioSafeFinish;netUnitPrice:number;vatRate?:number;sourceDate?:string};
const MAX_ROWS=1000, MAX_PRICE=Number.MAX_SAFE_INTEGER/100;
const record=(value:unknown):Record<string,unknown>|null=>{
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const proto=Object.getPrototypeOf(value);
  return proto===Object.prototype||proto===null?value as Record<string,unknown>:null;
};
const text=(value:unknown,max:number):string|null=>typeof value==="string"&&value.trim()&&value.trim().length<=max?value.trim():null;
const finite=(value:unknown,min:number,max:number):value is number=>typeof value==="number"&&Number.isFinite(value)&&value>=min&&value<=max;
const roundMoney=(v:number)=>Math.round((v+Number.EPSILON)*100)/100;
const isPrice=(v:unknown):v is number=>finite(v,0,MAX_PRICE)&&Math.abs(v-roundMoney(v))<0.0000001;
const isVat=(v:unknown):v is number=>finite(v,0,100)&&Math.abs(v-roundMoney(v))<0.0000001;
const codeText=(value:unknown):string|null=>{
  const s=text(value,80);
  return s&&/^[a-zA-Z0-9][a-zA-Z0-9-]*$/.test(s)?s:null;
};
const isoDate=(value:unknown):value is string=>{
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const d=new Date(value+"T00:00:00Z");
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
};
export function isGioSafeFinish(value:unknown):value is GioSafeFinish {
  return (GIOSAFE_FINISHES as readonly unknown[]).includes(value);
}
function readPrice(row:Record<string,unknown>){
  const {netUnitPrice,vatRate,grossUnitPrice}=row;
  if(!isPrice(netUnitPrice)||!isVat(vatRate)||!isPrice(grossUnitPrice))return null;
  // Keep the printed net and gross values. A source can differ by one cent
  // from rounding the displayed net rate (its underlying unit price may
  // have more precision); larger inconsistencies are not silently repaired.
  if(Math.abs(roundMoney(netUnitPrice*(1+vatRate/100))-grossUnitPrice)>0.010001)return null;
  return {netUnitPrice,vatRate,grossUnitPrice};
}
export function normalizeGioSafeCatalogRow(value:unknown):GioSafeCatalogRow|null {
  const row=record(value);if(!row)return null;
  const code=codeText(row.code),name=text(row.name,200),prices=readPrice(row);
  const {kind,unit,kgPerM,stockMm}=row;
  if(!code||!name||!prices||!(GIOSAFE_CATALOG_KINDS as readonly unknown[]).includes(kind)||!(GIOSAFE_CATALOG_UNITS as readonly unknown[]).includes(unit)||!finite(kgPerM,0,1000)||!finite(stockMm,0,100000)||!Number.isSafeInteger(stockMm))return null;
  if(kind==="profile"&&(unit!=="kg"||kgPerM<=0||stockMm<=0))return null;
  return {code,name,kind:kind as GioSafeCatalogRow["kind"],unit:unit as GioSafeCatalogRow["unit"],kgPerM,stockMm,...prices};
}
export function normalizeGioSafeGlassRate(value:unknown):GioSafeGlassRate|null {
  const row=record(value);if(!row)return null;
  const glassType=text(row.glassType,100),glassColor=text(row.glassColor,100),prices=readPrice(row);
  if(!glassType||!glassColor||!prices||row.unit!=="m2"||!isoDate(row.sourceDate))return null;
  return {glassType,glassColor,unit:"m2",sourceDate:row.sourceDate,...prices};
}
export function normalizeGioSafeCalibratedProfileRate(value:unknown):GioSafeCalibratedProfileRate|null {
  const row=record(value);if(!row)return null;
  const prices=readPrice(row);
  if(!isGioSafeFinish(row.finish)||row.scope!=="153-15-03"||row.unit!=="kg"||!isoDate(row.sourceDate)||!prices)return null;
  return {finish:row.finish,scope:"153-15-03",unit:"kg",sourceDate:row.sourceDate,...prices};
}
/** Reject malformed/duplicate keys, unknown finish keys, non-finite prices
 * and inconsistent VAT. Strip unrecognized fields instead of persisting
 * arbitrary metadata or personal data. No silent sample or zero fallback. */
export function normalizeGioSafePriceCatalog(value:unknown):GioSafePriceCatalog|null {
  const raw=record(value);
  if(!raw||raw.version!==1||raw.currency!=="TRY"||!isoDate(raw.sourceDate))return null;
  const finishes=record(raw.finishes);
  if(!finishes||Object.keys(finishes).length!==GIOSAFE_FINISHES.length||Object.keys(finishes).some(f=>!isGioSafeFinish(f)))return null;
  const result={} as GioSafePriceCatalog["finishes"];
  for(const finish of GIOSAFE_FINISHES){
    const rows=finishes[finish];if(!Array.isArray(rows)||rows.length>MAX_ROWS)return null;
    const normalized:GioSafeCatalogRow[]=[],keys=new Set<string>();
    for(const rawRow of rows){
      const row=normalizeGioSafeCatalogRow(rawRow);
      if(!row||keys.has(row.code))return null;
      keys.add(row.code);normalized.push(row);
    }
    result[finish]=normalized;
  }
  if(!Array.isArray(raw.glass)||raw.glass.length>MAX_ROWS)return null;
  const glass:GioSafeGlassRate[]=[],keys=new Set<string>();
  for(const rawRow of raw.glass){
    const row=normalizeGioSafeGlassRate(rawRow);if(!row)return null;
    const key=JSON.stringify([row.glassType,row.glassColor]);if(keys.has(key))return null;
    keys.add(key);glass.push(row);
  }
  let calibratedProfileRates:GioSafeCalibratedProfileRate[]|undefined;
  if(raw.calibratedProfileRates!==undefined){
    if(!Array.isArray(raw.calibratedProfileRates)||raw.calibratedProfileRates.length>GIOSAFE_FINISHES.length)return null;
    calibratedProfileRates=[];
    const finishesSeen=new Set<GioSafeFinish>();
    for(const rawRow of raw.calibratedProfileRates){
      const row=normalizeGioSafeCalibratedProfileRate(rawRow);
      if(!row||finishesSeen.has(row.finish))return null;
      finishesSeen.add(row.finish);calibratedProfileRates.push(row);
    }
  }
  let accessoryMotorAllowance:GioSafeAccessoryMotorAllowance|undefined;
  if(raw.accessoryMotorAllowance!==undefined){
    const allowance=record(raw.accessoryMotorAllowance);
    if(!allowance||!isPrice(allowance.netPerSystem)||allowance.netPerSystem<=0||!isoDate(allowance.sourceDate)||!Number.isSafeInteger(allowance.sourceWidthMm)||!Number.isSafeInteger(allowance.sourceHeightMm)||!finite(allowance.sourceWidthMm,1,100000)||!finite(allowance.sourceHeightMm,1,100000))return null;
    accessoryMotorAllowance={netPerSystem:allowance.netPerSystem,sourceDate:allowance.sourceDate,sourceWidthMm:allowance.sourceWidthMm,sourceHeightMm:allowance.sourceHeightMm};
  }
  return {version:1,currency:"TRY",sourceDate:raw.sourceDate,finishes:result,glass,...(calibratedProfileRates?{calibratedProfileRates}:{}),...(accessoryMotorAllowance?{accessoryMotorAllowance}:{})};
}
/** Exact keys only: no case-insensitive alias, color substitution or
 * cross-code conversion (e.g. 01 versus 03). */
export function getGioSafeCatalogRow(catalog:GioSafePriceCatalog|null|undefined,finish:GioSafeFinish,code:string):GioSafeCatalogRow|undefined {
  return catalog&&isGioSafeFinish(finish)?catalog.finishes[finish]?.find(row=>row.code===code):undefined;
}
export function getGioSafeGlassRate(catalog:GioSafePriceCatalog|null|undefined,glassType:string,glassColor:string):GioSafeGlassRate|undefined {
  return catalog?.glass.find(row=>row.glassType===glassType&&row.glassColor===glassColor);
}
/** Exact finish and explicit 03-series scope, never an alias to 01 SKUs. */
export function getGioSafeCalibratedProfileRate(catalog:GioSafePriceCatalog|null|undefined,finish:GioSafeFinish):GioSafeCalibratedProfileRate|undefined {
  return catalog&&isGioSafeFinish(finish)?catalog.calibratedProfileRates?.find(row=>row.finish===finish&&row.scope==="153-15-03"):undefined;
}
/** A consumption estimate may use one aggregate kg price only while every
 * profile listed for that finish has the same price. No first-row fallback. */
export function getGioSafeUniformProfileRate(catalog:GioSafePriceCatalog|null|undefined,finish:GioSafeFinish):number|undefined {
  if(!catalog||!isGioSafeFinish(finish))return undefined;
  const rows=catalog.finishes[finish]?.filter(row=>row.kind==="profile"&&row.unit==="kg")||[];
  const first=rows[0]?.netUnitPrice;
  return first!==undefined&&rows.every(row=>row.netUnitPrice===first)?first:undefined;
}
export const getGioSafeProfileRate=getGioSafeUniformProfileRate;
function editedPrices(netUnitPrice:unknown,vatRate:unknown){
  if(!isPrice(netUnitPrice)||!isVat(vatRate))return null;
  const grossUnitPrice=roundMoney(netUnitPrice*(1+vatRate/100));
  return isPrice(grossUnitPrice)?{netUnitPrice,vatRate,grossUnitPrice}:null;
}
/** User price overrides change only the selected row/finish. Existing
 * source quantities, catalogue codes and another tenant are never changed. */
export function setGioSafeCatalogPrice(catalog:GioSafePriceCatalog,finish:GioSafeFinish,code:string,netUnitPrice:number,vatRate?:number):GioSafePriceCatalog|null {
  const original=getGioSafeCatalogRow(catalog,finish,code);
  if(!original)return null;
  const prices=editedPrices(netUnitPrice,vatRate??original.vatRate);if(!prices)return null;
  if(prices.netUnitPrice===original.netUnitPrice&&prices.vatRate===original.vatRate)return catalog;
  return {...catalog,finishes:{...catalog.finishes,[finish]:catalog.finishes[finish].map(row=>row.code===code?{...row,...prices}:row)}};
}
/** Explicit glass type + exact layer/color order. Allows user-entered rates
 * for new combinations; no automatic mirror or duplicate rate. Supply VAT
 * for a new row; retain the previous VAT when an existing rate is edited. */
export function setGioSafeGlassRate(catalog:GioSafePriceCatalog,glassType:string,glassColor:string,netUnitPrice:number,vatRate?:number,sourceDate?:string):GioSafePriceCatalog|null {
  const type=text(glassType,100),color=text(glassColor,100);
  if(!type||!color)return null;
  const original=getGioSafeGlassRate(catalog,type,color);
  const prices=editedPrices(netUnitPrice,vatRate??original?.vatRate);if(!prices)return null;
  const date=sourceDate??original?.sourceDate??new Date().toISOString().slice(0,10);
  if(!isoDate(date))return null;
  if(original&&prices.netUnitPrice===original.netUnitPrice&&prices.vatRate===original.vatRate&&date===original.sourceDate)return catalog;
  const row:GioSafeGlassRate={glassType:type,glassColor:color,unit:"m2",sourceDate:date,...prices};
  return {...catalog,glass:original?catalog.glass.map(r=>r.glassType===type&&r.glassColor===color?row:r):[...catalog.glass,row]};
}
/** Edit/add an explicitly provided 03-series cost tariff. It never changes
 * the unrelated supplier catalogue's 01-series item prices or weights. */
export function setGioSafeCalibratedProfileRate(catalog:GioSafePriceCatalog,finish:GioSafeFinish,netUnitPrice:number,vatRate?:number,sourceDate?:string):GioSafePriceCatalog|null {
  if(!isGioSafeFinish(finish))return null;
  const original=getGioSafeCalibratedProfileRate(catalog,finish);
  const prices=editedPrices(netUnitPrice,vatRate??original?.vatRate);if(!prices)return null;
  const date=sourceDate??original?.sourceDate??new Date().toISOString().slice(0,10);
  if(!isoDate(date))return null;
  if(original&&prices.netUnitPrice===original.netUnitPrice&&prices.vatRate===original.vatRate&&date===original.sourceDate)return catalog;
  const row:GioSafeCalibratedProfileRate={finish,scope:"153-15-03",unit:"kg",sourceDate:date,...prices};
  const rows=catalog.calibratedProfileRates||[];
  return {...catalog,calibratedProfileRates:original?rows.map(r=>r.finish===finish?row:r):[...rows,row]};
}
/** Apply explicitly keyed tenant edits to a freshly loaded private default.
 * Invalid or duplicate overrides fail as a whole instead of partially applying. */
export function applyGioSafeCatalogOverrides(catalog:GioSafePriceCatalog,prices:readonly GioSafeCatalogPriceOverride[],glass:readonly GioSafeGlassRateOverride[]=[],calibrated:readonly GioSafeCalibratedProfileRateOverride[]=[]):GioSafePriceCatalog|null {
  let result=catalog;
  const keys=new Set<string>();
  for(const edit of prices){
    const key=JSON.stringify([edit.finish,edit.code]);if(keys.has(key))return null;keys.add(key);
    const next=setGioSafeCatalogPrice(result,edit.finish,edit.code,edit.netUnitPrice,edit.vatRate);if(!next)return null;result=next;
  }
  keys.clear();
  for(const edit of glass){
    const key=JSON.stringify([edit.glassType.trim(),edit.glassColor.trim()]);if(keys.has(key))return null;keys.add(key);
    const next=setGioSafeGlassRate(result,edit.glassType,edit.glassColor,edit.netUnitPrice,edit.vatRate,edit.sourceDate);if(!next)return null;result=next;
  }
  keys.clear();
  for(const edit of calibrated){
    const key=edit.finish;if(keys.has(key))return null;keys.add(key);
    const next=setGioSafeCalibratedProfileRate(result,edit.finish,edit.netUnitPrice,edit.vatRate,edit.sourceDate);if(!next)return null;result=next;
  }
  return result;
}

/** Edit only the historical allowance's current net per-system price.
 * Keep the reference geometry separate from actual quote dimensions. */
export function setGioSafeAccessoryMotorAllowance(catalog:GioSafePriceCatalog,netPerSystem:number):GioSafePriceCatalog|null {
  if(!catalog.accessoryMotorAllowance||!isPrice(netPerSystem)||netPerSystem<=0)return null;
  if(netPerSystem===catalog.accessoryMotorAllowance.netPerSystem)return catalog;
  return {...catalog,accessoryMotorAllowance:{...catalog.accessoryMotorAllowance,netPerSystem}};
}
