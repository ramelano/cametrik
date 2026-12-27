import { calcQuoteTotals, type PricedItem } from "./pricing";

export type StudioProfitItem = PricedItem & { seriesId?: string };
export type StudioSeriesCost = { id: string; baseCostPerM2: number };
export type StudioCosts = { glassPricePerM2: number; travelCost: number; teamSize: number; workDays: number; dailyAllowance: number };
export type ProfitTotals = ReturnType<typeof calcQuoteTotals>;

/** VAT collected from the customer is not sales profit. Discounts reduce the
 * net sales revenue even when the quote is printed VAT-exclusive. */
export function quoteNetSales(totals: ProfitTotals): number {
  return totals.grandTotal - totals.vatAmount;
}

const itemArea = (item: PricedItem) => Number(item.widthCm || 0) * Number(item.heightCm || 0) * Number(item.quantity || 1) / 10000;

/** Preserve the studio's existing general cost estimate. Field and reference
 * material estimates are separate; this does not rewrite accounting records. */
export function studioProfit(items: StudioProfitItem[], series: StudioSeriesCost[], costs: StudioCosts, totals: ProfitTotals) {
  const glassAdjustment = Number(costs.glassPricePerM2 ?? 850) - 850;
  const material = items.reduce((sum, item) => {
    const selected = series.find(candidate => candidate.id === item.seriesId) || series[0];
    return sum + (Number(selected?.baseCostPerM2 || 0) + glassAdjustment) * itemArea(item);
  }, 0);
  const travel = Number(costs.travelCost) || 0;
  const team = Number(costs.teamSize) * Number(costs.workDays) * Number(costs.dailyAllowance || 0);
  const field = travel + team;
  const totalCost = material + field;
  const netSales = quoteNetSales(totals);
  const profit = netSales - totalCost;
  return { material, travel, team, field, totalCost, netSales, profit, marginPct: netSales > 0 ? profit / netSales * 100 : 0, vat: totals.vatAmount, customerTotal: totals.grandTotal };
}

/**
 * Apply a quote-wide target (after discount, before VAT) to the actual rows
 * that will be saved and printed, preserving their relative unit prices.
 * Unit prices are rounded up to kuruş; the app rounds each line to whole TL.
 * Binary search picks the lowest proportional scale achieving the target
 * with the exact same rounding/discount calculation as the customer total.
 */
export function planStudioTargetPrices<T extends PricedItem>(items: T[], totalCost: number, target: number, discount: number): { items: T[]; totals: ProfitTotals } | null {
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
    const totals = calcQuoteTotals(priced, discount, false);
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
