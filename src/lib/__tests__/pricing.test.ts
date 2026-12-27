import { describe, expect, it } from "vitest";
import { calcQuoteTotals, quoteSaleAmounts, resolveQuoteVatRate } from "../pricing";

describe("calcQuoteTotals", () => {
  it("computes area, discount and VAT", () => {
    const items = [{ widthCm: 560, heightCm: 240, quantity: 1, unitPrice: 13300 }];
    const t = calcQuoteTotals(items, 10, true, 20);
    expect(t.totalArea).toBeCloseTo(13.44);
    expect(t.subtotal).toBe(178752);
    expect(t.discountAmount).toBe(17875);
    expect(t.vatAmount).toBe(Math.round((178752 - 17875) * 0.2));
    expect(t.grandTotal).toBe(178752 - 17875 + t.vatAmount);
  });
  it("multiplies quantity and handles empty quotes", () => {
    expect(calcQuoteTotals([{ widthCm: 100, heightCm: 100, quantity: 3, unitPrice: 1000 }]).grandTotal).toBe(3000);
    expect(calcQuoteTotals([]).grandTotal).toBe(0);
  });
  it("defaults VAT rate to 20 when missing", () => {
    expect(calcQuoteTotals([{ widthCm: 100, heightCm: 100, unitPrice: 1000 }], 0, true).vatAmount).toBe(200);
  });
  it("preserves explicit zero VAT and saved historical rates, before/after discount", () => {
    const items = [{ widthCm: 100, heightCm: 100, unitPrice: 1000 }];
    expect(calcQuoteTotals(items, 0, true, 0).vatAmount).toBe(0);
    expect(quoteSaleAmounts({ items, discountPercent: 10, vatIncluded: true, vatRate: 8 }, 20)).toEqual({ grossSales: 972, netSales: 900, vatAmount: 72 });
    expect(quoteSaleAmounts({ items, vatIncluded: true, vatRate: 0 }, 20)).toEqual({ grossSales: 1000, netSales: 1000, vatAmount: 0 });
    expect(quoteSaleAmounts({ items, vatIncluded: true }, 10)).toEqual({ grossSales: 1100, netSales: 1000, vatAmount: 100 });
  });
});

describe("second audit: VAT rate validation",()=>{
  it("rejects impossible rates, accepts explicit 0 and uses one historical fallback",()=>{
    const items=[{widthCm:100,heightCm:100,quantity:1,unitPrice:1000}];
    for(const bad of [-10,101,Infinity,NaN]) {
      expect(quoteSaleAmounts({items,vatIncluded:true,vatRate:bad},10).grossSales).toBe(1100);
      expect(calcQuoteTotals(items,0,true,resolveQuoteVatRate(bad,10)).grandTotal).toBe(1100);
    }
    expect(quoteSaleAmounts({items,vatIncluded:true,vatRate:0},20).grossSales).toBe(1000);
  });
});
