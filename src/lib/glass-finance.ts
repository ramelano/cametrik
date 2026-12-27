// A new payment may explicitly opt into the cash ledger. Keep the source in the
// existing synced glass payment record rather than writing two independent rows.
import type { FinanceEntry, RecordedGlassJobCost } from "../finance/model";
import { calcGlassOrderCost, hasRecordedGlassCost, type GlassOrder, type GlassOrderPayment, type GlassSupplierPrice } from "./glass-order";
const PREFIX = "marhlab:cash-account:v1:";
export function glassPaymentAccountNote(accountId: string) {
  return accountId ? PREFIX + accountId : "";
}
export function glassPaymentAccountId(payment: GlassOrderPayment) {
  return payment.note.startsWith(PREFIX) ? payment.note.slice(PREFIX.length) : "";
}
export function linkedGlassFinanceEntries(orders: GlassOrder[], payments: GlassOrderPayment[], entries: FinanceEntry[]): FinanceEntry[] {
  const seen = new Set(entries.map(e => e.id));
  const projected: FinanceEntry[] = [];
  for (const p of payments) {
    const accountId = glassPaymentAccountId(p);
    if (!accountId || p.isDeleted || !(p.amount > 0) || seen.has(p.id)) continue;
    seen.add(p.id);
    const order = orders.find(o => o.id === p.orderId);
    projected.push({ id: p.id, kind: "expense", amount: p.amount, date: p.paidAt,
      accountId, paymentMethod: p.method, quoteId: order?.quoteId || undefined, quoteCode: order?.quoteCode || undefined, category: "Camcı ödemesi", customerName: "Camcı",
      description: (order?.orderCode || "Cam siparişi") + " · Camcı ödemesi", updatedAt: p.updatedAt });
  }
  return projected;
}

/** Cost basis for job reports; exclude only settlement records whose issued
 * supplier order is itself recognized. Draft/deleted orders do not accrue a cost. */
export function recordedGlassJobCosts(orders: GlassOrder[], prices: GlassSupplierPrice[], payments: GlassOrderPayment[]): RecordedGlassJobCost[] {
  return orders.filter(order => !order.isDeleted && order.orderStatus !== "draft").map(order => ({
    quoteId: order.quoteId || undefined,
    quoteCode: order.quoteCode || undefined,
    cost: hasRecordedGlassCost(order, prices) ? calcGlassOrderCost(order, prices).subtotal : 0,
    ...(hasRecordedGlassCost(order, prices) ? {} : { unknownCost: true }),
    paymentEntryIds: payments.filter(p => p.orderId === order.id && !p.isDeleted && p.amount > 0).map(p => p.id),
  }));
}
