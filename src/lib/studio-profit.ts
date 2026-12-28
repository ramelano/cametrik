import { calcQuoteTotals, type PricedItem, type QuoteRoundingPolicy } from "./pricing";
import { estimateQuoteCost, type QuoteCostItem, type SeriesCost } from "./quote-profit";
import type { WorkshopSettings, LaborKind } from "./workshop-settings";
import {normalizeGioSafeProcurement,type GioSafeProcurement} from "./giosafe-procurement";
import {manualCutListStatus} from "./manual-cut-list";

export type StudioProfitItem = PricedItem & QuoteCostItem & { panels?: number | string; glassReferenceId?: string; aluminumColor?: string; openingDirection?: string; angleDeg?: number | string; hole?:unknown; holeNote?:unknown; manualCutList?:unknown };
export type StudioCosts = {
  glassPricePerM2: number; aluminumKgPrice: number; workshop: WorkshopSettings;
  travelCost: number; teamSize: number; workDays: number; dailyAllowance: number;
  /** User's independently confirmed total material cost, including waste, excluding VAT. */
  materialOverride?: number | null;
  laborKind?: LaborKind;
  /** Unsupported Gio-Safe consumption must not silently use the legacy area tariff. */
  requiresExplicitMaterial?: boolean;
  catalogMaterial?: CatalogMaterialEstimate | null;
  procurement?: GioSafeProcurement;
  pricingPolicy?:QuoteRoundingPolicy;
};
export type ProfitTotals = ReturnType<typeof calcQuoteTotals>;
export type CatalogMaterialEstimate = {total:number;glass:number;aluminum:number;scrap:number;accessories:number;extrapolated:boolean;usedReverseGlassRate:boolean;usedFinishProxy:boolean;accessoryBasis?:"catalog-rows"|"allowance";
  motor?:number;remote?:number;motorQuantity?:number;remoteQuantity?:number;procurementTermMonths?:0|12;procurementUpliftPct?:number;
  netKg?:number;wasteKg?:number;reusableKg?:number;purchasedKg?:number;fullStockAluminum?:number;fullStockTotal?:number;
};
export type QuoteCostEstimate = {
  version: 1; signature: string; materialBase: number; scrap: number; material: number;
  travel: number; enteredTeam: number; tariffLabor: number; team: number; field: number;
  totalCost: number; materialOverride: number | null; laborKind?: LaborKind;
  catalogMaterial?: CatalogMaterialEstimate;
};

/** VAT collected from the customer is not sales profit. Discounts reduce net revenue. */
export function quoteNetSales(totals: ProfitTotals): number {
  return totals.grandTotal - totals.vatAmount;
}

const itemArea = (item: PricedItem) => Number(item.widthCm || 0) * Number(item.heightCm || 0) * Number(item.quantity || 1) / 10000;

// Selling price, discount and quote identifiers don't drive cost. A change in geometry,
// options or site inputs requires a fresh estimate; later tariff edits alone do not
// silently rewrite a previously saved quote's estimated margin.
export function costSignature(items: StudioProfitItem[], costs: Pick<StudioCosts, "travelCost" | "teamSize" | "workDays" | "materialOverride" | "laborKind" | "procurement">) {
  const purchase=normalizeGioSafeProcurement(costs.procurement);
  const geometryOverrides=items.map(i=>{
    if(i.seriesId!=="giosafe-giyotin")return null;
    const holes=[String(i.hole??"").trim(),String(i.holeNote??"").trim()];
    const review=manualCutListStatus(i);
    return holes.some(Boolean)||review.state==="verified"||review.state==="stale"
      ? [holes,review.state,(review.list?.rows||[]).map(r=>[r.code,r.lengthMm,r.quantity,r.leftAngleDeg,r.rightAngleDeg])] : null;
  });
  return JSON.stringify([
    items.map(i => [String(i.seriesId || ""), Number(i.widthCm), Number(i.heightCm), Number(i.quantity ?? 1), String(i.glassType || ""), String(i.glassColor || ""), Boolean(i.motorized), Number(i.panels || 0), String(i.glassReferenceId || ""), String(i.aluminumColor || ""), String(i.openingDirection || ""), Number(i.angleDeg || 0)]),
    Number(costs.travelCost), Number(costs.teamSize), Number(costs.workDays), costs.materialOverride == null ? null : Number(costs.materialOverride),
    ...(costs.laborKind === "knockdown" ? ["knockdown"] : []), // keep legacy install snapshots compatible
    ...(purchase?[["procurement-v1",purchase.motorCode,purchase.remoteCode,purchase.remoteQuantity,purchase.termMonths]]:costs.procurement!==undefined?[["invalid-procurement"]]:[]),
    ...(geometryOverrides.some(Boolean)?[["geometry-overrides",geometryOverrides]]:[])
  ]);
}

export function readCostEstimate(value: unknown, signature?: string): QuoteCostEstimate | null {
  if (!value || typeof value !== "object") return null;
  const v = value as QuoteCostEstimate;
  if (v.version !== 1 || typeof v.signature !== "string" || (signature !== undefined && v.signature !== signature)) return null;
  if (![v.materialBase, v.scrap, v.material, v.travel, v.enteredTeam, v.tariffLabor, v.team, v.field, v.totalCost].every(n => typeof n === "number" && Number.isFinite(n) && n >= 0)) return null;
  if (v.materialOverride !== null && !(typeof v.materialOverride === "number" && Number.isFinite(v.materialOverride) && v.materialOverride > 0)) return null;
  if (v.laborKind !== undefined && v.laborKind !== "install" && v.laborKind !== "knockdown") return null;
  if (Math.abs(v.material - (v.materialBase + v.scrap)) > 0.01 || Math.abs(v.team - (v.laborKind === "knockdown" ? v.enteredTeam + v.tariffLabor : Math.max(v.enteredTeam, v.tariffLabor))) > 0.01 ||
      Math.abs(v.field - (v.travel + v.team)) > 0.01 || Math.abs(v.totalCost - (v.material + v.field)) > 0.01) return null;
  if (v.materialOverride !== null && Math.abs(v.material - v.materialOverride) > 0.01) return null;
  if(v.catalogMaterial){
    const c=v.catalogMaterial;
    if(v.materialOverride!==null||![c.total,c.glass,c.aluminum,c.scrap,c.accessories].every(n=>typeof n==="number"&&Number.isFinite(n)&&n>=0)||
      typeof c.extrapolated!=="boolean"||typeof c.usedReverseGlassRate!=="boolean"||typeof c.usedFinishProxy!=="boolean"||(c.accessoryBasis!==undefined&&c.accessoryBasis!=="catalog-rows"&&c.accessoryBasis!=="allowance")||
      Math.abs(c.total-(c.glass+c.aluminum+c.scrap+c.accessories+(c.motor??0)+(c.remote??0)))>0.01||Math.abs(v.material-c.total)>0.01||Math.abs(v.scrap-c.scrap)>0.01)return null;
    const extras=[c.motor,c.remote,c.motorQuantity,c.remoteQuantity,c.procurementTermMonths,c.procurementUpliftPct,c.netKg,c.wasteKg,c.reusableKg,c.purchasedKg,c.fullStockAluminum,c.fullStockTotal];
    if(extras.some(n=>n!==undefined)){
      if(!extras.every(n=>typeof n==="number"&&Number.isFinite(n)&&n>=0)||
        !Number.isSafeInteger(c.motorQuantity)||!Number.isSafeInteger(c.remoteQuantity)||
        (c.motorQuantity===0)!==(c.motor===0)||(c.remoteQuantity===0)!==(c.remote===0)||
        !(c.procurementTermMonths===0&&c.procurementUpliftPct===0||c.procurementTermMonths===12&&c.procurementUpliftPct===21)||
        Math.abs(c.purchasedKg!-(c.netKg!+c.wasteKg!+c.reusableKg!))>0.001||
        c.fullStockAluminum!+0.011<c.aluminum+c.scrap||
        Math.abs(c.fullStockTotal!-(c.glass+c.fullStockAluminum!+c.accessories+c.motor!+c.remote!))>0.01)return null;
    }
  }
  return v;
}

// The same detailed, explicitly estimated material model powers Studio and Forms.
// Installation tariff and entered team cost both represent installation labour:
// use the larger, not their sum. A user-confirmed material total replaces (does
// not add to) the model's material and scrap estimate.
export function buildCostEstimate(items: StudioProfitItem[], series: SeriesCost[], costs: StudioCosts): QuoteCostEstimate {
  const detail = estimateQuoteCost(items, series, costs);
  const override = costs.materialOverride != null && Number.isFinite(costs.materialOverride) && costs.materialOverride > 0 ? costs.materialOverride : null;
  const catalog=override===null?costs.catalogMaterial:null;
  const materialMissing=override===null&&!catalog&&costs.requiresExplicitMaterial===true;
  const materialBase = override ?? (catalog ? catalog.total-catalog.scrap : materialMissing ? NaN : detail.material);
  const scrap = override === null ? catalog ? catalog.scrap : materialMissing ? NaN : Math.max(0, detail.scrap) : 0;
  const material = materialBase + scrap;
  const travel = Math.max(0, Number(costs.travelCost) || 0);
  const enteredTeam = Math.max(0, Number(costs.teamSize) * Number(costs.workDays) * Number(costs.dailyAllowance || 0));
  const tariffLabor = detail.labor;
  const team = costs.laborKind === "knockdown" ? enteredTeam + tariffLabor : Math.max(enteredTeam, tariffLabor);
  const field = travel + team;
  return { version: 1, signature: costSignature(items, costs), materialBase, scrap, material, travel, enteredTeam, tariffLabor, team, field, totalCost: material + field, materialOverride: override, ...(catalog?{catalogMaterial:catalog}:{}), ...(costs.laborKind === "knockdown" ? { laborKind: "knockdown" as const } : {}) };
}

export function studioProfit(items: StudioProfitItem[], series: SeriesCost[], costs: StudioCosts, totals: ProfitTotals, existingEstimate?: unknown) {
  const saved = readCostEstimate(existingEstimate, costSignature(items, costs));
  const estimate = saved ?? buildCostEstimate(items, series, costs);
  const materialMissing = !saved && costs.requiresExplicitMaterial===true && estimate.materialOverride===null && !estimate.catalogMaterial;
  const netSales = quoteNetSales(totals);
  const fieldInputsValid = (costs.procurement===undefined||Boolean(normalizeGioSafeProcurement(costs.procurement))) && [costs.travelCost, costs.teamSize, costs.workDays].every(n => Number.isFinite(n) && n >= 0)
    && Number.isSafeInteger(costs.teamSize) && ((costs.teamSize === 0) === (costs.workDays === 0))
    && (Boolean(saved) || (Number.isFinite(costs.dailyAllowance) && costs.dailyAllowance >= 0));
  const costValid = fieldInputsValid && Boolean(readCostEstimate(estimate, costSignature(items, costs)))
    && items.length>0 && items.every(item => Number.isFinite(itemArea(item)) && itemArea(item)>0 && Number.isSafeInteger(Number(item.quantity ?? 1)) && Number(item.quantity ?? 1)>0);
  const profit = costValid ? netSales - estimate.totalCost : NaN;
  return { ...estimate, estimate: materialMissing ? null : estimate, materialMissing, costValid, fromSavedEstimate: Boolean(saved), netSales, profit, marginPct: costValid && netSales > 0 ? profit / netSales * 100 : NaN, vat: totals.vatAmount, customerTotal: totals.grandTotal };
}

/**
 * Apply a quote-wide target (after discount, before VAT) to the actual rows
 * that will be saved and printed, preserving their relative unit prices.
 * Unit prices are rounded up to kuruş; the app rounds each line to whole TL.
 * Binary search picks the lowest proportional scale achieving the target
 * with the exact same rounding/discount calculation as the customer total.
 */
export function planStudioTargetPrices<T extends PricedItem>(items: T[], totalCost: number, target: number, discount: number,policy:QuoteRoundingPolicy="legacy"): { items: T[]; totals: ProfitTotals } | null {
  if (!items.length || !Number.isFinite(totalCost) || totalCost < 0 || !Number.isFinite(target) || target < 0 ||
      !Number.isFinite(discount) || discount < 0 || discount > 60 ||
      items.some(item => !(Number(item.widthCm) > 0 && Number(item.heightCm) > 0 && Number.isSafeInteger(Number(item.quantity)) && Number(item.quantity) > 0 &&
        Number.isFinite(itemArea(item)) && itemArea(item) > 0 && Number.isFinite(Number(item.unitPrice)) && Number(item.unitPrice) >= 0))) return null;
  const requiredNet = Math.ceil(totalCost + target);
  if (!Number.isSafeInteger(requiredNet)) return null;
  const positives = items.filter(item => Number(item.unitPrice) > 0);
  // Keep deliberately free lines free when other rows have positive prices.
  // If every price is unset/zero, use equal starting unit rates.
  const basePrices = items.map(item => positives.length ? Number(item.unitPrice) : 1);
  const make = (scale: number) => {
    const priced = items.map((item, i) => ({ ...item, unitPrice: Math.ceil(basePrices[i] * scale * 100) / 100 }));
    const totals = calcQuoteTotals(priced, discount, false,20,policy);
    return { items: priced, totals };
  };
  if (!requiredNet) return make(0);
  const baseSubtotal = items.reduce((sum, item, i) => sum + itemArea(item) * basePrices[i], 0);
  if (!Number.isFinite(baseSubtotal) || baseSubtotal <= 0) return null;
  let low = 0, high = Math.max(1, requiredNet / (baseSubtotal * (1 - discount / 100)));
  let good = make(high);
  for (let i = 0; i < 64 && good.totals.grandTotal < requiredNet; i++) {
    high *= 2; good = make(high);
  }
  if (!Number.isSafeInteger(good.totals.subtotal) || good.totals.grandTotal < requiredNet) return null;
  for (let i = 0; i < 64; i++) {
    const middle = (low + high) / 2;
    if (middle === low || middle === high) break;
    const candidate = make(middle);
    if (candidate.totals.grandTotal >= requiredNet) { high = middle; good = candidate; }
    else low = middle;
  }
  return good;
}
