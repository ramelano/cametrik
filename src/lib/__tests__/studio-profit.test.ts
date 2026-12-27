import { describe, expect, it } from "vitest";
import { calcQuoteTotals } from "../pricing";
import { costSignature, planStudioTargetPrices, quoteNetSales, readCostEstimate, studioProfit } from "../studio-profit";

import { DEFAULT_WORKSHOP_SETTINGS } from "../workshop-settings";
import { packWorkflowMeta, unpackWorkflowMeta, withQuoteRevision } from "../quote-workflow";

const series = [{ id: "giosafe-giyotin", baseCostPerM2: 8400, weightPerM2: 5.6, mechType: "giyotin" }, { id: "alya-katlanir", baseCostPerM2: 2730, weightPerM2: 3.4, mechType: "katlanir" }];
const costs = { glassPricePerM2: 850, travelCost: 0, teamSize: 2, workDays: 1, dailyAllowance: 1500, aluminumKgPrice: 450, workshop: DEFAULT_WORKSHOP_SETTINGS };
const sample = { seriesId: "giosafe-giyotin", widthCm: 350, heightCm: 280, quantity: 1, unitPrice: 11768, glassType: "4+12+4", glassColor: "Şeffaf+Füme", motorized: true };

describe("studio profit and target pricing", () => {
  it("matches the 9.80 m² example and never counts VAT as profit", () => {
    const totals = calcQuoteTotals([sample], 0, true, 20);
    expect(totals).toMatchObject({ subtotal: 115326, vatAmount: 23065, grandTotal: 138391 });
    const profit = studioProfit([sample], series, costs, totals);
    expect(profit.totalCost).toBe(126071);
    expect(profit.profit).toBe(-10745);
    expect(profit.netSales).toBe(115326);
    expect(profit.marginPct).toBeCloseTo(-9.3171);
    expect(studioProfit([sample], series, costs, calcQuoteTotals([sample], 0, false)).profit).toBe(profit.profit);
  });

  it("discount decreases profit, VAT toggle does not", () => {
    const withVat = calcQuoteTotals([sample], 10, true, 20);
    const withoutVat = calcQuoteTotals([sample], 10, false, 20);
    expect(quoteNetSales(withVat)).toBe(quoteNetSales(withoutVat));
    const p = studioProfit([sample], series, costs, withVat);
    expect(p.profit).toBe(-22278);
    expect(p.marginPct).toBeCloseTo(-21.463, 1);
    expect(p.netSales + p.vat).toBe(p.customerTotal);
  });

  it("applies a target to the real single-item quote after discount", () => {
    const plan = planStudioTargetPrices([sample], 126071, 30000, 10)!;
    expect(plan).not.toBeNull();
    const newTotals = calcQuoteTotals(plan.items, 10, true, 20);
    expect(quoteNetSales(newTotals)).toBe(156071);
    expect(studioProfit(plan.items, series, costs, newTotals).profit).toBe(30000);
    expect(newTotals.grandTotal).toBe(187285);
    expect(sample.unitPrice).toBe(11768);
  });

  it("applies target across multiple line items without changing IDs, dimensions or original rows", () => {
    const items = [
      { ...sample, id: "a" },
      { seriesId: "alya-katlanir", id: "b", widthCm: 200, heightCm: 150, quantity: 2, unitPrice: 5000 },
    ];
    const p = studioProfit(items, series, costs, calcQuoteTotals(items));
    expect(p.material).toBeGreaterThan(123071);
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

  it("gives the same quote-wide target and saved quote profit, with unconfirmed and verified materials distinct", () => {
    const draft = studioProfit([sample], series, costs, calcQuoteTotals([sample]));
    const plan = planStudioTargetPrices([sample], draft.totalCost, 25000, 0)!;
    const totals = calcQuoteTotals(plan.items, 0, true, 20);
    const saved = studioProfit(plan.items, series, costs, totals);
    expect(saved.profit).toBe(25000);
    expect(saved.totalCost).toBe(126071);
    expect(totals.grandTotal).toBe(181285);
    const confirmedCosts = {...costs, materialOverride: 82320};
    const confirmed = studioProfit([sample], series, confirmedCosts, calcQuoteTotals([sample]));
    expect(confirmed.totalCost).toBe(85320);
    expect(confirmed.scrap).toBe(0);
    const confirmedPlan = planStudioTargetPrices([sample], confirmed.totalCost, 25000, 0)!;
    expect(calcQuoteTotals(confirmedPlan.items, 0, true, 20).grandTotal).toBe(132384);
    expect(studioProfit(confirmedPlan.items, series, confirmedCosts, calcQuoteTotals(confirmedPlan.items)).profit).toBe(25000);
  });

  it("does not double count installation tariff and entered crew cost", () => {
    const opts = {...costs, travelCost: 500, workshop: {...costs.workshop, installLaborPerM2: 500}};
    const p = studioProfit([sample], series, opts, calcQuoteTotals([sample]));
    expect(p.enteredTeam).toBe(3000);
    expect(p.tariffLabor).toBe(4900);
    expect(p.field).toBe(5400);
  });

  it("round trips internal estimate and retains it despite tariff changes until geometry or field parameters change", () => {
    const original = studioProfit([sample], series, costs, calcQuoteTotals([sample]));
    const q = { id: "quote", items: [sample], costEstimate: original.estimate, vatRate: 20 };
    const packed = packWorkflowMeta(q.items, q);
    const restored = unpackWorkflowMeta({items: packed});
    expect(restored.items).toEqual([sample]);
    const newTariff = {...costs, aluminumKgPrice: 900, dailyAllowance: 3000};
    const reloaded = studioProfit([{...sample, unitPrice: 14000}], series, newTariff, calcQuoteTotals([{...sample,unitPrice:14000}]), (restored as any).costEstimate);
    expect(reloaded.fromSavedEstimate).toBe(true);
    expect(reloaded.totalCost).toBe(original.totalCost);
    const resized = studioProfit([{...sample,widthCm:400}], series, newTariff, calcQuoteTotals([sample]), (restored as any).costEstimate);
    expect(resized.fromSavedEstimate).toBe(false);
    expect(resized.totalCost).toBeGreaterThan(original.totalCost);
    expect(readCostEstimate({...original.estimate,totalCost:1}, costSignature([sample], costs))).toBeNull();
    expect(studioProfit([sample], series, {...costs,workDays:2}, calcQuoteTotals([sample]), (restored as any).costEstimate).fromSavedEstimate).toBe(false);
    const revised = withQuoteRevision(q, {...q, costEstimate: resized.estimate});
    expect(revised.revisions[0].snapshot.costEstimate).toEqual(original.estimate);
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

describe("second audit: invalid tariff, labor and stale target protections", () => {
  it("never permits an invalid negative/zero tariff to masquerade as zero material cost", () => {
    for (const bad of [-20000,0,NaN,Infinity]) {
      const p=studioProfit([sample],series,{...costs,glassPricePerM2:bad},calcQuoteTotals([sample]));
      expect(p.costValid).toBe(false);
      expect(p.profit).toBeNaN();
      expect(planStudioTargetPrices([sample],p.totalCost,25000,0)).toBeNull();
    }
    const p=studioProfit([sample],series,{...costs,aluminumKgPrice:-100,materialOverride:82320},calcQuoteTotals([sample]));
    expect(p.costValid).toBe(true);
    expect(p.totalCost).toBe(85320);
  });
  it("uses configured demonte labor and does not silently apply install tariff", () => {
    const opts={...costs,workshop:{...costs.workshop,installLaborPerM2:500,knockdownLaborPerM2:250},laborKind:"knockdown" as const,teamSize:0,workDays:0,materialOverride:82320};
    const p=studioProfit([sample],series,opts,calcQuoteTotals([sample]));
    expect(p.costValid).toBe(true);
    expect(p.tariffLabor).toBe(2450);
    expect(p.team).toBe(2450);
    expect(p.totalCost).toBe(84770);
    const delivery=studioProfit([sample],series,{...opts,teamSize:1,workDays:1},calcQuoteTotals([sample]));
    expect(delivery.team).toBe(3950);
    expect(readCostEstimate(delivery.estimate)?.laborKind).toBe("knockdown");
    const install=studioProfit([sample],series,{...opts,laborKind:"install",teamSize:2,workDays:1},calcQuoteTotals([sample]),p.estimate);
    expect(install.fromSavedEstimate).toBe(false);
    expect(install.team).toBe(4900);
  });
});
