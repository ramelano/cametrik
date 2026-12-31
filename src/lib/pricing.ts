export type PricedItem = { widthCm?: number | string; heightCm?: number | string; quantity?: number | string; unitPrice?: number | string };

/** An explicit 0% is a real rate, not a missing setting. Older quotes
 * without a stored rate still use the current firm fallback. */
export function isValidQuoteVatRate(raw: unknown): boolean {
  return raw != null && String(raw).trim() !== "" && Number.isFinite(Number(raw)) && Number(raw) >= 0 && Number(raw) <= 100;
}

export function resolveQuoteVatRate(value: unknown, fallback: unknown = 20): number {
  return isValidQuoteVatRate(value) ? Number(value) : isValidQuoteVatRate(fallback) ? Number(fallback) : 20;
}

/** A rounding version is optional. Historical records without it keep their
 * existing binary-float line amount, and therefore existing receivables. */
export type QuoteRoundingPolicy = "legacy" | "decimal-v1";
export function resolveQuoteRoundingPolicy(value: unknown):QuoteRoundingPolicy {
  return value === "decimal-v1" ? "decimal-v1" : "legacy";
}

// Convert finite numeric input to its canonical decimal representation, not
// its underlying IEEE-754 approximation. Support ordinary decimals as well as
// exponential notation. Exact decimal arithmetic prevents half-lira ties
// (e.g. 10762.50) from becoming 10762.499999999998.
function decimalFraction(value:number):[bigint,bigint]|null {
  if(!Number.isFinite(value))return null;
  const match=String(value).match(/^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i);
  if(!match)return null;
  const [,sign,whole,fraction="",exponent="0"]=match;
  let numerator=BigInt(whole+fraction)*(sign?-1n:1n),power=Number(exponent)-fraction.length;
  if(power>=0)return [numerator*10n**BigInt(power),1n];
  return [numerator,10n**BigInt(-power)];
}
function exactProductRound(values:number[],units:bigint):number|null {
  let a=1n,b=units;
  for(const value of values){const f=decimalFraction(value);if(!f)return null;a*=f[0];b*=f[1];}
  // Match Math.round's tie direction (+Infinity); amounts are normally nonnegative.
  const abs=a<0n?-a:a,quotient=abs/b,remainder=abs%b;
  return Number(a<0n?-(quotient+(remainder*2n>b?1n:0n)):quotient+(remainder*2n>=b?1n:0n));
}

export function calcQuoteLineTotal(item:PricedItem,policy:QuoteRoundingPolicy="legacy") {
  const w=Number(item.widthCm),h=Number(item.heightCm),q=Number(item.quantity||1),price=Number(item.unitPrice||0);
  const legacy=Math.round((w*h*q/10000)*price);
  return policy==="decimal-v1" ? exactProductRound([w,h,q,price],10000n) ?? legacy : legacy;
}
/** Exact summed labour tariff from original centimetre geometry. No per-row
 * rounding: the whole project's area and perimeter contributions round once. */
export function calcQuoteLaborTotal(items:PricedItem[],rateM2:number,rateMtul:number):number|null{
  let numerator=0n,denominator=1n;
  const add=(values:number[],unit:bigint)=>{
    let a=1n,b=unit;
    for(const value of values){const f=decimalFraction(value);if(!f||value<0)return false;a*=f[0];b*=f[1];}
    // All denominators are powers of ten, so the larger is their LCM.
    if(b>denominator){numerator*=b/denominator;denominator=b;}
    numerator+=a*(denominator/b);return true;
  };
  for(const item of items){
    const w=Number(item.widthCm)||0,h=Number(item.heightCm)||0,q=Number(item.quantity)||1;
    if(!add([w,h,q,rateM2],10000n)||!add([w,2,q,rateMtul],100n)||!add([h,2,q,rateMtul],100n))return null;
  }
  return Number((numerator+denominator/2n)/denominator);
}
function calcQuotePercent(total:number,pct:number,policy:QuoteRoundingPolicy){
  const legacy=Math.round(total*pct/100);
  return policy==="decimal-v1" ? exactProductRound([total,pct],100n) ?? legacy : legacy;
}

/** Keep both previews and persisted quote calculations inside the input limits. */
export function clampQuoteDiscount(raw: unknown): number {
  if (typeof raw !== "number" && typeof raw !== "string") return 0;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.min(60, Math.max(0, value)) : 0;
}

/** Quote totals (area in m², amounts in TL, each line rounded). Historic
 * binary-float rounding remains the default; decimal-v1 is opt-in. */
export function calcQuoteTotals(items: PricedItem[], discount: number | string = 0, vat = false, vatRate: number | string = 20, policy:QuoteRoundingPolicy="legacy") {
  const totalArea = items.reduce((a, it) => a + (Number(it.widthCm) * Number(it.heightCm) * Number(it.quantity || 1)) / 10000, 0);
  const subtotal = items.reduce((a, it) => a + calcQuoteLineTotal(it,policy), 0);
  const discountAmount = calcQuotePercent(subtotal, clampQuoteDiscount(discount),policy);
  const taxable = Math.max(0, subtotal - discountAmount);
  const vatAmount = vat ? calcQuotePercent(taxable,resolveQuoteVatRate(vatRate),policy) : 0;
  return { totalArea, subtotal, discountAmount, vatAmount, grandTotal: taxable + vatAmount };
}

/** Report both invoice/receivable value and sales after discount, before VAT.
 * Do not recalculate a saved rate from today's tariff. */
export function quoteSaleAmounts(quote: {
  items?: Array<{ widthCm?: unknown; heightCm?: unknown; quantity?: unknown; unitPrice?: unknown }>;
  discountPercent?: unknown; vatIncluded?: unknown; vatRate?: unknown; pricingPolicy?: unknown;
}, fallbackVatRate: unknown = 20) {
  const items = (Array.isArray(quote.items) ? quote.items : []).map(item => ({
    widthCm: Number(item.widthCm) || 0,
    heightCm: Number(item.heightCm) || 0,
    quantity: Number(item.quantity) || 1,
    unitPrice: Number(item.unitPrice) || 0,
  }));
  const totals = calcQuoteTotals(items, Number(quote.discountPercent) || 0, Boolean(quote.vatIncluded), resolveQuoteVatRate(quote.vatRate, fallbackVatRate),resolveQuoteRoundingPolicy(quote.pricingPolicy));
  return { grossSales: totals.grandTotal, netSales: totals.grandTotal - totals.vatAmount, vatAmount: totals.vatAmount };
}
