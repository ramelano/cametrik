// Cam siparişi yerel depolama + isteğe bağlı Supabase eşitlemesi.
// Migration henüz uygulanmadıysa tablolar yok sayılır; uygulama yerel çalışmaya devam eder.

import { supabase } from "./supabase";
import { queueUpsert, readQueuedRows } from "./cloud-sync";
import { rowFingerprint } from "./sync-plan";
import {
  normalizeGlassOrder,
  normalizeGlassPayment,
  normalizeSupplierPrice,
  starterSupplierPrices,
  isUntouchedStarterSupplierPrice,
  supplierPriceFingerprint,
  scopeStarterSupplierPrice,
  type GlassOrder,
  type GlassOrderPayment,
  type GlassSupplierPrice,
} from "./glass-order";
import { normalizeWorkshopSettings, type WorkshopSettings } from "./workshop-settings";

export type GlassCloudBundle = {
  supported: boolean;
  prices: GlassSupplierPrice[];
  orders: GlassOrder[];
  payments: GlassOrderPayment[];
  workshop: WorkshopSettings | null;
};

const missingTable = (error: { code?: string } | null) => Boolean(error && ["PGRST205", "42P01", "42703"].includes(String(error.code || "")));

export function glassStoragePrefix(username: string) {
  return `marhlab.tenant.${String(username || "").toLowerCase()}.`;
}

function readJson(key: string) {
  try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
}

function writeJson(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* kota */ }
}

export function readLocalGlassBundle(username: string) {
  const prefix = glassStoragePrefix(username);
  const pricesRaw = readJson(prefix + "glass-prices");
  const ordersRaw = readJson(prefix + "glass-orders");
  const paymentsRaw = readJson(prefix + "glass-payments");
  // An explicitly empty list is an intentional state; do not seed it again.
  const prices = Array.isArray(pricesRaw) ? pricesRaw.map(normalizeSupplierPrice) : starterSupplierPrices(undefined, String(username || "").toLowerCase());
  return {
    prices,
    orders: Array.isArray(ordersRaw) ? ordersRaw.map(normalizeGlassOrder) : [],
    payments: Array.isArray(paymentsRaw) ? paymentsRaw.map(normalizeGlassPayment) : [],
  };
}

export function writeLocalGlassBundle(username: string, bundle: { prices: GlassSupplierPrice[]; orders: GlassOrder[]; payments: GlassOrderPayment[] }) {
  const prefix = glassStoragePrefix(username);
  writeJson(prefix + "glass-prices", bundle.prices);
  writeJson(prefix + "glass-orders", bundle.orders);
  writeJson(prefix + "glass-payments", bundle.payments);
}

export function priceToRow(tenantId: string, row: GlassSupplierPrice) {
  return {
    id: row.id,
    tenant_id: tenantId,
    spec_key: row.specKey,
    label: row.label,
    glass_color: row.glassColor,
    glass_feature: row.glassFeature,
    price_per_m2: Number(row.pricePerM2) || 0,
    is_deleted: Boolean(row.isDeleted),
    updated_at: row.updatedAt || new Date().toISOString(),
  };
}

export function priceFromRow(row: any): GlassSupplierPrice {
  return normalizeSupplierPrice({
    id: row.id,
    specKey: row.spec_key,
    label: row.label,
    glassColor: row.glass_color,
    glassFeature: row.glass_feature,
    pricePerM2: row.price_per_m2,
    isDeleted: row.is_deleted,
    updatedAt: row.updated_at,
  });
}

export function orderToRow(tenantId: string, order: GlassOrder) {
  return {
    id: order.id,
    tenant_id: tenantId,
    order_code: order.orderCode,
    job_name: order.jobName,
    customer_id: /^[0-9a-f-]{36}$/i.test(order.customerId) ? order.customerId : null,
    customer_name: order.customerName,
    customer_phone: order.customerPhone,
    customer_address: order.customerAddress,
    project_title: order.projectTitle,
    quote_id: order.quoteId || null,
    quote_code: order.quoteCode || null,
    delivery_date: /^\d{4}-\d{2}-\d{2}$/.test(order.deliveryDate) ? order.deliveryDate : null,
    order_status: order.orderStatus,
    issued_at: order.issuedAt || null,
    reopened_at: order.reopenedAt || null,
    unit_price_override: order.unitPriceOverride,
    vat_enabled: order.vatEnabled,
    vat_rate: order.vatRate,
    sale_price: order.salePrice,
    lines: order.lines,
    notes: order.notes,
    is_deleted: Boolean(order.isDeleted),
    updated_at: order.updatedAt || new Date().toISOString(),
  };
}

export function orderFromRow(row: any): GlassOrder {
  return normalizeGlassOrder({
    id: row.id,
    orderCode: row.order_code,
    jobName: row.job_name,
    customerId: row.customer_id || "",
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerAddress: row.customer_address,
    projectTitle: row.project_title,
    quoteId: row.quote_id || "",
    quoteCode: row.quote_code || "",
    deliveryDate: row.delivery_date || "",
    orderStatus: row.order_status,
    issuedAt: row.issued_at,
    reopenedAt: row.reopened_at,
    unitPriceOverride: row.unit_price_override,
    vatEnabled: row.vat_enabled,
    vatRate: row.vat_rate,
    salePrice: row.sale_price,
    lines: row.lines,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isDeleted: row.is_deleted,
  });
}

export function paymentToRow(tenantId: string, payment: GlassOrderPayment) {
  return {
    id: payment.id,
    tenant_id: tenantId,
    order_id: payment.orderId,
    amount: Number(payment.amount) || 0,
    paid_at: payment.paidAt,
    method: payment.method,
    note: payment.note,
    is_deleted: Boolean(payment.isDeleted),
    updated_at: payment.updatedAt || new Date().toISOString(),
  };
}

export function paymentFromRow(row: any): GlassOrderPayment {
  return normalizeGlassPayment({
    id: row.id,
    orderId: row.order_id,
    amount: row.amount,
    paidAt: row.paid_at,
    method: row.method,
    note: row.note,
    isDeleted: row.is_deleted,
    updatedAt: row.updated_at,
  });
}

function mergeByUpdatedAt<T extends { id: string; updatedAt?: string }>(local: T[], remote: T[]): T[] {
  const map = new Map<string, T>();
  for (const row of local) map.set(row.id, row);
  for (const row of remote) {
    const existing = map.get(row.id);
    if (!existing || (Date.parse(row.updatedAt || "") || 0) >= (Date.parse(existing.updatedAt || "") || 0)) map.set(row.id, row);
  }
  return [...map.values()];
}

type GlassTable = "glass_supplier_prices" | "glass_orders" | "glass_order_payments" | "workshop_settings";
type FingerprintMap = Record<string, string>;
type GlassSyncBaseline = Partial<Record<GlassTable, FingerprintMap>>;
const rowKey = (row: Record<string, unknown>) => String(row.id || row.tenant_id || "");
const baselineKey = (tenantId: string) => "marhlab.glass.sync.v2." + tenantId;
function readGlassBaseline(tenantId: string): GlassSyncBaseline {
  return readJson(baselineKey(tenantId)) || {};
}
function rememberGlassRows(tenantId: string, table: GlassTable, rows: Record<string, unknown>[], replace = false) {
  const baseline = readGlassBaseline(tenantId);
  const next: FingerprintMap = { ...(replace ? {} : baseline[table] || {}) };
  for (const row of rows) next[rowKey(row)] = rowFingerprint(row);
  writeJson(baselineKey(tenantId), { ...baseline, [table]: next });
}
export function changedGlassRows(rows: Record<string, unknown>[], baseline: FingerprintMap = {}) {
  return rows.filter(row => baseline[rowKey(row)] !== rowFingerprint(row));
}

export async function fetchGlassCloud(tenantId: string): Promise<GlassCloudBundle> {
  const empty: GlassCloudBundle = { supported: false, prices: [], orders: [], payments: [], workshop: null };
  if (!supabase || !tenantId) return empty;
  const optional = async (table: string) => {
    const rows: any[] = [];
    // Read all pages instead of silently dropping the history at the API row limit.
    const key = table === "workshop_settings" ? "tenant_id" : "id";
    for (let offset = 0; ; ) {
      const result = await supabase!.from(table).select("*").eq("tenant_id", tenantId).order(key).range(offset, offset + 199);
      if (result.error) { if (missingTable(result.error)) return null; throw result.error; }
      const page = result.data || [];
      rows.push(...page);
      if (!page.length) break;
      offset += page.length;
      if (table === "workshop_settings") break;
    }
    return rows;
  };
  try {
    const [prices, orders, payments, workshop] = await Promise.all([
      optional("glass_supplier_prices"),
      optional("glass_orders"),
      optional("glass_order_payments"),
      optional("workshop_settings"),
    ]);
    if (prices === null && orders === null && payments === null && workshop === null) return empty;
    const workshopRow = Array.isArray(workshop) && workshop[0] ? workshop[0] : null;
    const bundle = {
      supported: prices !== null && orders !== null && payments !== null,
      prices: (prices || []).map(priceFromRow),
      orders: (orders || []).map(orderFromRow),
      payments: (payments || []).map(paymentFromRow),
      workshop: workshopRow ? normalizeWorkshopSettings(workshopRow.payload) : null,
    };
    if (prices !== null) rememberGlassRows(tenantId, "glass_supplier_prices", bundle.prices.map(row => priceToRow(tenantId, row)), true);
    if (orders !== null) rememberGlassRows(tenantId, "glass_orders", bundle.orders.map(row => orderToRow(tenantId, row)), true);
    if (payments !== null) { rememberGlassRows(tenantId, "glass_order_payments", bundle.payments.map(row => paymentToRow(tenantId, row)), true); reconcilePendingPayments(tenantId, bundle.payments); }
    if (workshop !== null) rememberGlassRows(tenantId, "workshop_settings", bundle.workshop ? [{ tenant_id: tenantId, payload: bundle.workshop }] : [], true);
    return bundle;
  } catch {
    return empty;
  }
}

/** Keep all cloud IDs/tombstones so existing aliases can be safely updated by the user.
 * Drop only duplicate local-only inserts that already exist in cloud, and the new
 * untouched starter list when a tenant has already initialized its own prices. */
export function mergeSupplierPrices(local: GlassSupplierPrice[], remote: GlassSupplierPrice[], tenantId?: string): GlassSupplierPrice[] {
  if (tenantId) local = local.map(row => scopeStarterSupplierPrice(row, tenantId));
  if (!remote.length) return mergeByUpdatedAt(local, remote);
  const remoteIds = new Set(remote.map(row => row.id));
  const exactRemote = new Set(remote.filter(row => !row.isDeleted).map(supplierPriceFingerprint));
  const keep = local.filter(row => remoteIds.has(row.id) || row.isDeleted ||
    (!isUntouchedStarterSupplierPrice(row) && !exactRemote.has(supplierPriceFingerprint(row))));
  return mergeByUpdatedAt(keep, remote);
}

export function mergeGlassCloud(local: { prices: GlassSupplierPrice[]; orders: GlassOrder[]; payments: GlassOrderPayment[] }, remote: GlassCloudBundle, tenantId?: string) {
  return {
    prices: mergeSupplierPrices(local.prices, remote.prices, tenantId),
    orders: mergeByUpdatedAt(local.orders, remote.orders),
    payments: mergeByUpdatedAt(local.payments, remote.payments),
  };
}

export async function syncGlassCloud(tenantId: string, bundle: { prices: GlassSupplierPrice[]; orders: GlassOrder[]; payments: GlassOrderPayment[]; workshop: WorkshopSettings }) {
  if (!supabase || !tenantId) return false;
  const baseline = readGlassBaseline(tenantId);
  const valid = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const prices = bundle.prices.map(row => scopeStarterSupplierPrice(row, tenantId)).filter(row => valid(row.id));
  let success = true;
  const send = async (table: GlassTable, rows: Record<string, unknown>[], conflict = "id", insertOnly = false) => {
    const queued = new Map(readQueuedRows(table, tenantId).map(row => [rowKey(row), row]));
    const dirty = changedGlassRows(rows, baseline[table]);
    const changed = dirty.filter(row => {
      const pending = queued.get(rowKey(row));
      if (!pending) return true;
      // Generic snapshots must not replace a pending issue/return/undo action.
      if (table === "glass_orders" && pending.order_status !== row.order_status) return false;
      if (table === "glass_order_payments" && pending.is_deleted !== row.is_deleted) return false;
      return (Date.parse(String(row.updated_at || "")) || 0) > (Date.parse(String(pending.updated_at || "")) || 0);
    });
    if (dirty.length !== changed.length) success = false;
    if (!changed.length) return;
    // Real glass data is not optional best-effort data. The durable shared queue
    // must preserve failed/offline jobs and surface failures to the user.
    const written = await queueUpsert(table, changed, conflict, false, insertOnly ? { ignoreDuplicates: true } : {});
    if (written) rememberGlassRows(tenantId, table, changed);
    else success = false;
  };
  const initial = prices.filter(isUntouchedStarterSupplierPrice);
  const userPrices = prices.filter(row => !isUntouchedStarterSupplierPrice(row));
  if (initial.length && changedGlassRows(initial.map(row => priceToRow(tenantId, row)), baseline.glass_supplier_prices).length) {
    // Initial examples are optional and must never overwrite an established list.
    // A failed read must not block actual edit/payment upserts below.
    try {
      const existing = await supabase.from("glass_supplier_prices").select("id").eq("tenant_id", tenantId).limit(1);
      if (!existing.error && Array.isArray(existing.data) && !existing.data.length) await send("glass_supplier_prices", initial.map(row => priceToRow(tenantId, row)), "id", true);
      else if (existing.error) success = false;
    } catch { success = false; }
  }
  await send("glass_supplier_prices", userPrices.map(row => priceToRow(tenantId, row)));
  // Each order/payment is its own queue job: one conflict cannot discard other
  // unrelated transactions; parent orders go first.
  for (const row of bundle.orders.filter(row => valid(row.id))) await send("glass_orders", [orderToRow(tenantId, row)]);
  for (const row of bundle.payments.filter(row => valid(row.id))) await send("glass_order_payments", [paymentToRow(tenantId, row)]);
  await send("workshop_settings", [{ tenant_id: tenantId, payload: bundle.workshop, updated_at: new Date().toISOString() }], "tenant_id");
  return success;
}

/** Critical financial/status actions are not projected locally until confirmed by
 * the cloud. The shared queue preserves offline attempts; server-side guards
 * enforce remaining balance and historical order immutability atomically. */
async function commitGlassRow<T>(tenantId: string, table: "glass_orders" | "glass_order_payments", row: Record<string, unknown>, fromRow: (value: any) => T, toRow: (tenantId: string, value: T) => Record<string, unknown>): Promise<T | null> {
  if (!supabase || !tenantId) return null;
  if (!(await queueUpsert(table, [row], "id", false))) return null;
  try {
    const result = await supabase.from(table).select("*").eq("tenant_id", tenantId).eq("id", row.id).maybeSingle();
    if (result.error || !result.data) return null;
    const confirmed = fromRow(result.data);
    const stored = toRow(tenantId, confirmed);
    if (rowFingerprint(stored) !== rowFingerprint(row)) return null;
    rememberGlassRows(tenantId, table, [stored]);
    return confirmed;
  } catch { return null; }
}

export function commitGlassOrderCloud(tenantId: string, order: GlassOrder) {
  return commitGlassRow(tenantId, "glass_orders", orderToRow(tenantId, order), orderFromRow, orderToRow);
}

const pendingPaymentKey = (tenantId: string) => "marhlab.glass.pending-payments.v1." + tenantId;
type PendingPayment = { orderId: string; paymentId: string };
function reconcilePendingPayments(tenantId: string, cloud: GlassOrderPayment[]) {
  const current: PendingPayment[] = readJson(pendingPaymentKey(tenantId)) || [];
  const queued = new Set(readQueuedRows("glass_order_payments", tenantId).map(row => String(row.id)));
  // A successful full fetch can release an unacknowledged attempt when it is
  // either present in cloud or no longer in the durable queue.
  writeJson(pendingPaymentKey(tenantId), current.filter(item => !cloud.some(row => row.id === item.paymentId) && queued.has(item.paymentId)));
}
export async function commitGlassPaymentCloud(tenantId: string, payment: GlassOrderPayment) {
  const current: PendingPayment[] = readJson(pendingPaymentKey(tenantId)) || [];
  if (current.some(item => item.orderId === payment.orderId && item.paymentId !== payment.id) ||
      readQueuedRows("glass_order_payments", tenantId).some(row => String(row.order_id) === payment.orderId && String(row.id) !== payment.id)) return null;
  writeJson(pendingPaymentKey(tenantId), [...current.filter(item => item.paymentId !== payment.id), { orderId: payment.orderId, paymentId: payment.id }]);
  const confirmed = await commitGlassRow(tenantId, "glass_order_payments", paymentToRow(tenantId, payment), paymentFromRow, paymentToRow);
  if (confirmed) writeJson(pendingPaymentKey(tenantId), ((readJson(pendingPaymentKey(tenantId)) || []) as PendingPayment[]).filter(item => item.paymentId !== payment.id));
  return confirmed;
}
