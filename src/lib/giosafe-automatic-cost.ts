// Financial approximation only. Never produce cut, stock, order or BOM rows.
import { gioSafeConsumptionPlan, gioSafeFinancialDraft, type GioSafeConsumptionSettings } from "./giosafe-consumption-cost";
import { getGioSafeCatalogRow, getGioSafeCalibratedProfileRate, getGioSafeGlassRate, getGioSafeUniformProfileRate, isGioSafeFinish, type GioSafePriceCatalog, type GioSafeFinish } from "./giosafe-price-catalog";
import type { GioSafeReferenceItem } from "./giosafe-reference";
import {gioSafeEquipmentCost,normalizeGioSafeProcurement,procurementUpliftPct,type GioSafeProcurement} from "./giosafe-procurement";

const money=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;
export type GioSafeAccessoryBasis = "catalog-rows"|"allowance";

/** Financial extension of the independently evidenced 2800×2301 accessory
 * order: one kit and the observed seal/brush lengths. No production rows
 * escape this function, and SKU prices must match the actual finish + unit. */
export function estimateGioSafeAccessories(
  items:readonly GioSafeReferenceItem[],catalog:GioSafePriceCatalog|null|undefined,accessoryNetPerSystem:number|null|undefined,
):{total:number;basis:GioSafeAccessoryBasis}|null{
  let systems=0,sum=0,matched=!!catalog;
  for(const item of items){
    const copies=Number(item.quantity),w=Number(item.widthCm)*10,h=Number(item.heightCm)*10;
    if(!Number.isSafeInteger(copies)||copies<=0||!gioSafeFinancialDraft(item,true))return null;
    systems+=copies;
    if(!isGioSafeFinish(item.aluminumColor))return null;
    const base=Math.floor((h-244)/3),bottom=base+2,upperMiddle=h-244-base;
    const brush=3*(w-184)+(w-176);
    const requirements=[
      ["153-15-10-02","piece",1],
      ["153-15-21-18","m",2*w/1000],
      ["153-15-21-01","m",2*bottom/1000],
      ["153-15-21-16","m",w/1000],
      ["153-04-01-08","m",brush/1000],
      ["153-04-01-05","m",(brush+16*(h-173)+18*(upperMiddle+10))/1000],
    ] as const;
    for(const [code,unit,quantity] of requirements){
      const row=getGioSafeCatalogRow(catalog,item.aluminumColor,code);
      if(!row||row.unit!==unit||row.kind==="profile"||!Number.isFinite(row.netUnitPrice)||row.netUnitPrice<=0||!Number.isFinite(quantity)||quantity<=0){matched=false;continue;}
      sum+=row.netUnitPrice*quantity*copies;
    }
  }
  if(!systems)return null;
  if(matched&&Number.isFinite(sum)&&sum>0&&sum<=Number.MAX_SAFE_INTEGER/100)return {total:money(sum),basis:"catalog-rows"};
  if(accessoryNetPerSystem==null||!Number.isFinite(accessoryNetPerSystem)||accessoryNetPerSystem<=0)return null;
  const fallback=money(systems*accessoryNetPerSystem);
  return Number.isFinite(fallback)&&fallback<=Number.MAX_SAFE_INTEGER/100?{total:fallback,basis:"allowance"}:null;
}
export function automaticGioSafeCost(
  items:readonly GioSafeReferenceItem[],
  options:GioSafeConsumptionSettings,
  catalog:GioSafePriceCatalog|null|undefined,
  /** Separately evidenced and editable historical budget per complete system. */
  accessoryNetPerSystem:number|null|undefined,
  procurement?:GioSafeProcurement,
){
  const plan=gioSafeConsumptionPlan(items,{...options,allowBroadFinancialEstimate:true});
  if(!plan)return {plan:null,cost:null,reason:"geometry" as const};
  if(!catalog)return {plan,cost:null,reason:"catalog" as const};
  const accessoryEstimate=estimateGioSafeAccessories(items,catalog,accessoryNetPerSystem);
  if(!accessoryEstimate)return {plan,cost:null,reason:"accessories" as const};
  // Old snapshots can still be read. A new selection must be complete and
  // every chosen piece explicitly priced. The historical accessory budget
  // is from the motorless kit/fitil/conta reference, not an actual motor.
  const selection=normalizeGioSafeProcurement(procurement);
  const equipment=selection?gioSafeEquipmentCost(items,catalog,selection):undefined;
  if(procurement!==undefined&&(!selection||!equipment))return {plan,cost:null,reason:"equipment" as const};
  const procurementTermMonths=selection?.termMonths??0;
  const procurementUpliftPctValue=procurementUpliftPct(selection);
  const factor=1+procurementUpliftPctValue/100;
  let glass=0,usedReverseGlassRate=false,usedFinishProxy=false;
  const finishes=new Map<GioSafeFinish,GioSafeReferenceItem[]>();
  for(const item of items){
    if(!isGioSafeFinish(item.aluminumColor))return {plan,cost:null,reason:"aluminum" as const};
    const finish=item.aluminumColor;
    finishes.set(finish,[...(finishes.get(finish)||[]),item]);
    const type=String(item.glassType),color=String(item.glassColor);
    let glassRate=getGioSafeGlassRate(catalog,type,color)?.netUnitPrice;
    // Cost-only proxy for the same two panes in reversed layer order; never
    // use this as a supplier price or alter the production layer order.
    if(glassRate===undefined&&type==="4+12+4"&&["Füme+Şeffaf","Şeffaf+Füme"].includes(color)){
      glassRate=getGioSafeGlassRate(catalog,type,color==="Füme+Şeffaf"?"Şeffaf+Füme":"Füme+Şeffaf")?.netUnitPrice;
      if(glassRate!==undefined)usedReverseGlassRate=true;
    }
    if(glassRate===undefined||!Number.isFinite(glassRate)||glassRate<=0)return {plan,cost:null,reason:"glass" as const};
    const draft=gioSafeFinancialDraft(item,true);
    if(!draft)return {plan,cost:null,reason:"geometry" as const};
    const area=draft.glass.reduce((sum,row)=>sum+row.widthMm*row.heightMm*row.perSystem*Number(item.quantity)/1e6,0);
    glass+=area*glassRate;
  }
  let aluminum=0,scrap=0,fullStockAluminum=0;
  for(const [finish,group] of finishes){
    let rate=getGioSafeCalibratedProfileRate(catalog,finish)?.netUnitPrice;
    if(rate===undefined&&finish!=="Antrasit Gri"){
      rate=getGioSafeUniformProfileRate(catalog,finish);
      if(rate!==undefined)usedFinishProxy=true;
    }
    if(rate===undefined||!Number.isFinite(rate)||rate<=0)return {plan,cost:null,reason:"aluminum" as const};
    const groupPlan=finishes.size===1?plan:gioSafeConsumptionPlan(group,{...options,allowBroadFinancialEstimate:true});
    if(!groupPlan)return {plan,cost:null,reason:"geometry" as const};
    aluminum+=groupPlan.netKg*rate;scrap+=groupPlan.wasteKg*rate;fullStockAluminum+=groupPlan.purchasedKg*rate;
  }
  glass=money(glass);aluminum=money(aluminum*factor);scrap=money(scrap*factor);
  const accessories=money(accessoryEstimate.total*factor);
  // The 12-month reference documents accessory/profiles/scrap uplift. Motor and
  // remote terms are not evidenced by that report: keep their confirmed net
  // catalogue rate rather than inventing a supplier surcharge.
  const motor=equipment?.motor??0,remote=equipment?.remote??0;
  fullStockAluminum=money(fullStockAluminum*factor);
  const total=money(glass+aluminum+scrap+accessories+motor+remote);
  const fullStockTotal=money(glass+fullStockAluminum+accessories+motor+remote);
  if(![glass,aluminum,scrap,accessories,motor,remote,total,fullStockAluminum,fullStockTotal].every(n=>Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER/100)||total<=0)return {plan,cost:null,reason:"geometry" as const};
  return {plan,cost:{glass,aluminum,scrap,accessories,motor,remote,total,procurementTermMonths,procurementUpliftPct:procurementUpliftPctValue,
    motorQuantity:equipment?.motorQuantity??0,remoteQuantity:equipment?.remoteQuantity??0,
    netKg:plan.netKg,wasteKg:plan.wasteKg,reusableKg:plan.reusableKg,purchasedKg:plan.purchasedKg,fullStockAluminum,fullStockTotal},reason:null,usedReverseGlassRate,usedFinishProxy,accessoryBasis:accessoryEstimate.basis};
}
