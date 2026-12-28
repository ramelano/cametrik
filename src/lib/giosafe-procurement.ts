// Quote-local procurement choices. No supplier price is embedded in the app.
import {getGioSafeCatalogRow,isGioSafeFinish,type GioSafeCatalogRow,type GioSafeFinish,type GioSafePriceCatalog} from "./giosafe-price-catalog";
import type {GioSafeReferenceItem} from "./giosafe-reference";

export type GioSafeProcurement = {motorCode:string;remoteCode:string;remoteQuantity:number;termMonths:0|12};
export const DEFAULT_GIOSAFE_PROCUREMENT: GioSafeProcurement = {motorCode:"153-15-22-02-02",remoteCode:"",remoteQuantity:0,termMonths:0};
export const GIOSAFE_EXCLUDED_MOTOR="excluded";
export const GIOSAFE_12_MONTH_UPLIFT_PCT=21;
const validCode=(s:unknown)=>typeof s==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9-]{0,79}$/.test(s);
const pricedPiece=(row:GioSafeCatalogRow|undefined,kind:"motor"|"remote"):row is GioSafeCatalogRow=>!!row&&row.kind===kind&&row.unit==="piece"&&Number.isFinite(row.netUnitPrice)&&row.netUnitPrice>0;
const round=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;

export function normalizeGioSafeProcurement(value:unknown):GioSafeProcurement|undefined {
  if(!value||typeof value!=="object")return undefined;
  const v=value as GioSafeProcurement;
  if(!validCode(v.motorCode)||!(v.remoteCode===""||validCode(v.remoteCode))||
    !Number.isSafeInteger(v.remoteQuantity)||v.remoteQuantity<0||v.remoteQuantity>500||
    (!!v.remoteCode!==(v.remoteQuantity>0))||!(v.termMonths===0||v.termMonths===12))return undefined;
  return {motorCode:v.motorCode,remoteCode:v.remoteCode,remoteQuantity:v.remoteQuantity,termMonths:v.termMonths};
}
export function procurementUpliftPct(value:GioSafeProcurement|undefined):number{
  return value?.termMonths===12?GIOSAFE_12_MONTH_UPLIFT_PCT:0;
}

function finishesOf(items:readonly GioSafeReferenceItem[]):GioSafeFinish[]|undefined {
  if(!items.length||items.some(i=>i.seriesId!=="giosafe-giyotin"||!isGioSafeFinish(i.aluminumColor)))return undefined;
  return [...new Set(items.map(i=>i.aluminumColor as GioSafeFinish))];
}
/** A motor is priced from each facade's finish catalogue. A project-wide
 * remote has no finish; only an identical, valid common price may be used. */
export function gioSafeEquipmentChoices(items:readonly GioSafeReferenceItem[],catalog:GioSafePriceCatalog|null|undefined,kind:"motor"|"remote"){
  const finishes=finishesOf(items);
  if(!catalog||!finishes?.length)return [];
  return catalog.finishes[finishes[0]].filter(row=>pricedPiece(row,kind)&&finishes.every(f=>{
    const other=getGioSafeCatalogRow(catalog,f,row.code);
    return pricedPiece(other,kind)&&(kind==="motor"||other.netUnitPrice===row.netUnitPrice);
  }));
}

export function gioSafeEquipmentCost(items:readonly GioSafeReferenceItem[],catalog:GioSafePriceCatalog|null|undefined,procurement:GioSafeProcurement){
  const p=normalizeGioSafeProcurement(procurement),finishes=finishesOf(items);
  if(!p||!finishes?.length||!catalog)return null;
  let motor=0,motorQuantity=0;
  for(const item of items){
    const quantity=Number(item.quantity);
    if(!Number.isSafeInteger(quantity)||quantity<=0)return null;
    if(p.motorCode===GIOSAFE_EXCLUDED_MOTOR||item.motorized!==true)continue;
    const row=getGioSafeCatalogRow(catalog,item.aluminumColor as GioSafeFinish,p.motorCode);
    if(!pricedPiece(row,"motor"))return null;
    motor+=row.netUnitPrice*quantity;motorQuantity+=quantity;
  }
  if(p.motorCode!==GIOSAFE_EXCLUDED_MOTOR&&!motorQuantity)return null;
  const remoteRow=p.remoteCode?gioSafeEquipmentChoices(items,catalog,"remote").find(row=>row.code===p.remoteCode):undefined;
  if(p.remoteCode&&!remoteRow)return null;
  const remote=round((remoteRow?.netUnitPrice??0)*p.remoteQuantity);
  motor=round(motor);
  if(![motor,remote].every(n=>Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER/100))return null;
  return {motor,remote,motorQuantity,remoteQuantity:p.remoteQuantity};
}
