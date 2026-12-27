export type PricedItem = { widthCm?: number | string; heightCm?: number | string; quantity?: number | string; unitPrice?: number | string };

/** An explicit 0% is a real rate, not a missing setting. Older quotes
 * without a stored rate still use the current firm fallback. */
export function isValidQuoteVatRate(raw: unknown): boolean {
  return raw != null && String(raw).trim() !== "" && Number.isFinite(Number(raw)) && Number(raw) >= 0 && Number(raw) <= 100;
}

export function resolveQuoteVatRate(value: unknown, fallback: unknown = 20): number {
  return isValidQuoteVatRate(value) ? Number(value) : isValidQuoteVatRate(fallback) ? Number(fallback) : 20;
}

/** Quote totals (area in m², amounts in TL, each line rounded). Extracted unchanged from App.tsx. */
export function calcQuoteTotals(items: PricedItem[], discount: number | string = 0, vat = false, vatRate: number | string = 20) {
  const totalArea = items.reduce((a, it) => a + (Number(it.widthCm) * Number(it.heightCm) * Number(it.quantity || 1)) / 10000, 0);
  const subtotal = items.reduce((a, it) => a + Math.round(((Number(it.widthCm) * Number(it.heightCm) * Number(it.quantity || 1)) / 10000) * Number(it.unitPrice || 0)), 0);
  const discountAmount = Math.round(subtotal * Number(discount || 0) / 100);
  const taxable = Math.max(0, subtotal - discountAmount);
  const vatAmount = vat ? Math.round(taxable * resolveQuoteVatRate(vatRate) / 100) : 0;
  return { totalArea, subtotal, discountAmount, vatAmount, grandTotal: taxable + vatAmount };
}

/** Report both invoice/receivable value and sales after discount, before VAT.
 * Do not recalculate a saved rate from today's tariff. */
export function quoteSaleAmounts(quote: {
  items?: Array<{ widthCm?: unknown; heightCm?: unknown; quantity?: unknown; unitPrice?: unknown }>;
  discountPercent?: unknown; vatIncluded?: unknown; vatRate?: unknown;
}, fallbackVatRate: unknown = 20) {
  const items = (Array.isArray(quote.items) ? quote.items : []).map(item => ({
    widthCm: Number(item.widthCm) || 0,
    heightCm: Number(item.heightCm) || 0,
    quantity: Number(item.quantity) || 1,
    unitPrice: Number(item.unitPrice) || 0,
  }));
  const totals = calcQuoteTotals(items, Number(quote.discountPercent) || 0, Boolean(quote.vatIncluded), resolveQuoteVatRate(quote.vatRate, fallbackVatRate));
  return { grossSales: totals.grandTotal, netSales: totals.grandTotal - totals.vatAmount, vatAmount: totals.vatAmount };
}
