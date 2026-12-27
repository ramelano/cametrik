// Customer sales output and work-site output are separate data projections.
// Never pass quote notes, price fields, or user-supplied technical labels through to the latter.
import { normalizePhone, whatsappHref } from "./phone";
import { normalizeOpeningDirection } from "./system-opening";

export type OutputMode = "customer" | "site";

export const OUTPUT_MODES: Array<{ id: OutputMode; label: string }> = [
  { id: "customer", label: "Müşteri (Fiyatlı)" },
  { id: "site", label: "Usta / Şantiye (Fiyatsız)" },
];

export type SiteQuoteItem = {
  id?: unknown;
  facadeName?: unknown;
  seriesId?: unknown;
  seriesName?: unknown;
  mechType?: unknown;
  widthCm?: unknown;
  heightCm?: unknown;
  quantity?: unknown;
  panels?: unknown;
  glassColor?: unknown;
  glassType?: unknown;
  glassShortLabel?: unknown;
  glassFeature?: unknown;
  hole?: unknown;
  holeNote?: unknown;
  aluminumColor?: unknown;
  motorized?: unknown;
  openingDirection?: unknown;
  angleDeg?: unknown;
  glassReferenceId?: unknown;
};

export type SiteQuote = {
  orderCode?: unknown;
  customerName?: unknown;
  customerPhone?: unknown;
  customerAddress?: unknown;
  projectTitle?: unknown;
  date?: unknown;
  deliveryDate?: unknown;
  terms?: unknown;
  items?: SiteQuoteItem[];
};

export type SiteOutputCatalog = {
  series: readonly { id: string; shortName: string; mechType: string }[];
  glass: readonly { id: string; short: string }[];
  glassColors: readonly { id: string }[];
  aluminumColors: readonly { id: string }[];
};

const DEFAULT_CATALOG: SiteOutputCatalog = {
  series: [],
  glass: [
    { id: "8mm", short: "8mm Cam Temper+Rodaj" }, { id: "10mm", short: "10mm Cam Temper+Rodaj" },
    { id: "4+12+4", short: "4+12+4 Cam Temper+Rodaj" }, { id: "4+22+4", short: "4+22+4 Cam Temper+Rodaj" },
    { id: "4+16+4", short: "4+16+4 Konfor Isıcam" },
  ],
  glassColors: ["Şeffaf", "Füme", "Şeffaf+Füme", "Füme+Şeffaf", "Füme+Füme", "Bronz", "Mavi", "Yeşil", "Buzlu"].map(id => ({ id })),
  aluminumColors: ["Antrasit Gri", "Siyah", "Bronz", "Eloksal Gümüş", "RAL 9016 Beyaz", "Ahşap Desen"].map(id => ({ id })),
};

const monetaryText = /[₺$€£¥]|\b(?:TL|TRY|USD|EUR|GBP|KDV)\b|\b\d{1,3}(?:\.\d{3})+(?:,\d{2})?\b|\b\d+,\d{2}\b|(?:^|[^\p{L}])(?:fiyat|bedel|peşinat|pesinat|ödeme|odeme|ücret|ucret|maliyet|bakiye|iskonto|tutar|toplam|lira|kuruş|kurus|kapora|tahsilat|borç|borc|k[âa]r|price|cost|payment|discount|deposit|balance|fee|profit)(?=$|[^\p{L}])/iu;
export function containsPriceLeak(text: string): boolean {
  return monetaryText.test(String(text || "").replace(/Fiyat bilgisi içermez[.;]?/gi, ""));
}

/** The contact and order fields are operational necessities. Reject obvious monetary
 * content there as well, and never use this function to pass through commercial notes. */
export function siteIdentity(value: unknown, fallback = "-"): string {
  const text = String(value ?? "").trim();
  return text && !monetaryText.test(text) ? text : fallback;
}

const mechanicNames: Record<string, string> = {
  katlanir: "Katlanır sistem", giyotin: "Giyotin sistem", surme: "Sürme sistem", isicamli: "Isıcamlı sistem",
};
const measure = (value: unknown) => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
const day = (value: unknown) => /^(?:\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.\d{4})$/.test(String(value || "")) ? String(value) : "";
const known = (values: readonly { id: string }[], value: unknown) => values.find(v => v.id === value)?.id || "Teyit gerekli";
const safePhone = (value: unknown) => {
  if (!/^[+0-9 ()-]+$/.test(String(value ?? "").trim())) return "-";
  const phone = normalizePhone(value);
  return phone.kind === "tr" || phone.kind === "international" ? phone.display : "-";
};

/** Construct a new record rather than copying raw quote properties. Use trusted
 * catalog labels; arbitrary notes and user-entered facade/system labels are not
 * part of a site sheet. A custom hole detail becomes an explicit review marker. */
export function projectSiteQuote(quote: SiteQuote, catalog: SiteOutputCatalog = DEFAULT_CATALOG) {
  const order = String(quote.orderCode ?? "").trim();
  return {
    orderCode: /^[\p{L}\p{N}._-]{1,64}$/u.test(order) && !containsPriceLeak(order) ? order : "—",
    customerName: siteIdentity(quote.customerName),
    customerPhone: safePhone(quote.customerPhone),
    customerAddress: siteIdentity(quote.customerAddress),
    projectTitle: "Şantiye / montaj",
    date: day(quote.date),
    deliveryDate: day(quote.deliveryDate),
    items: (Array.isArray(quote.items) ? quote.items : []).map((item, index) => {
      const series = catalog.series.find(v => v.id === item.seriesId);
      const mechType = series?.mechType || (Object.hasOwn(mechanicNames, String(item.mechType)) ? String(item.mechType) : "");
      const glass = catalog.glass.find(v => v.id === item.glassType);
      const hole = String(item.holeNote || item.hole || "").trim();
      // A short controlled vocabulary preserves common non-commercial hole types.
      // Custom descriptions must be confirmed separately, not copied into the document.
      const holeNote = ["Menfez", "Kol deliği", "Kilit deliği"].includes(hole) ? hole : hole ? "Özel delik detayı — ölçüyü teyit edin" : "";
      return {
        id: "site-item-" + index,
        facadeName: "Cephe " + (index + 1),
        seriesId: series?.id || "",
        seriesName: series?.shortName || mechanicNames[mechType] || "Sistem teyidi gerekli",
        mechType,
        widthCm: measure(item.widthCm), heightCm: measure(item.heightCm),
        quantity: measure(item.quantity), panels: measure(item.panels),
        openingDirection: normalizeOpeningDirection(mechType, item.openingDirection),
        angleDeg: Number.isFinite(Number(item.angleDeg)) ? Number(item.angleDeg) : 0,
        motorized: item.motorized === true,
        glassType: glass?.id || "Teyit gerekli",
        glassShortLabel: glass?.short || "Cam tipi teyit gerekli",
        glassColor: known(catalog.glassColors, item.glassColor),
        aluminumColor: known(catalog.aluminumColors, item.aluminumColor),
        holeNote,
        // Reference keys are not displayed. Retain only safe canonical IDs.
        glassReferenceId: /^[a-z0-9+_-]+$/i.test(String(item.glassReferenceId || "")) ? String(item.glassReferenceId) : undefined,
      };
    }),
  };
}

export function formatSiteQuoteWhatsApp(quote: SiteQuote, companyName: string, catalog: SiteOutputCatalog = DEFAULT_CATALOG): string {
  const work = projectSiteQuote(quote, catalog);
  const lines = [
    `*${siteIdentity(companyName, "Cametrik")} — ŞANTİYE / ÜRETİM ÇIKTISI (${work.orderCode})*`,
    `Müşteri: ${work.customerName}`, `Telefon: ${work.customerPhone}`, `Adres: ${work.customerAddress}`,
    work.deliveryDate ? `Teslim / Montaj: ${work.deliveryDate}` : "",
    "", "*ÖLÇÜLER*",
    ...work.items.map((item, index) => {
      const w = Math.round(item.widthCm * 10), h = Math.round(item.heightCm * 10);
      return `${index + 1}. ${item.facadeName}: ${w}×${h} mm × ${item.quantity} adet • ${item.panels} cam • ${item.glassColor} ${item.glassShortLabel}${item.holeNote ? " • Delik: " + item.holeNote : ""}`;
    }),
    "", "Bu çıktı üretim ve montaj içindir. Fiyat bilgisi içermez; özel notları ve ölçüleri ayrıca teyit edin.",
  ];
  return lines.filter((line, index, arr) => line !== "" || arr[index - 1] !== "").join("\n");
}

export function formatCustomerQuoteWhatsApp(quote: SiteQuote, companyName: string, grandTotal: number, vatIncluded: boolean, totalArea: number): string {
  const items = Array.isArray(quote.items) ? quote.items : [];
  return [
    `*${companyName} — FİYAT TEKLİFİ (${String(quote.orderCode || "")})*`,
    `Sayın *${String(quote.customerName || "Müşteri")}*,`,
    `Proje: ${String(quote.projectTitle || "")}`,
    ...items.map((item, index) => `${index + 1}. ${item.facadeName}: ${Number(item.widthCm) * 10}×${Number(item.heightCm) * 10} mm, ${item.panels} Cam, ${item.quantity} Adet)`),
    `Toplam Alan: *${Number(totalArea || 0).toFixed(2)} m²*`,
    `Genel Toplam (${vatIncluded ? "KDV Dahil" : "KDV Hariç"}): *₺${Number(grandTotal || 0).toLocaleString("tr-TR")}*`,
  ].join("\n");
}

export function customerWhatsAppHref(phone: unknown, text: string): string {
  return whatsappHref(phone, text);
}

/** The technician is not necessarily the customer. Open WhatsApp's recipient
 * chooser; never silently address this document to the quote contact. */
export function siteWhatsAppHref(quote: SiteQuote, companyName: string, catalog: SiteOutputCatalog = DEFAULT_CATALOG): string {
  return whatsappHref("", formatSiteQuoteWhatsApp(quote, companyName, catalog));
}
