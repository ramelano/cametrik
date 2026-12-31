import { describe, expect, it } from "vitest";
import { clampQuoteDiscount, calcQuoteTotals, calcQuoteLineTotal, calcQuoteLaborTotal, quoteSaleAmounts, resolveQuoteVatRate } from "../pricing";
import {packWorkflowMeta,unpackWorkflowMeta,withQuoteRevision} from "../quote-workflow";
import {quoteSaleTotal,quoteNetSales} from "../workshop-stats";
import {planStudioTargetPrices} from "../studio-profit";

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
  it("limits quote discounts to 0–60 in both rounding policies and receivables", () => {
    const items = [{ widthCm: 100, heightCm: 100, quantity: 1, unitPrice: 1000 }];
    for (const policy of ["legacy", "decimal-v1"] as const) {
      for (const invalid of [-10, "-10", NaN, Infinity, -Infinity, "invalid"]) {
        expect(clampQuoteDiscount(invalid)).toBe(0);
        expect(calcQuoteTotals(items, invalid, true, 20, policy)).toMatchObject({ discountAmount: 0, grandTotal: 1200 });
      }
      for (const over of [75, "61", 100]) {
        expect(calcQuoteTotals(items, over, true, 20, policy)).toMatchObject({ discountAmount: 600, grandTotal: 480 });
      }
      expect(calcQuoteTotals(items, 12.5, false, 20, policy)).toMatchObject({ discountAmount: 125, grandTotal: 875 });
      expect(quoteSaleAmounts({ items, discountPercent: -10, pricingPolicy: policy }).netSales).toBe(1000);
    }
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


describe("opt-in decimal pricing policy, historical legacy unchanged",()=>{
  it("reproduces the historical half-lira case and corrects only explicit new policy",()=>{
    const item={widthCm:100,heightCm:102.5,quantity:1,unitPrice:10500};
    expect(calcQuoteLineTotal(item)).toBe(10762);
    expect(calcQuoteLineTotal(item,"decimal-v1")).toBe(10763);
    expect(calcQuoteTotals([item],0,true,20,"decimal-v1")).toEqual({totalArea:1.025,subtotal:10763,discountAmount:0,vatAmount:2153,grandTotal:12916});
    expect(quoteSaleAmounts({items:[item],vatIncluded:true,vatRate:20}).grossSales).toBe(12914);
    expect(quoteSaleAmounts({items:[item],vatIncluded:true,vatRate:20,pricingPolicy:"decimal-v1"}).grossSales).toBe(12916);
    expect(quoteSaleAmounts({items:[item],vatIncluded:true,vatRate:20,pricingPolicy:"unknown"}).grossSales).toBe(12914);
  });
  it("matches an independent integer oracle for dimensions in mm and rates in kuruş",()=>{
    const denominator=100000000n;
    for(let w=1000;w<=6000;w+=125)for(let h=1000;h<=6000;h+=125)for(const q of [1,2,5])for(const cents of [500000,1050000,1330000,123456]){
      const item={widthCm:w/10,heightCm:h/10,quantity:q,unitPrice:cents/100};
      const numerator=BigInt(w)*BigInt(h)*BigInt(q)*BigInt(cents);
      const line=Number((numerator+denominator/2n)/denominator);
      expect(calcQuoteLineTotal(item,"decimal-v1")).toBe(line);
    }
  });
  it("rounds decimal discount and VAT on the same exact policy",()=>{
    const item={widthCm:100,heightCm:100,quantity:1,unitPrice:1030};
    // 15.5% ->159.65 ->160; taxable=870 and 7.35% ->63.945 ->64
    expect(calcQuoteTotals([item],15.5,true,7.35,"decimal-v1")).toMatchObject({subtotal:1030,discountAmount:160,vatAmount:64,grandTotal:934});
  });
});

it("retains decimal policy through quote metadata, revision and report; target solver agrees",()=>{
 const item={id:"qa",widthCm:100,heightCm:102.5,quantity:1,unitPrice:10500};
 const q={id:"qa",items:[item],vatIncluded:true,vatRate:20,pricingPolicy:"decimal-v1"};
 const restored=unpackWorkflowMeta({...q,pricingPolicy:undefined,items:JSON.parse(JSON.stringify(packWorkflowMeta(q.items,q)))});
 expect((restored as typeof q).pricingPolicy).toBe("decimal-v1");
 expect(quoteSaleTotal(restored)).toBe(12916);expect(quoteNetSales(restored)).toBe(10763);
 expect(quoteSaleTotal({...q,pricingPolicy:undefined})).toBe(12914);
 const revision=withQuoteRevision(q,{...q,items:[{...item,unitPrice:11000}]});
 expect(revision.revisions[0].snapshot.pricingPolicy).toBe("decimal-v1");
 const target=planStudioTargetPrices([item],8000,2763,0,"decimal-v1")!;
 expect(target.totals.grandTotal).toBeGreaterThanOrEqual(10763);
 expect(calcQuoteTotals(target.items,0,false,20,"decimal-v1").grandTotal).toBe(target.totals.grandTotal);
});

it("uses exact aggregate labor rounding for new quotes with decimal millimeter geometry",()=>{
 const item={widthCm:280,heightCm:230.1,quantity:5,unitPrice:1000};
 expect(calcQuoteLaborTotal([item],100,10)).toBe(3732);
 expect(calcQuoteLaborTotal([{...item,quantity:2},{...item,quantity:3}],100,10)).toBe(3732);
});
