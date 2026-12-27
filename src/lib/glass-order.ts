import { calibratedGioSafeDraft } from "./giosafe-calibrated-draft";
import { selectedDocumentReference, documentReferenceRows, documentReferenceGlassFeature } from "./document-reference";
import { glassLineFieldErrors } from "./form-validation";
// Cam siparişi: ölçü, m², camcı alış maliyeti, borç bakiyesi ve paylaşım metni.
// Saf hesaplar; tarayıcı/Supabase bağımlılığı yok.

import { explainGlassCut } from "./cutting";
import { persistPhone, whatsappDigits } from "./phone";
import type { WorkshopSettings } from "./workshop-settings";

export type GlassOrderStatus = "draft" | "ordered" | "received";
export type GlassPaymentStatus = "unpaid" | "partial" | "paid";

export type GlassSupplierPrice = {
  id: string;
  specKey: string;
  label: string;
  glassColor: string;
  glassFeature: string;
  pricePerM2: number;
  /** Local seed lineage; not written to cloud columns. */
  starterSpecKey?: string;
  isDeleted?: boolean;
  updatedAt?: string;
};

export type GlassOrderLine = {
  id: string;
  widthMm: number;
  heightMm: number;
  quantity: number;
  glassColor: string;
  glassFeature: string;
  holeNote: string;
  note: string;
  /** Missing metadata denotes an old or unverified row, never an exact cut. */
  measureSource?: "estimate" | "document" | "manual";
  measureReview?: { fingerprint: string; quoteFingerprint: string; evidence: string };
};

export type QuoteGlassItem = {
  widthCm?: number | string;
  heightCm?: number | string;
  panels?: number | string;
  quantity?: number | string;
  glassColor?: string;
  glassType?: string;
  glassFeature?: string;
  glassShortLabel?: string;
  facadeName?: string;
  hole?: string;
  holeNote?: string;
  mechType?: string;
  seriesName?: string;
  seriesId?: string;
  glassReferenceId?: string;
  aluminumColor?: string;
  motorized?: boolean;
  openingDirection?: string;
  angleDeg?: number;
};

export type QuoteGlassSource = {
  id?: string;
  orderCode?: string;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  projectTitle?: string;
  items?: QuoteGlassItem[];
  salePrice?: number;
};

export type GlassLineDefaultSpec = {
  glassColor?: string;
  glassFeature?: string;
  prices?: GlassSupplierPrice[];
};

export type GlassOrderPayment = {
  id: string;
  orderId: string;
  amount: number;
  paidAt: string;
  method: string;
  note: string;
  isDeleted?: boolean;
  updatedAt?: string;
};

export type GlassOrder = {
  id: string;
  orderCode: string;
  jobName: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  projectTitle: string;
  quoteId: string;
  quoteCode: string;
  deliveryDate: string;
  orderStatus: GlassOrderStatus;
  issuedAt?: string | null;
  reopenedAt?: string | null;
  unitPriceOverride: number | null;
  vatEnabled: boolean;
  vatRate: number;
  salePrice: number;
  lines: GlassOrderLine[];
  notes: string;
  createdAt: string;
  updatedAt: string;
  isDeleted?: boolean;
};

export const GLASS_ORDER_STATUS_LABELS: Record<GlassOrderStatus, string> = {
  draft: "Taslak",
  ordered: "Sipariş Verildi",
  received: "Teslim Alındı",
};

export const GLASS_PAYMENT_STATUS_LABELS: Record<GlassPaymentStatus, string> = {
  unpaid: "Ödenmedi",
  partial: "Kısmi Ödendi",
  paid: "Ödendi",
};

export const GLASS_COLORS = ["Şeffaf", "Füme", "Şeffaf+Füme", "Füme+Şeffaf", "Füme+Füme", "Bronz", "Mavi", "Yeşil", "Buzlu"];
export const GLASS_FEATURES = [
  "8mm Temperli",
  "8mm Temperli + Rodaj",
  "10mm Temperli + Rodaj",
  "4+12+4 Isıcam",
  "4+12+4 Isıcam Temper+Rodaj",
  "4+16+4 Isıcam",
  "4+22+4 Isıcam Temper+Rodaj",
];

export const DEFAULT_GLASS_SUPPLIER_PRICES: Array<Omit<GlassSupplierPrice, "id">> = [
  { specKey: "seffaf-8mm-temperli", label: "Şeffaf 8mm Temperli", glassColor: "Şeffaf", glassFeature: "8mm Temperli", pricePerM2: 850 },
  { specKey: "fume-8mm-temperli", label: "Füme 8mm Temperli", glassColor: "Füme", glassFeature: "8mm Temperli", pricePerM2: 950 },
  { specKey: "bronz-8mm", label: "Bronz 8mm", glassColor: "Bronz", glassFeature: "8mm Temperli", pricePerM2: 980 },
  { specKey: "seffaf-10mm-rodaj", label: "Şeffaf 10mm Temperli + Rodaj", glassColor: "Şeffaf", glassFeature: "10mm Temperli + Rodaj", pricePerM2: 1100 },
  { specKey: "seffaf-fume-isicam", label: "Şeffaf+Füme 4+12+4 Isıcam", glassColor: "Şeffaf+Füme", glassFeature: "4+12+4 Isıcam", pricePerM2: 1750 },
  { specKey: "fume-fume-isicam-rodaj", label: "Füme+Füme 4+12+4 Isıcam Temper+Rodaj", glassColor: "Füme+Füme", glassFeature: "4+12+4 Isıcam Temper+Rodaj", pricePerM2: 1950 },
  { specKey: "seffaf-isicam-rodaj", label: "Şeffaf 4+12+4 Isıcam Temper+Rodaj", glassColor: "Şeffaf", glassFeature: "4+12+4 Isıcam Temper+Rodaj", pricePerM2: 1850 },
  { specKey: "seffaf-4164", label: "Şeffaf 4+16+4 Isıcam", glassColor: "Şeffaf", glassFeature: "4+16+4 Isıcam", pricePerM2: 2150 },
];

export const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export function calcGlassM2(widthMm: number, heightMm: number, quantity: number): number {
  const w = Math.max(0, Number(widthMm) || 0);
  const h = Math.max(0, Number(heightMm) || 0);
  const q = Math.max(0, Number(quantity) || 0);
  return round2((w / 1000) * (h / 1000) * q);
}

export function lineM2(line: Pick<GlassOrderLine, "widthMm" | "heightMm" | "quantity">): number {
  return calcGlassM2(line.widthMm, line.heightMm, line.quantity);
}

/** Technical sum without per-row billing rounding. Historic cost calculation stays unchanged. */
export function rawGlassAreaM2(lines: GlassOrderLine[]): number {
  return lines.reduce((sum,line)=>sum+Math.max(0,Number(line.widthMm)||0)*Math.max(0,Number(line.heightMm)||0)*Math.max(0,Number(line.quantity)||0),0)/1e6;
}

export function summarizeGlassLines(lines: GlassOrderLine[]) {
  const safe = Array.isArray(lines) ? lines : [];
  const totalQty = safe.reduce((sum, line) => sum + Math.max(0, Number(line.quantity) || 0), 0);
  const totalM2 = round2(safe.reduce((sum, line) => sum + lineM2(line), 0));
  return { totalQty, totalM2 };
}

const fold = (value: unknown) => String(value || "").trim().toLocaleLowerCase("tr");

export function specKeyOf(color: string, feature: string) {
  return `${fold(color)}|${fold(feature)}`;
}

/** Exact-copy identity: all business fields must match; IDs and timestamps are not content. */
export function supplierPriceFingerprint(row: GlassSupplierPrice): string {
  return JSON.stringify([row.specKey, row.label, row.glassColor, row.glassFeature, row.pricePerM2]);
}

/** Collapse only exact live copies for display. Keep source rows/IDs in storage and sync. */
export function distinctSupplierPrices(prices: GlassSupplierPrice[]): GlassSupplierPrice[] {
  const result = new Map<string, GlassSupplierPrice>();
  for (const row of prices || []) {
    if (!row || row.isDeleted) continue;
    const key = supplierPriceFingerprint(row);
    const existing = result.get(key);
    if (!existing || row.id.localeCompare(existing.id) < 0) result.set(key, row);
  }
  return [...result.values()];
}

/**
 * A user editing/deleting one displayed exact-copy group intends to change that group,
 * not unrelated prices with the same color/feature. Preserve each legacy record's ID;
 * no automatic deletion or conflation of different prices occurs.
 */
export function updateSupplierPriceGroup(prices: GlassSupplierPrice[], next: GlassSupplierPrice): GlassSupplierPrice[] {
  const original = prices.find(row => row.id === next.id);
  if (!original) {
    // Don't add another row when a new price is exactly identical to an existing live record.
    if (!next.isDeleted && prices.some(row => !row.isDeleted && supplierPriceFingerprint(row) === supplierPriceFingerprint(next))) return prices;
    return [...prices, next];
  }
  const fingerprint = supplierPriceFingerprint(original);
  return prices.map(row => row.id === original.id || (!original.isDeleted && !row.isDeleted && supplierPriceFingerprint(row) === fingerprint)
    ? { ...next, id: row.id, starterSpecKey: row.starterSpecKey }
    : row);
}

/** An automatic price must match both color and feature, at exactly one numeric rate. */
export function matchSupplierPrice(prices: GlassSupplierPrice[], color: string, feature: string): GlassSupplierPrice | null {
  const key = specKeyOf(color, feature);
  const exact = distinctSupplierPrices(prices).filter(row => specKeyOf(row.glassColor, row.glassFeature) === key);
  if (!exact.length || exact.some(row => !Number.isFinite(row.pricePerM2) || row.pricePerM2 <= 0 || row.pricePerM2 !== exact[0].pricePerM2)) return null;
  return exact[0];
}

export type SupplierPriceProblem = "missing" | "conflict" | "mixed" | null;

export function supplierPriceProblem(order: Pick<GlassOrder, "unitPriceOverride" | "lines">, prices: GlassSupplierPrice[]): SupplierPriceProblem {
  if (order.unitPriceOverride != null) return Number.isFinite(Number(order.unitPriceOverride)) && Number(order.unitPriceOverride) > 0 ? null : "missing";
  const lines = (order.lines || []).filter(line => Number(line.widthMm) > 0 && Number(line.heightMm) > 0 && Number(line.quantity) > 0);
  const specs = new Set(lines.map(line => specKeyOf(line.glassColor, line.glassFeature)));
  if (specs.size > 1) return "mixed";
  if (!lines.length) return "missing";
  const matched = distinctSupplierPrices(prices).filter(row => specKeyOf(row.glassColor, row.glassFeature) === specKeyOf(lines[0].glassColor, lines[0].glassFeature));
  if (!matched.length || !matched.some(row => row.pricePerM2 > 0)) return "missing";
  if (!matchSupplierPrice(prices, lines[0].glassColor, lines[0].glassFeature)) return "conflict";
  return null;
}

export function resolveUnitPrice(order: Pick<GlassOrder, "unitPriceOverride" | "lines">, prices: GlassSupplierPrice[]): number {
  if (order.unitPriceOverride != null && Number.isFinite(Number(order.unitPriceOverride)) && Number(order.unitPriceOverride) >= 0) {
    return Number(order.unitPriceOverride);
  }
  if (supplierPriceProblem(order, prices)) return 0;
  const first = (order.lines || []).find(line => Number(line.widthMm) > 0 && Number(line.heightMm) > 0 && Number(line.quantity) > 0);
  return first ? matchSupplierPrice(prices, first.glassColor, first.glassFeature)?.pricePerM2 || 0 : 0;
}

export function calcGlassOrderCost(order: Pick<GlassOrder, "lines" | "unitPriceOverride" | "vatEnabled" | "vatRate">, prices: GlassSupplierPrice[]) {
  const { totalQty, totalM2 } = summarizeGlassLines(order.lines || []);
  const unitPrice = resolveUnitPrice(order, prices);
  const subtotal = Math.round(totalM2 * unitPrice);
  const vatRate = Number.isFinite(Number(order.vatRate)) ? Number(order.vatRate) : 20;
  const vatAmount = order.vatEnabled ? Math.round(subtotal * vatRate / 100) : 0;
  return { totalQty, totalM2, unitPrice, subtotal, vatAmount, payable: subtotal + vatAmount };
}

export function paidAmount(payments: GlassOrderPayment[], orderId: string): number {
  return round2((payments || []).filter((row) => row && !row.isDeleted && row.orderId === orderId).reduce((sum, row) => sum + Math.max(0, Number(row.amount) || 0), 0));
}

export function paymentStatusOf(payable: number, paid: number): GlassPaymentStatus {
  const due = Math.max(0, Number(payable) || 0);
  const got = Math.max(0, Number(paid) || 0);
  if (got <= 0) return "unpaid";
  if (got + 0.009 >= due) return "paid";
  return "partial";
}

export function orderBalance(order: GlassOrder, prices: GlassSupplierPrice[], payments: GlassOrderPayment[]) {
  const cost = calcGlassOrderCost(order, prices);
  const paid = paidAmount(payments, order.id);
  const remaining = round2(Math.max(0, cost.payable - paid));
  return { ...cost, paid, remaining, paymentStatus: paymentStatusOf(cost.payable, paid) };
}

export function supplierPayableTotal(orders: GlassOrder[], prices: GlassSupplierPrice[], payments: GlassOrderPayment[]) {
  return round2((orders || []).filter((order) => order && !order.isDeleted && order.orderStatus !== "draft" && hasRecordedGlassCost(order, prices)).reduce((sum, order) => sum + orderBalance(order, prices, payments).remaining, 0));
}

/** Only an explicitly frozen positive unit price and valid positive measure
 * total are proof of a recorded issued supplier cost. A current-list fallback
 * on an old order is not historical cost evidence. */
export function hasRecordedGlassCost(order: GlassOrder, prices: GlassSupplierPrice[]) {
  const cost = calcGlassOrderCost(order, prices);
  return order.unitPriceOverride != null && Number.isFinite(Number(order.unitPriceOverride)) && Number(order.unitPriceOverride) > 0 && glassSupplierOrderReady(order) && cost.totalM2 > 0 && cost.subtotal > 0;
}

/** Glass-only difference, never a complete job profit. For a linked quote
 * compare its historical VAT-exclusive sale against the supplier subtotal.
 * Independent manual sale amounts have no VAT metadata: show the raw amount
 * less payable glass (VAT inclusive) without asserting a tax-exclusive basis. */
export function jobGlassProfit(order: GlassOrder, prices: GlassSupplierPrice[], linkedSaleExVat?: number) {
  const cost = calcGlassOrderCost(order, prices);
  const vatBasisKnown = linkedSaleExVat != null && Number.isFinite(linkedSaleExVat);
  const sale = Math.max(0, vatBasisKnown ? Number(linkedSaleExVat) : Number(order.salePrice) || 0);
  const costKnown = order.orderStatus === "draft" ? cost.unitPrice > 0 && cost.subtotal > 0 : hasRecordedGlassCost(order, prices);
  const glassCost = vatBasisKnown ? cost.subtotal : cost.payable;
  const margin = round2(sale - glassCost);
  const marginPct = sale > 0 ? round2((margin / sale) * 100) : null;
  return { sale, cost: glassCost, margin, marginPct, vatBasisKnown, costKnown, totalM2: cost.totalM2 };
}

export type ParsedMeasure = { widthMm: number; heightMm: number; quantity: number };

export function parseBulkMeasures(text: string): ParsedMeasure[] {
  const rows: ParsedMeasure[] = [];
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const cleaned = line.replace(/[×xX*]/g, " ").replace(/[,;|]/g, " ").replace(/\s+/g, " ").trim();
    const nums = cleaned.split(" ").map((part) => Number(String(part).replace(",", "."))).filter((n) => Number.isFinite(n) && n > 0);
    if (nums.length < 2) continue;
    const widthMm = Math.round(nums[0]);
    const heightMm = Math.round(nums[1]);
    const quantity = nums.length >= 3 ? Math.max(1, Math.round(nums[2])) : 1;
    if (widthMm <= 0 || heightMm <= 0) continue;
    rows.push({ widthMm, heightMm, quantity });
  }
  return rows;
}

export function emptyGlassLine(partial: Partial<GlassOrderLine> = {}): GlassOrderLine {
  return {
    id: partial.id || `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    widthMm: Number(partial.widthMm) || 0,
    heightMm: Number(partial.heightMm) || 0,
    quantity: partial.quantity == null ? 1 : Number(partial.quantity) || 0,
    glassColor: partial.glassColor || "Şeffaf",
    glassFeature: partial.glassFeature || "8mm Temperli",
    holeNote: partial.holeNote || "",
    note: partial.note || "",
    ...(partial.measureSource ? { measureSource: partial.measureSource } : {}),
    ...(partial.measureReview ? { measureReview: partial.measureReview } : {}),
  };
}

const QUOTE_GLASS_FEATURE: Record<string, string> = {
  "8mm": "8mm Temperli + Rodaj",
  "10mm": "10mm Temperli + Rodaj",
  "4+12+4": "4+12+4 Isıcam Temper+Rodaj",
  "4+16+4": "4+16+4 Isıcam",
  "4+22+4": "4+22+4 Isıcam Temper+Rodaj",
};

function glassTypeToken(value: unknown) {
  const text = fold(value);
  if (text.includes("4+22+4") || text.includes("4 + 22 + 4")) return "4+22+4";
  if (text.includes("4+16+4") || text.includes("4 + 16 + 4")) return "4+16+4";
  if (text.includes("4+12+4") || text.includes("4 + 12 + 4")) return "4+12+4";
  if (text.includes("10mm") || text.includes("10 mm")) return "10mm";
  if (text.includes("8mm") || text.includes("8 mm")) return "8mm";
  return "";
}

export function mapQuoteGlassFeature(item: QuoteGlassItem | null | undefined, fallback = "8mm Temperli"): string {
  const explicit = String(item?.glassFeature || "").trim();
  if (explicit && GLASS_FEATURES.includes(explicit)) return explicit;
  const fromType = QUOTE_GLASS_FEATURE[String(item?.glassType || "").trim()];
  if (fromType) return fromType;
  const token = glassTypeToken(item?.glassType) || glassTypeToken(item?.glassShortLabel) || glassTypeToken(explicit);
  if (token && QUOTE_GLASS_FEATURE[token]) return QUOTE_GLASS_FEATURE[token];
  if (explicit) return explicit;
  return fallback;
}

export function mapQuoteGlassColor(item: QuoteGlassItem | null | undefined, fallback = "Şeffaf"): string {
  const color = String(item?.glassColor || "").trim();
  if (color && GLASS_COLORS.includes(color)) return color;
  if (color) return color;
  return fallback;
}

export function matchQuoteSupplierSpec(prices: GlassSupplierPrice[] | undefined, color: string, feature: string): { glassColor: string; glassFeature: string } {
  const live = (prices || []).filter((row) => row && !row.isDeleted);
  if (!live.length) return { glassColor: color, glassFeature: feature };
  const key = specKeyOf(color, feature);
  const exact = live.find((row) => specKeyOf(row.glassColor, row.glassFeature) === key);
  if (exact) return { glassColor: exact.glassColor, glassFeature: exact.glassFeature };
  // A matching thickness alone is not a matching processing specification.
  return { glassColor: color, glassFeature: feature };
}

export function resolveQuoteGlassSpec(item: QuoteGlassItem | null | undefined, defaultSpec?: GlassLineDefaultSpec) {
  const glassColor = mapQuoteGlassColor(item, defaultSpec?.glassColor || "Şeffaf");
  const glassFeature = mapQuoteGlassFeature(item, defaultSpec?.glassFeature || "8mm Temperli");
  return matchQuoteSupplierSpec(defaultSpec?.prices, glassColor, glassFeature);
}

export function glassLinesAreBlank(lines: Array<Pick<GlassOrderLine, "widthMm" | "heightMm">> | null | undefined): boolean {
  const list = Array.isArray(lines) ? lines : [];
  if (!list.length) return true;
  return list.every((line) => !(Number(line?.widthMm) > 0) && !(Number(line?.heightMm) > 0));
}

export function quoteGlassEstimates(items: unknown, allowanceMm: unknown) {
  return (Array.isArray(items) ? items : []).map(raw => {
    const item: QuoteGlassItem = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const cut = explainGlassCut(item.widthCm, item.heightCm, item.panels, allowanceMm, item.mechType);
    const copies = item.quantity == null ? 1 : Number(item.quantity);
    const reference = selectedDocumentReference(item);
    const calibrated = !reference && !item.glassReferenceId ? calibratedGioSafeDraft(item) : undefined;
    const reason = item.glassReferenceId && !reference
      ? "Seçilen belge referansı bu yapılandırmayla eşleşmiyor. Referansı kaldırın veya ölçüleri elle doğrulayın."
      : (!reference && !calibrated ? cut.reason : "") || (!Number.isSafeInteger(copies) || copies < 1 || !Number.isSafeInteger(copies * cut.panels)
      ? "Cephe adedi ve toplam cam adedi pozitif tam sayı olmalıdır." : "");
    const rows: Array<{position:string; widthMm:number; heightMm:number; quantity:number}> = reason ? [] : reference
      ? documentReferenceRows(item)
      : calibrated ? calibrated.glass.map(row=>({position:row.position,widthMm:row.widthMm,heightMm:row.heightMm,quantity:row.perSystem*copies}))
      : [{position:"", widthMm:cut.widthMm, heightMm:cut.heightMm, quantity:cut.panels * copies}];
    return { item, cut, copies, reference, calibrated, rows, valid: !reason && rows.length > 0, reason: reason || (!rows.length ? "Referans için cephe adedi girin." : "") };
  });
}

export function buildGlassLinesFromQuoteItems(
  items: unknown,
  workshop?: Pick<WorkshopSettings, "cutAllowanceMm"> | null,
  defaultSpec?: GlassLineDefaultSpec,
): GlassOrderLine[] {
  const estimates = quoteGlassEstimates(items, workshop?.cutAllowanceMm ?? 0);
  // Never issue a partial set of facades when a source row is invalid.
  if (estimates.some(row => !row.valid)) return [];
  const lines: GlassOrderLine[] = [];
  for (const { item, rows, reference } of estimates) {
    // Never downgrade the document's Temper+Rodaj requirement to a merely similar price-list row.
    const spec = reference ? {glassColor: String(item.glassColor), glassFeature: documentReferenceGlassFeature(item)} : resolveQuoteGlassSpec(item, defaultSpec);
    const facade = String(item.facadeName || "").trim();
    for (const row of rows) lines.push(emptyGlassLine({
      id: crypto.randomUUID(),
      widthMm: row.widthMm,
      heightMm: row.heightMm,
      quantity: row.quantity,
      glassColor: spec.glassColor,
      glassFeature: spec.glassFeature,
      holeNote: String(item.holeNote || item.hole || "").trim(),
      note: [facade, row.position].filter(Boolean).join(" · "),
      measureSource: reference ? "document" : "estimate",
    }));
  }
  return lines;
}

export function findLiveGlassOrderForQuote(orders: GlassOrder[] | null | undefined, quoteId: unknown): GlassOrder | null {
  const id = String(quoteId || "").trim();
  if (!id) return null;
  return (orders || []).find((row) => row && !row.isDeleted && String(row.quoteId || "") === id) || null;
}

export function applyQuoteToGlassOrder(
  order: GlassOrder,
  quote: QuoteGlassSource | null | undefined,
  workshop?: Pick<WorkshopSettings, "cutAllowanceMm"> | null,
  options: { fillLines?: boolean; prices?: GlassSupplierPrice[]; salePrice?: number } = {},
): GlassOrder {
  if (!quote) return order;
  const next: GlassOrder = {
    ...order,
    quoteId: String(quote.id || order.quoteId || ""),
    quoteCode: String(quote.orderCode || order.quoteCode || ""),
    customerName: String(quote.customerName || order.customerName || ""),
    customerPhone: persistPhone(quote.customerPhone || order.customerPhone || ""),
    customerAddress: String(quote.customerAddress || order.customerAddress || ""),
    projectTitle: String(quote.projectTitle || order.projectTitle || ""),
    jobName: String(quote.projectTitle || quote.orderCode || order.jobName || ""),
  };
  const sale = options.salePrice ?? quote.salePrice;
  if (sale != null && Number.isFinite(Number(sale))) next.salePrice = Math.max(0, Number(sale));
  const shouldFill = options.fillLines ?? glassLinesAreBlank(order.lines);
  if (shouldFill) {
    const lines = buildGlassLinesFromQuoteItems(quote.items, workshop, { prices: options.prices });
    if (lines.length) next.lines = lines; // Invalid estimates never erase existing measurements.
  }
  if (order.quoteId !== next.quoteId) next.lines = next.lines.map(({measureReview: _review,...line})=>line);
  return resetDraftPriceOnSpecificationChange(order, next);
}

export function buildGlassOrderFromQuote(
  quote: QuoteGlassSource,
  existing: Array<{ orderCode?: string }>,
  workshop: Pick<WorkshopSettings, "cutAllowanceMm" | "vatOnGlass" | "vatRate">,
  extras: { customerId?: string; salePrice?: number; prices?: GlassSupplierPrice[]; now?: string } = {},
): GlassOrder {
  const now = extras.now || new Date().toISOString();
  const draft = normalizeGlassOrder({
    id: crypto.randomUUID(),
    orderCode: nextGlassOrderCode(existing),
    vatEnabled: Boolean(workshop?.vatOnGlass),
    vatRate: Number.isFinite(Number(workshop?.vatRate)) ? Number(workshop.vatRate) : 20,
    createdAt: now,
    updatedAt: now,
    customerId: extras.customerId || "",
    lines: [emptyGlassLine({ id: crypto.randomUUID() })],
  });
  return applyQuoteToGlassOrder(draft, quote, workshop, { fillLines: true, prices: extras.prices, salePrice: extras.salePrice ?? quote.salePrice });
}

// A fixed timestamp marks an untouched *local* example list. It must never overwrite
// established cloud records from another device just because the user opened the app.
export const STARTER_SUPPLIER_PRICE_TIME = "1970-01-01T00:00:00.000Z";

function starterPriceId(tenantScope: string, specKey: string): string {
  // FNV-1a 128-bit, version-8 UUID layout. Stable namespace per tenant username
  // (the same scope used by local storage); never share unscoped IDs across firms.
  const bytes = new TextEncoder().encode(JSON.stringify(["cametrik:starter-glass-price:v1", tenantScope.trim().toLowerCase(), specKey]));
  let hash = 0x6c62272e07bb014262b821756295c58dn;
  const prime = 0x0000000001000000000000000000013bn;
  const mask = (1n << 128n) - 1n;
  for (const byte of bytes) hash = ((hash ^ BigInt(byte)) * prime) & mask;
  let hex = hash.toString(16).padStart(32, "0");
  hex = hex.slice(0, 12) + "8" + hex.slice(13, 16) + ((parseInt(hex[16], 16) & 3) | 8).toString(16) + hex.slice(17);
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export function starterSupplierPrices(now = STARTER_SUPPLIER_PRICE_TIME, tenantScope = "local"): GlassSupplierPrice[] {
  return DEFAULT_GLASS_SUPPLIER_PRICES.map((row) => ({
    ...row,
    id: starterPriceId(tenantScope, row.specKey),
    starterSpecKey: row.specKey,
    updatedAt: now,
  }));
}

export function isUntouchedStarterSupplierPrice(row: GlassSupplierPrice): boolean {
  return !row.isDeleted && Date.parse(row.updatedAt || "") === 0 &&
    DEFAULT_GLASS_SUPPLIER_PRICES.some(seed => supplierPriceFingerprint({ ...seed, id: "" }) === supplierPriceFingerprint(row));
}

/** Draft local seed IDs become cloud-tenant scoped before merge/upsert. */
export function scopeStarterSupplierPrice(row: GlassSupplierPrice, tenantId: string): GlassSupplierPrice {
  return row.starterSpecKey && DEFAULT_GLASS_SUPPLIER_PRICES.some(seed => seed.specKey === row.starterSpecKey)
    ? { ...row, id: starterPriceId(tenantId, row.starterSpecKey) }
    : row;
}

export function nextGlassOrderCode(existing: Array<{ orderCode?: string }>, floor = 1): string {
  let max = Math.max(0, floor - 1);
  for (const row of existing || []) {
    const n = Number(String(row.orderCode || "").match(/(\d+)\s*$/)?.[1] || 0);
    if (n > max) max = n;
  }
  return `CAM${String(max + 1).padStart(5, "0")}`;
}

export function duplicateGlassOrder(order: GlassOrder, existing: GlassOrder[], now = new Date().toISOString()): GlassOrder {
  return {
    ...order,
    id: crypto.randomUUID(),
    orderCode: nextGlassOrderCode(existing),
    orderStatus: "draft",
    issuedAt: null,
    reopenedAt: null,
    unitPriceOverride: null,
    createdAt: now,
    updatedAt: now,
    lines: (order.lines || []).map(({measureReview: _review, ...line}) => ({ ...line, id: crypto.randomUUID() })),
    isDeleted: false,
  };
}

function glassSpecificationSet(order: GlassOrder): string {
  return JSON.stringify([order.quoteId, [...new Set(order.lines.map(line => specKeyOf(line.glassColor, line.glassFeature)))].sort()]);
}

/** A copied or changed specification needs a fresh supplier rate confirmation. */
export function resetDraftPriceOnSpecificationChange(previous: GlassOrder, next: GlassOrder): GlassOrder {
  return previous.orderStatus === "draft" && next.orderStatus === "draft" && glassSpecificationSet(previous) !== glassSpecificationSet(next)
    ? { ...next, unitPriceOverride: null, issuedAt: null } : next;
}

function frozenGlassOrderFields(order: GlassOrder) {
  return JSON.stringify([order.orderCode, order.quoteId, order.quoteCode, order.customerId, order.salePrice, order.vatEnabled, order.vatRate, order.lines]);
}

/** Issued orders are historical cost evidence. Changes must follow explicit
 * return-to-draft (unpaid only), or one-time legacy rate correction. */
export function glassOrderMutationProblem(previous: GlassOrder, next: GlassOrder, payments: GlassOrderPayment[], intent: "normal" | "return" | "legacy-price" = "normal"): string | null {
  if (previous.id !== next.id) return "Sipariş kimliği değiştirilemez.";
  if (previous.orderStatus === "draft") return next.orderStatus !== "draft" && !glassOrderMeasurementsVerified(next) ? "Önce gerçek kesim ölçülerini satır satır doğrulayın." : null;
  const paid = paidAmount(payments, previous.id);
  if (next.isDeleted) return "Verilmiş sipariş silinemez.";
  if (next.orderStatus === "draft") {
    return intent === "return" && !payments.some(p => p.orderId === previous.id && !p.isDeleted)
      ? null : "Ödemesi bulunan veya onaysız sipariş taslağa çevrilemez.";
  }
  if (frozenGlassOrderFields(previous) !== frozenGlassOrderFields(next)) return "Verilmiş siparişin ölçüsü, bağlantısı ve maliyeti kilitlidir; önce onaylı taslak düzeltmesini kullanın.";
  if (previous.unitPriceOverride !== next.unitPriceOverride) {
    if (intent !== "legacy-price" || Number(previous.unitPriceOverride) > 0 || !hasRecordedGlassCost(next, []) || calcGlassOrderCost(next, []).payable + 0.009 < paid)
      return "Verilmiş fiyat değiştirilemez; yalnız eksik tarihi fiyat doğrulanabilir.";
  }
  if ((previous.issuedAt || null) !== (next.issuedAt || null)) return "Sipariş tarihi değiştirilemez.";
  return null;
}

export function glassPaymentProblem(order: GlassOrder, payment: GlassOrderPayment, payments: GlassOrderPayment[]): string | null {
  if (order.isDeleted || order.orderStatus === "draft" || !hasRecordedGlassCost(order, [])) return "Önce geçerli verilmiş sipariş maliyetini doğrulayın.";
  const amount = Number(payment.amount);
  if (!Number.isFinite(amount) || !(amount > 0) || Math.abs(round2(amount) - amount) > 0.000001) return "Geçerli ödeme tutarı girin.";
  const remaining = round2(calcGlassOrderCost(order, []).payable - paidAmount(payments.filter(row => row.id !== payment.id), order.id));
  return amount > remaining + 0.000001 ? "Ödeme kalan camcı borcunu aşamaz." : null;
}

/** A supplier document must not turn unfinished draft measurements into an order. */
export function glassSupplierOrderReady(order: Pick<GlassOrder, "lines">) {
  return order.lines.length > 0 && order.lines.every(line => Object.values(glassLineFieldErrors(line)).every(message => !message));
}

/** A fingerprint binds actual measurements to the source configuration, not sale price. */
export function quoteGlassSourceFingerprint(quote: QuoteGlassSource | null | undefined, allowanceMm: number): string {
  if (!quote?.id || !Array.isArray(quote.items) || !quote.items.length) return "";
  return JSON.stringify([quote.id, allowanceMm, quote.items.map(item => [
    item.widthCm, item.heightCm, item.panels, item.quantity, item.seriesId, item.seriesName, item.mechType,
    item.glassType, item.glassColor, item.glassFeature, item.glassShortLabel, item.glassReferenceId, item.aluminumColor,
    item.motorized, item.openingDirection, item.angleDeg, item.facadeName, item.hole, item.holeNote
  ])]);
}

function glassLineReviewFingerprint(order: Pick<GlassOrder, "id" | "quoteId">, line: GlassOrderLine) {
  return JSON.stringify([order.id, order.quoteId, line.id, line.widthMm, line.heightMm, line.quantity,
    line.glassColor, line.glassFeature, line.note, line.holeNote, line.measureSource]);
}

export const UNVERIFIED_GLASS_WARNING = "TAHMİNİ / DOĞRULANMAMIŞ ÖLÇÜLER · KESİM YAPMAYIN";

/** The user must independently confirm actual values against a technical source.
 * An optional UI prefill is an unverified draft, never an approval.
 * Evidence is the user's named document/measurement source, not manufacturer certification. */
export function reviewGlassLine(order: GlassOrder, line: GlassOrderLine, actual: {
  widthMm: number; heightMm: number; quantity: number; evidence: string;
}, quoteFingerprint: string): GlassOrderLine | null {
  if (order.orderStatus !== "draft" || (order.quoteId && !quoteFingerprint)) return null;
  const evidence = String(actual.evidence || "").trim().slice(0, 300);
  if (evidence.length < 5) return null;
  const next: GlassOrderLine = {...line, widthMm: actual.widthMm, heightMm: actual.heightMm,
    quantity: actual.quantity, measureSource: "manual"};
  if (!glassSupplierOrderReady({lines:[next]})) return null;
  return {...next, measureReview: { fingerprint: glassLineReviewFingerprint(order, next), quoteFingerprint, evidence }};
}

/** A previously selected, exact configuration reference can be acknowledged without
 * re-entering its dimensions, but changed or generic rows cannot borrow that source. */
export function reviewGlassDocumentLine(order: GlassOrder, line: GlassOrderLine, quote: QuoteGlassSource | null | undefined, allowanceMm: number): GlassOrderLine | null {
  if (order.orderStatus !== "draft" || line.measureSource !== "document" || quote?.id !== order.quoteId) return null;
  const source = quoteGlassSourceFingerprint(quote,allowanceMm);
  if (!source) return null;
  const expected = quoteGlassEstimates(quote?.items,allowanceMm).flatMap(({item,rows,reference,valid}) => !reference || !valid ? [] : rows.map(row=>({
    widthMm:row.widthMm,heightMm:row.heightMm,quantity:row.quantity,glassColor:String(item.glassColor),
    glassFeature:documentReferenceGlassFeature(item),holeNote:String(item.holeNote||item.hole||"").trim(),
    note:[String(item.facadeName||"").trim(),row.position].filter(Boolean).join(" · "),
    id:String(item.glassReferenceId)
  })));
  const match = expected.find(row=>row.widthMm===line.widthMm && row.heightMm===line.heightMm && row.quantity===line.quantity &&
    row.glassColor===line.glassColor && row.glassFeature===line.glassFeature && row.holeNote===line.holeNote && row.note===line.note);
  if (!match || !glassSupplierOrderReady({lines:[line]})) return null;
  return {...line,measureReview:{fingerprint:glassLineReviewFingerprint(order,line),quoteFingerprint:source,evidence:"Seçilen birebir belge: "+match.id}};
}

export function glassLineReviewReady(order: Pick<GlassOrder, "id" | "quoteId">, line: GlassOrderLine, quoteFingerprint?: string): boolean {
  const review = line.measureReview;
  return !!review && (line.measureSource === "manual" || line.measureSource === "document") && review.evidence.trim().length >= 5 &&
    glassSupplierOrderReady({lines:[line]}) && review.fingerprint === glassLineReviewFingerprint(order,line) &&
    (!order.quoteId || !!review.quoteFingerprint) &&
    (quoteFingerprint === undefined || review.quoteFingerprint === quoteFingerprint);
}

/** The optional fingerprint is supplied by current quote context on every draft final action.
 * Omitted only for offline/historical document warning computation; never a draft issue gate. */
export function glassOrderMeasurementsVerified(order: GlassOrder, quoteFingerprint?: string): boolean {
  return glassSupplierOrderReady(order) && order.lines.every(line => glassLineReviewReady(order,line,quoteFingerprint)) &&
    new Set(order.lines.map(line=>line.measureReview?.quoteFingerprint)).size === 1;
}

export function glassOrderCurrentMeasurementsVerified(order: GlassOrder, quote: QuoteGlassSource | null | undefined, allowanceMm: number): boolean {
  if (order.orderStatus !== "draft") return glassOrderMeasurementsVerified(order);
  if (!order.quoteId) return glassOrderMeasurementsVerified(order,"");
  const source = quoteGlassSourceFingerprint(quote,allowanceMm);
  if (!source || quote?.id !== order.quoteId) return false;
  const items = quote?.items || [];
  const count = items.reduce((sum,item)=>sum+Number(item.panels)*Number(item.quantity??1),0);
  return Number.isSafeInteger(count) && count > 0 && summarizeGlassLines(order.lines).totalQty === count &&
    glassOrderMeasurementsVerified(order,source);
}

/** Session-only final production acknowledgement in addition to persisted row reviews. */
export function glassOrderReviewFingerprint(order: GlassOrder) {
  return JSON.stringify([order.id, order.orderCode, order.quoteId, order.quoteCode, order.projectTitle,
    order.jobName, order.deliveryDate, order.notes, order.lines.map(line => [line.id, line.widthMm,
      line.heightMm, line.quantity, line.glassColor, line.glassFeature, line.note, line.holeNote, line.measureSource, line.measureReview])]);
}

export function glassOrderCanIssue(order: GlassOrder, approved: string | null) {
  return glassOrderMeasurementsVerified(order) && approved === glassOrderReviewFingerprint(order);
}

export function formatGlassWhatsApp(order: GlassOrder, prices: GlassSupplierPrice[], companyName = ""): string {
  const cost = calcGlassOrderCost(order, prices);
  const lines = [
    companyName ? `*${companyName}*` : "*Cametrik*",
    glassOrderMeasurementsVerified(order) ? "*CAM SİPARİŞİ*" : "*CAM ÖLÇÜ TASLAĞI*",
    glassOrderMeasurementsVerified(order) ? "" : "*" + UNVERIFIED_GLASS_WARNING + "*",
    `Sipariş: ${order.orderCode}`,
    order.quoteCode ? `İş referansı: ${order.quoteCode}` : "",
    order.projectTitle || order.jobName ? `Proje: ${order.projectTitle || order.jobName}` : "",
    order.deliveryDate ? `Teslim: ${order.deliveryDate}` : "",
    "",
    "*CAM ÖLÇÜLERİ*",
    ...(order.lines || []).map((line, i) => `${i + 1}) ${line.widthMm} × ${line.heightMm} mm × ${line.quantity} ad • ${line.glassColor} ${line.glassFeature}${line.note ? " • " + line.note : ""}${line.holeNote ? " • Delik: " + line.holeNote : ""} • ${lineM2(line).toFixed(2)} m²`),
    "",
    `Toplam: ${cost.totalQty} adet • ${cost.totalM2.toFixed(2)} m²`,
    order.notes ? `Sipariş notu: ${order.notes}` : "",
  ];
  return lines.filter((line, index, arr) => line !== "" || arr[index - 1] !== "").join("\n");
}

export function normalizeWhatsAppDigits(phone: string | null | undefined): string {
  return whatsappDigits(phone);
}

export function glassWhatsAppUrl(order: GlassOrder, prices: GlassSupplierPrice[], companyName = "", supplierWhatsapp = "") {
  const digits = normalizeWhatsAppDigits(supplierWhatsapp);
  return `https://wa.me/${digits}?text=${encodeURIComponent(formatGlassWhatsApp(order, prices, companyName))}`;
}

/** Opens only an editable WhatsApp message. No PDF can be attached through
 * wa.me, and order/quote free text may contain private customer details. */
export function glassPdfWhatsAppUrl(supplierWhatsapp = "") {
  const digits = normalizeWhatsAppDigits(supplierWhatsapp);
  const text = "Merhaba, cam siparişi PDF belgesini ekliyorum. Lütfen ölçüleri ve cam özelliklerini kontrol eder misiniz?";
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function normalizeGlassLine(value: unknown): GlassOrderLine {
  const src = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return emptyGlassLine({
    id: typeof src.id === "string" ? src.id : undefined,
    widthMm: Number(src.widthMm) || 0,
    heightMm: Number(src.heightMm) || 0,
    quantity: src.quantity == null ? 1 : Number(src.quantity) || 0,
    glassColor: typeof src.glassColor === "string" ? src.glassColor : "Şeffaf",
    glassFeature: typeof src.glassFeature === "string" ? src.glassFeature : "8mm Temperli",
    holeNote: typeof src.holeNote === "string" ? src.holeNote : "",
    note: typeof src.note === "string" ? src.note : "",
    ...(src.measureSource === "estimate" || src.measureSource === "document" || src.measureSource === "manual" ? {measureSource:src.measureSource} : {}),
    ...(src.measureReview && typeof src.measureReview === "object" && !Array.isArray(src.measureReview) &&
      typeof (src.measureReview as Record<string,unknown>).fingerprint === "string" &&
      typeof (src.measureReview as Record<string,unknown>).quoteFingerprint === "string" &&
      typeof (src.measureReview as Record<string,unknown>).evidence === "string"
      ? {measureReview:src.measureReview as GlassOrderLine["measureReview"]} : {}),
  });
}

export function normalizeGlassOrder(value: unknown): GlassOrder {
  const src = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const status = src.orderStatus === "ordered" || src.orderStatus === "received" ? src.orderStatus : "draft";
  const override = src.unitPriceOverride == null || src.unitPriceOverride === "" ? null : Number(src.unitPriceOverride);
  return {
    id: String(src.id || crypto.randomUUID()),
    orderCode: String(src.orderCode || "CAM00000"),
    jobName: String(src.jobName || ""),
    customerId: String(src.customerId || ""),
    customerName: String(src.customerName || ""),
    customerPhone: persistPhone(src.customerPhone || "") || String(src.customerPhone || ""),
    customerAddress: String(src.customerAddress || ""),
    projectTitle: String(src.projectTitle || ""),
    quoteId: String(src.quoteId || ""),
    quoteCode: String(src.quoteCode || ""),
    deliveryDate: String(src.deliveryDate || "").slice(0, 10),
    orderStatus: status,
    issuedAt: status !== "draft" && typeof src.issuedAt === "string" && Number.isFinite(Date.parse(src.issuedAt)) ? new Date(src.issuedAt).toISOString() : null,
    reopenedAt: typeof src.reopenedAt === "string" && Number.isFinite(Date.parse(src.reopenedAt)) ? new Date(src.reopenedAt).toISOString() : null,
    unitPriceOverride: override != null && Number.isFinite(override) ? override : null,
    vatEnabled: Boolean(src.vatEnabled),
    vatRate: Number.isFinite(Number(src.vatRate)) ? Number(src.vatRate) : 20,
    salePrice: Number.isFinite(Number(src.salePrice)) ? Number(src.salePrice) : 0,
    lines: Array.isArray(src.lines) ? src.lines.map(normalizeGlassLine) : [emptyGlassLine()],
    notes: String(src.notes || ""),
    createdAt: String(src.createdAt || new Date().toISOString()),
    updatedAt: String(src.updatedAt || new Date().toISOString()),
    isDeleted: Boolean(src.isDeleted),
  };
}

export function normalizeSupplierPrice(value: unknown): GlassSupplierPrice {
  const src = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return {
    id: String(src.id || crypto.randomUUID()),
    specKey: String(src.specKey || specKeyOf(String(src.glassColor || ""), String(src.glassFeature || ""))),
    label: String(src.label || `${src.glassColor || ""} ${src.glassFeature || ""}`.trim() || "Cam"),
    glassColor: String(src.glassColor || "Şeffaf"),
    glassFeature: String(src.glassFeature || "8mm Temperli"),
    pricePerM2: Math.max(0, Number(src.pricePerM2) || 0),
    ...(typeof src.starterSpecKey === "string" && DEFAULT_GLASS_SUPPLIER_PRICES.some(seed => seed.specKey === src.starterSpecKey) ? { starterSpecKey: src.starterSpecKey } : {}),
    isDeleted: Boolean(src.isDeleted),
    updatedAt: String(src.updatedAt || new Date().toISOString()),
  };
}

export function normalizeGlassPayment(value: unknown): GlassOrderPayment {
  const src = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return {
    id: String(src.id || crypto.randomUUID()),
    orderId: String(src.orderId || ""),
    amount: Math.max(0, Number(src.amount) || 0),
    paidAt: String(src.paidAt || "").slice(0, 10),
    method: String(src.method || "Nakit"),
    note: String(src.note || ""),
    isDeleted: Boolean(src.isDeleted),
    updatedAt: String(src.updatedAt || new Date().toISOString()),
  };
}

export function formatTl(value: number, digits = 2) {
  return `${Number(value || 0).toLocaleString("tr-TR", { minimumFractionDigits: digits, maximumFractionDigits: digits })} ₺`;
}

export function compactTl(value: number) {
  const n = Number(value) || 0;
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toLocaleString("tr-TR", { maximumFractionDigits: 2 })} mn ₺`;
  return formatTl(n, n % 1 === 0 ? 0 : 2);
}
