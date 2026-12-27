import { describe, expect, it } from "vitest";
import { calcQuoteTotals } from "../pricing";
import { planStudioTargetPrices, quoteNetSales, studioProfit } from "../studio-profit";

const series = [{ id: "giosafe-giyotin", baseCostPerM2: 8400 }, { id: "alya-katlanir", baseCostPerM2: 2730 }];
const costs = { glassPricePerM2: 850, travelCost: 0, teamSize: 2, workDays: 1, dailyAllowance: 1500 };
const sample = { seriesId: "giosafe-giyotin", widthCm: 350, heightCm: 280, quantity: 1, unitPrice: 11768 };

describe("studio profit and target pricing", () => {
  it("matches the 9.80 m² example and never counts VAT as profit", () => {
    const totals = calcQuoteTotals([sample], 0, true, 20);
    expect(totals).toMatchObject({ subtotal: 115326, vatAmount: 23065, grandTotal: 138391 });
    const profit = studioProfit([sample], series, costs, totals);
    expect(profit.totalCost).toBe(85320);
    expect(profit.profit).toBe(30006);
    expect(profit.netSales).toBe(115326);
    expect(profit.marginPct).toBeCloseTo(26.0184);
    expect(studioProfit([sample], series, costs, calcQuoteTotals([sample], 0, false)).profit).toBe(profit.profit);
  });

  it("discount decreases profit, VAT toggle does not", () => {
    const withVat = calcQuoteTotals([sample], 10, true, 20);
    const withoutVat = calcQuoteTotals([sample], 10, false, 20);
    expect(quoteNetSales(withVat)).toBe(quoteNetSales(withoutVat));
    const p = studioProfit([sample], series, costs, withVat);
    expect(p.profit).toBe(18473);
    expect(p.marginPct).toBeCloseTo(17.798, 1);
    expect(p.netSales + p.vat).toBe(p.customerTotal);
  });

  it("applies a target to the real single-item quote after discount", () => {
    const plan = planStudioTargetPrices([sample], 85320, 30000, 10)!;
    expect(plan).not.toBeNull();
    const newTotals = calcQuoteTotals(plan.items, 10, true, 20);
    expect(quoteNetSales(newTotals)).toBe(115320);
    expect(studioProfit(plan.items, series, costs, newTotals).profit).toBe(30000);
    expect(newTotals.grandTotal).toBe(138384);
    expect(sample.unitPrice).toBe(11768);
  });

  it("applies target across multiple line items without changing IDs, dimensions or original rows", () => {
    const items = [
      { ...sample, id: "a" },
      { seriesId: "alya-katlanir", id: "b", widthCm: 200, heightCm: 150, quantity: 2, unitPrice: 5000 },
    ];
    const p = studioProfit(items, series, costs, calcQuoteTotals(items));
    expect(p.material).toBeCloseTo(98700);
    expect(p.field).toBe(3000);
    const plan = planStudioTargetPrices(items, p.totalCost, 45000, 15)!;
    const after = studioProfit(plan.items, series, costs, calcQuoteTotals(plan.items, 15, true, 20));
    expect(after.profit).toBeGreaterThanOrEqual(45000);
    expect(after.profit).toBeLessThan(45003);
    expect(plan.items.map(row => row.id)).toEqual(["a", "b"]);
    expect(plan.items[1].quantity).toBe(2);
    expect(Number(plan.items[0].unitPrice) / Number(plan.items[1].unitPrice)).toBeCloseTo(11768 / 5000, 4);
    expect(items[0].unitPrice).toBe(11768);
  });

  it("keeps free lines free, supports an all-zero quote and rejects invalid inputs", () => {
    const free = { ...sample, unitPrice: 0 };
    const plan = planStudioTargetPrices([sample, free], 10000, 2000, 0)!;
    expect(plan.items[1].unitPrice).toBe(0);
    expect(quoteNetSales(plan.totals)).toBe(12000);
    expect(planStudioTargetPrices([free], 10000, 1000, 60)?.totals.grandTotal).toBe(11000);
    expect(planStudioTargetPrices([sample], 10000, -1, 0)).toBeNull();
    expect(planStudioTargetPrices([sample], 10000, 1000, 100)).toBeNull();
    expect(planStudioTargetPrices([{...sample,widthCm:0}],10000,1000,0)).toBeNull();
    expect(planStudioTargetPrices([{...sample,quantity:0}],10000,1000,0)).toBeNull();
    expect(planStudioTargetPrices([sample], Infinity,1000,0)).toBeNull();
  });
});
