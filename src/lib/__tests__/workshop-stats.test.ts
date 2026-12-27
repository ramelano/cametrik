import { describe, expect, it } from "vitest";
import { computeWorkshopStats, inPeriod, systemTypeOf, quoteSaleTotal, quoteNetSales } from "../workshop-stats";
import type { GlassOrder, GlassOrderPayment, GlassSupplierPrice } from "../glass-order";

const now = new Date(2026, 11, 25, 12);

const quotes = [
  {
    id: "q1",
    orderCode: "PRJ-101",
    customerName: "Demo Müşteri",
    status: "approved",
    date: "10.12.2026",
    projectTitle: "Katlanır Cam Balkon",
    items: [{ seriesName: "Alya Katlanır", widthCm: 200, heightCm: 200, quantity: 1, unitPrice: 5000 }],
  },
  {
    id: "q2",
    orderCode: "PRJ-102",
    customerName: "Örnek Yapı",
    status: "pending",
    date: "20.12.2026",
    projectTitle: "Motorlu Giyotin",
    items: [{ seriesName: "Giyotin", widthCm: 100, heightCm: 100, quantity: 1, unitPrice: 4000 }],
  },
  {
    id: "q3",
    orderCode: "PRJ-090",
    customerName: "Demo Müşteri",
    status: "approved",
    date: "02.10.2026",
    projectTitle: "Sürme Cam",
    items: [{ seriesName: "Sürme", widthCm: 100, heightCm: 100, quantity: 1, unitPrice: 3000 }],
  },
];

const entries = [
  { id: "f1", kind: "income", amount: 8000, date: "2026-12-12", customerName: "Demo Müşteri" },
  { id: "f2", kind: "expense", amount: 1500, date: "2026-12-13" },
  { id: "f3", kind: "income", amount: 2000, date: "2026-10-05", customerName: "Demo Müşteri" },
];

const prices: GlassSupplierPrice[] = [{ id: "p1", specKey: "seffaf", label: "Şeffaf 8mm", glassColor: "Şeffaf", glassFeature: "8mm Temperli", pricePerM2: 1000 }];
const orders: GlassOrder[] = [{
  id: "g1",
  orderCode: "CAM-11",
  jobName: "Demo iş",
  customerId: "",
  customerName: "Demo Müşteri",
  customerPhone: "",
  customerAddress: "",
  projectTitle: "Katlanır",
  quoteId: "q1",
  quoteCode: "PRJ-101",
  deliveryDate: "2026-12-28",
  orderStatus: "ordered",
  unitPriceOverride: 1000,
  vatEnabled: false,
  vatRate: 20,
  salePrice: 20000,
  lines: [{ id: "l1", widthMm: 2000, heightMm: 2000, quantity: 1, glassColor: "Şeffaf", glassFeature: "8mm Temperli", holeNote: "", note: "" }],
  notes: "",
  createdAt: "2026-12-11T10:00:00.000Z",
  issuedAt: "2026-12-11T10:00:00.000Z",
  updatedAt: "2026-12-11T10:00:00.000Z",
}];
const payments: GlassOrderPayment[] = [{ id: "pay1", orderId: "g1", amount: 1000, paidAt: "2026-12-15", method: "Nakit", note: "" }];

describe("workshop stats", () => {
  it("filters the current month", () => {
    expect(inPeriod("10.12.2026", "month", now)).toBe(true);
    expect(inPeriod("02.10.2026", "month", now)).toBe(false);
    expect(inPeriod("02.10.2026", "quarter", now)).toBe(true);
  });

  it("computes sales, collections, glass cost and recorded-cost difference for this month", () => {
    const stats = computeWorkshopStats({ quotes, entries, glassOrders: orders, glassPrices: prices, glassPayments: payments, period: "month", now });
    expect(stats.revenue).toBe(20000);
    expect(stats.collected).toBe(8000);
    expect(stats.glassCost).toBe(4000);
    expect(stats.expenses).toBe(1500);
    expect(stats.recordedMargin).toBe(14500);
    expect(stats.given).toBe(2);
    expect(stats.approvedCount).toBe(1);
    expect(stats.pendingCount).toBe(1);
    expect(stats.conversionPct).toBe(50);
    expect(stats.avgJob).toBe(20000);
    expect(stats.glassM2).toBe(4);
    expect(stats.glassPaid).toBe(1000);
    expect(stats.glassDebt).toBe(3000);
    expect(stats.topCustomers[0]).toMatchObject({ name: "Demo Müşteri", revenue: 20000 });
    expect(stats.systems.some((row) => row.name === "Katlanır")).toBe(true);
  });

  it("uses historical VAT, splits gross receivable and net sales, and avoids selling VAT as revenue", () => {
    const quote = {...quotes[0], discountPercent: 10, vatIncluded: true, vatRate: 8};
    expect(quoteSaleTotal(quote, 20)).toBe(19440);
    expect(quoteNetSales(quote, 20)).toBe(18000);
    const result = computeWorkshopStats({quotes: [quote], entries: [{id:"paid",kind:"income",amount:19440,date:"2026-12-12"}], glassOrders: [], glassPrices: [], glassPayments: [], period:"month", now, vatRate:20});
    expect(result).toMatchObject({revenue:18000,grossRevenue:19440,collected:19440,recordedMargin:18000});
    expect(result.monthly.at(-1)).toMatchObject({revenue:18000,collected:19440});
    expect(result.topCustomers[0].revenue).toBe(18000);
    expect(quoteSaleTotal({...quote,vatRate:0},20)).toBe(18000);
  });

  it("uses VAT-exclusive accrued glass and known-VAT expense amounts, not settlement twice", () => {
    const issuedOrder = {...orders[0], vatEnabled: true};
    const payment = {...payments[0], amount: 2000, note:"marhlab:cash-account:v1:cash"};
    const data = computeWorkshopStats({quotes:[{...quotes[0],vatIncluded:true,vatRate:20}], entries:[
      {id:payment.id,kind:"expense",amount:2000,date:"2026-12-15"},
      {id:"known",kind:"expense",amount:1200,vatRate:20,date:"2026-12-15"},
      {id:"unknown",kind:"expense",amount:500,date:"2026-12-15"},
      {id:"refund",kind:"refund",amount:100,date:"2026-12-15"},
    ], glassOrders:[issuedOrder], glassPrices:prices, glassPayments:[payment], period:"month", now});
    expect(data).toMatchObject({revenue:20000,grossRevenue:24000,glassCost:4000,glassPayable:4800,glassPaid:2000,glassDebt:2800,expenses:1500,recordedMargin:14500});
    const next = computeWorkshopStats({quotes:[],entries:[{id:payment.id,kind:"expense",amount:2000,date:"2027-01-05"}],glassOrders:[issuedOrder],glassPrices:prices,glassPayments:[payment],period:"month",now:new Date(2027,0,10)});
    expect(next).toMatchObject({glassCost:0,expenses:0,recordedMargin:0});
  });

  it("uses issue date for accrual and payment date for supplier cash, not draft date", () => {
    const issuedOrder={...orders[0],createdAt:"2026-11-28T12:00:00Z",issuedAt:"2026-12-02T12:00:00Z",updatedAt:"2026-12-03T12:00:00Z"};
    const pay={...payments[0],paidAt:"2026-12-03"};
    const input={quotes,entries,glassOrders:[issuedOrder],glassPrices:prices,glassPayments:[pay],period:"month" as const};
    const nov=computeWorkshopStats({...input,now:new Date(2026,10,30)});
    const dec=computeWorkshopStats({...input,now});
    expect(nov).toMatchObject({glassCost:0,glassPaid:0});
    expect(dec).toMatchObject({glassCost:4000,glassPaid:1000,recordedMargin:14500});
    const jan=computeWorkshopStats({...input,glassPayments:[{...pay,paidAt:"2027-01-03"}],now:new Date(2027,0,10)});
    expect(jan).toMatchObject({glassCost:0,glassPaid:1000,glassDebt:3000});
  });
  it("recognizes the issue date in Türkiye, including midnight month changes", () => {
    const input={quotes:[],entries:[],glassOrders:[{...orders[0],issuedAt:"2026-11-30T21:05:00Z"}],glassPrices:prices,glassPayments:[],period:"month" as const};
    expect(computeWorkshopStats({...input,now:new Date("2026-12-01T08:00:00+03:00")})).toMatchObject({glassCost:4000});
    expect(computeWorkshopStats({...input,now:new Date("2026-11-30T20:59:00Z")})).toMatchObject({glassCost:0});
  });
  it("does not fabricate historical supplier issue dates; all-time still includes legacy cost", () => {
    const legacy={...orders[0],issuedAt:null};
    const input={quotes,entries,glassOrders:[legacy],glassPrices:prices,glassPayments:payments,period:"month" as const,now};
    expect(computeWorkshopStats(input)).toMatchObject({glassCost:0,unknownIssueDateCount:1,glassPaid:1000,glassDebt:3000});
    expect(computeWorkshopStats({...input,period:"all"})).toMatchObject({glassCost:4000,unknownIssueDateCount:0});
  });
  it("shows remaining overdue installments after partial payment and refund, not original face value", () => {
    const installment = {id:"inst-1",customerName:"Test",quoteCode:"PRJ-1",direction:"in" as const,amount:1000,dueDate:"2026-12-20",status:"open" as const};
    const stats = computeWorkshopStats({quotes:[],entries:[
      {id:"partial",kind:"income",amount:400,date:"2026-12-15",installmentId:"inst-1"},
      {id:"refund",kind:"refund",amount:100,date:"2026-12-17",installmentId:"inst-1"},
    ],glassOrders:[],glassPrices:[],glassPayments:[],installments:[installment],period:"month",now});
    expect(stats.overdue[0]).toMatchObject({id:"inst-1",amount:700});
    expect(stats.hasRecordedCosts).toBe(false);
  });

  it("counts unverified issued glass costs as incomplete, even if today's price list could estimate", () => {
    const unknown = {...orders[0],unitPriceOverride:null};
    const stats = computeWorkshopStats({quotes,entries:[],glassOrders:[unknown],glassPrices:prices,glassPayments:[],period:"month",now});
    expect(stats).toMatchObject({missingGlassCostCount:1,glassCost:0,hasRecordedCosts:false});
  });

  it("classifies system types from project titles", () => {
    expect(systemTypeOf({ projectTitle: "Motorlu Giyotin" })).toBe("Giyotin");
    expect(systemTypeOf({ projectTitle: "Sürme Cam Balkon" })).toBe("Sürme");
  });
});
