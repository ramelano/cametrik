// Dışa aktarma: Excel (.xlsx), CSV ve yazdırılabilir belgeler (cari ekstre, tablo raporları, tahsilat makbuzu → PDF olarak kaydedilir).
import { buildXlsx, downloadBytes, toCsv, XLSX_MIME, type Cell } from "../lib/xlsx";
import type { StatementRow } from "./model";
import { documentPalette, documentLogoSource, DOCUMENT_FONT, DOCUMENT_LOGO_SLOT } from "../lib/document-style";
import { firmInitials } from "../lib/brand";

export const safeName = (s: string) => String(s || "rapor").toLocaleLowerCase("tr").replace(/[^a-z0-9ğüşöçı]+/gi, "-").replace(/^-|-$/g, "").slice(0, 60) || "rapor";
export function exportExcel(name: string, sheets: Array<{ name: string; rows: Cell[][]; moneyCols?: number[] }>) {
  downloadBytes(safeName(name) + ".xlsx", buildXlsx(sheets), XLSX_MIME);
}
export function exportCsv(name: string, rows: Cell[][]) {
  downloadBytes(safeName(name) + ".csv", toCsv(rows), "text/csv;charset=utf-8");
}
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const money = (n: number) => (Number(n) || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺";
const d = (iso: string) => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "." + m[2] + "." + m[1] : ""; };

/** The same document identity/palette as quote, glass order and production forms. */
type DocumentCompany = { companyName:string; companyLine?:string; companyOwner?:string; logoUrl?:string|null; brandColor?:string|null };
export type PrintCompany = { name:string; line?:string; owner?:string; logoUrl?:string|null; brandColor?:string|null };
export function printCompanyFields(company:PrintCompany):DocumentCompany {
  return {companyName:company.name,companyLine:company.line,companyOwner:company.owner,logoUrl:company.logoUrl,brandColor:company.brandColor};
}
function printableHeader(company:DocumentCompany,title:string,subtitle?:string,code?:string) {
  const logo=documentLogoSource(company.logoUrl);
  const initials=esc(firmInitials(company.companyName));
  const artwork=logo?'<img src="'+esc(logo)+'" alt="" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="doc-monogram" hidden>'+initials+'</span>':'<span class="doc-monogram">'+initials+'</span>';
  return '<header class="doc-antet"><div class="doc-company"><h1>'+esc(company.companyName)+'</h1>'+
    (company.companyOwner?'<div class="doc-owner">'+esc(company.companyOwner)+'</div>':'')+
    (company.companyLine?'<div class="muted">'+esc(company.companyLine)+'</div>':'')+
    '</div><div class="doc-center"><h2>'+esc(title.toLocaleUpperCase("tr"))+'</h2>'+
    (subtitle?'<div class="muted doc-date">'+esc(subtitle)+'</div>':'')+
    (code?'<span class="doc-code">'+esc(code)+'</span>':'')+
    '</div><div class="doc-logo" aria-hidden="true">'+artwork+'</div></header>';
}
function sectionBand(label:string) { return '<div class="doc-band">'+esc(label)+'</div>'; }
function documentFooter(company:DocumentCompany,note:string) {
  return '<footer class="doc-footer"><div class="doc-footer-note">'+note+'</div><div class="doc-brandline">'+esc(company.companyName)+' • Cametrik Cam Balkon Yazılımı</div></footer>';
}
function printDocument(company:DocumentCompany,title:string,body:string,wide=false) {
  const c=documentPalette(company.brandColor);
  // Fixed A4 paper size; portrait is the default. Wide multi-column reports
  // retain the same antet and typography in A4 landscape for readable columns.
  return '<!doctype html><html lang=tr><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>'+
    ':root{--doc-ink:'+c.ink+';--doc-muted:'+c.muted+';--doc-accent:'+c.accent+';--doc-band:'+c.band+';--doc-band-ink:'+c.bandText+';--doc-soft:'+c.soft+';--doc-line:'+c.line+';--doc-header:'+c.header+';--doc-rule:'+c.rule+';--doc-code-bg:'+c.codeBg+';--doc-code-line:'+c.codeLine+';--doc-code-ink:'+c.codeText+';--doc-logo-bg:'+c.logoBg+';--doc-logo-ink:'+c.logoText+';}'+
    '@page{size:A4 '+(wide?'landscape':'portrait')+';margin:12mm}*{box-sizing:border-box}body{font:12px/1.5 '+DOCUMENT_FONT+';color:var(--doc-ink);background:#fff;margin:24px auto;max-width:'+ (wide?'273mm':'186mm') +';width:calc(100% - 32px);font-variant-numeric:tabular-nums;print-color-adjust:exact;-webkit-print-color-adjust:exact}'+
    '.doc-antet{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr) minmax(0,1fr);align-items:start;gap:12px;border-bottom:2px solid var(--doc-rule);padding-bottom:10px;margin-bottom:16px;break-inside:avoid}.doc-company,.doc-center{min-width:0;overflow-wrap:anywhere}.doc-company h1{font-size:17px;font-weight:800;letter-spacing:-.02em;line-height:1.2;text-transform:uppercase;margin:0 0 3px}.doc-owner{font-weight:700;text-transform:uppercase;font-size:11px}.doc-center{text-align:center}.doc-center h2{font-size:18px;line-height:1.18;font-weight:800;letter-spacing:.035em;margin:0 0 3px}.doc-date{font-size:11px;font-weight:700}.doc-code{display:inline-block;max-width:100%;overflow-wrap:anywhere;border-radius:999px;background:var(--doc-code-bg);color:var(--doc-code-ink);border:1px solid var(--doc-code-line);padding:2px 12px;margin-top:4px;font-size:11px;font-weight:800}.muted{color:var(--doc-muted);font-size:10px}.doc-logo{width:'+DOCUMENT_LOGO_SLOT.width+'px;height:'+DOCUMENT_LOGO_SLOT.height+'px;display:grid;place-items:center;justify-self:end;border-radius:8px;max-width:100%}.doc-logo img{display:block;width:100%;height:100%;max-width:'+DOCUMENT_LOGO_SLOT.width+'px;max-height:'+DOCUMENT_LOGO_SLOT.height+'px;object-fit:scale-down}.doc-logo [hidden]{display:none!important}.doc-monogram{display:grid;place-items:center;width:56px;height:56px;border:1px solid var(--doc-line);border-radius:8px;background:var(--doc-logo-bg);color:var(--doc-logo-ink);font-size:22px;font-weight:800}'+
    '.doc-band{text-align:center;background:var(--doc-band);color:var(--doc-band-ink);border:1px solid var(--doc-line);border-bottom:0;border-radius:5px 5px 0 0;padding:6px 10px;font-size:11px;font-weight:800;letter-spacing:.065em;break-after:avoid}table{width:100%;border-collapse:collapse;table-layout:fixed;border:1px solid var(--doc-line);margin:0 0 12px}thead{display:table-header-group}th,td{padding:6px 5px;border:1px solid var(--doc-line);text-align:left;vertical-align:top;overflow-wrap:anywhere;word-break:break-word}th{background:var(--doc-header);font-size:10.5px;font-weight:800;line-height:1.25;text-transform:uppercase;letter-spacing:.025em}td small{display:block;color:var(--doc-muted);font-size:10px}tbody tr:nth-child(even){background:var(--doc-soft)}.n{text-align:right;white-space:normal}.sum{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 16px;break-inside:avoid}.sum div{flex:1 1 112px;border:1px solid var(--doc-line);border-radius:5px;background:var(--doc-soft);padding:8px 10px;color:var(--doc-muted);font-size:11px;overflow-wrap:anywhere}.sum b{display:block;color:var(--doc-ink);font-size:14px;line-height:1.3;font-weight:800}'+
    '.doc-footer{margin-top:16px;font-size:10px;color:var(--doc-muted);break-inside:avoid}.doc-brandline{margin-top:12px;padding-top:7px;border-top:1px solid var(--doc-rule);font-size:9px;color:var(--doc-muted)}.bar{position:sticky;top:0;background:#fff;padding:0 0 12px;text-align:right}.bar button{font:inherit;padding:8px 14px;border-radius:8px;border:1px solid var(--doc-line);background:var(--doc-accent);color:#fff;font-weight:700}'+
    'dl{display:grid;grid-template-columns:minmax(110px,30%) minmax(0,1fr);gap:0;margin:0 0 14px;border:1px solid var(--doc-line);border-top:0}dt,dd{padding:8px 10px;border-bottom:1px solid var(--doc-line);overflow-wrap:anywhere}dt{color:var(--doc-muted);background:var(--doc-header);font-weight:700}dd{margin:0;font-weight:600}.amt{font-size:20px;color:var(--doc-code-ink);font-weight:800;background:var(--doc-soft)}.sign{display:grid;grid-template-columns:1fr 1fr;margin-top:28px;gap:12px;break-inside:avoid}.sign div{border:1px solid var(--doc-line);border-radius:5px;padding:10px;min-height:62px;text-align:center;color:var(--doc-muted);font-size:11px}'+
    '@media screen and (max-width:540px){body{width:calc(100% - 16px);margin:12px auto;font-size:11px}.doc-antet{gap:6px}.doc-company h1,.doc-center h2{font-size:13px}.doc-logo{width:72px;height:48px}.doc-logo img{max-width:72px;max-height:48px}.doc-monogram{width:42px;height:42px;font-size:17px}th,td{padding:4px 2px}th{font-size:9px}.sum div{min-width:90px}}@media print{.bar{display:none}body{width:auto;max-width:none;margin:0}tr{break-inside:avoid;page-break-inside:avoid}}'+
    '</style></head><body><div class="bar"><button onclick="window.print()">Yazdır / PDF olarak kaydet</button></div>'+body+'</body></html>';
}

export type StatementDoc = DocumentCompany & { customerName: string; from?: string; to?: string; opening: number; rows: StatementRow[]; debit: number; credit: number; closing: number; printedAt: string };
export function statementHtml(doc: StatementDoc) {
  const period = doc.from || doc.to ? (doc.from ? d(doc.from) : "Başlangıç") + " – " + (doc.to ? d(doc.to) : "Bugün") : "Tüm hareketler";
  const rows = doc.rows.map((r) => "<tr><td>" + esc(d(r.date)) + "</td><td>" + esc(r.description) + (r.ref ? "<small>" + esc(r.ref) + "</small>" : "") + "</td><td>" + esc(r.method) + "</td><td class=n>" + (r.debit ? money(r.debit) : "") + "</td><td class=n>" + (r.credit ? money(r.credit) : "") + "</td><td class=n>" + money(r.balance) + "</td></tr>").join("");
  return printDocument(doc,"Cari Ekstre - "+doc.customerName,
    printableHeader(doc,"CARİ HESAP EKSTRESİ",period)+
    '<div><b>Müşteri:</b> '+esc(doc.customerName)+'</div><div class="sum"><div>Devreden<b>'+money(doc.opening)+'</b></div><div>Borç (iş tutarı)<b>'+money(doc.debit)+'</b></div><div>Alacak (ödeme)<b>'+money(doc.credit)+'</b></div><div>Kalan bakiye<b>'+money(doc.closing)+'</b></div></div>'+
    sectionBand("HESAP HAREKETLERİ")+'<table><thead><tr><th>Tarih</th><th>Açıklama</th><th>Ödeme şekli</th><th class=n>Borç</th><th class=n>Alacak</th><th class=n>Bakiye</th></tr></thead><tbody>'+(rows||'<tr><td colspan=6 class=muted>Bu dönemde hareket yok.</td></tr>')+'</tbody></table>'+
    documentFooter(doc,"Pozitif bakiye müşterinin kalan borcunu gösterir. Tutarlar KDV dahildir. Düzenlenme: "+esc(doc.printedAt)));
}
/** Yeni pencerede açar (iPhone'da Paylaş → Yazdır → PDF). Engellenirse HTML dosyası indirilir. */
export function openStatement(doc: StatementDoc) {
  const html = statementHtml(doc);
  const win = window.open("", "_blank");
  if (win && win.document) { win.document.open(); win.document.write(html); win.document.close(); return true; }
  downloadBytes(safeName("cari-ekstre-" + doc.customerName) + ".html", html, "text/html;charset=utf-8");
  return false;
}

// ------------------------------ Genel tablo PDF'i (yazdır → PDF olarak kaydet) ------------------------------
export type TableDoc = DocumentCompany & { title: string; subtitle?: string; header: string[]; rows: Cell[][]; moneyCols?: number[]; summary?: Array<[string, string]>; note?: string; taxBasis?: string };
export function tableHtml(doc: TableDoc) {
  const money2 = new Set(doc.moneyCols || []);
  const cell = (v: Cell, i: number) => {
    if (typeof v === "number" && Number.isFinite(v)) return "<td class=n>" + (money2.has(i) ? money(v) : v.toLocaleString("tr-TR")) + "</td>";
    return "<td>" + esc(v ?? "") + "</td>";
  };
  const head = doc.header.map((h, i) => "<th" + (money2.has(i) ? " class=n" : "") + ">" + esc(h) + "</th>").join("");
  const body = doc.rows.map((r) => "<tr>" + doc.header.map((_, i) => cell(r[i], i)).join("") + "</tr>").join("");
  const summary = doc.summary && doc.summary.length ? "<div class=sum>" + doc.summary.map(([k, v]) => "<div>" + esc(k) + "<b>" + esc(v) + "</b></div>").join("") + "</div>" : "";
  return printDocument(doc,doc.title,printableHeader(doc,doc.title,doc.subtitle)+summary+
    sectionBand("RAPOR DETAYI")+'<table><thead><tr>'+head+'</tr></thead><tbody>'+(body||'<tr><td colspan="'+Math.max(1,doc.header.length)+'" class=muted>Kayıt yok.</td></tr>')+'</tbody></table>'+
    documentFooter(doc,(doc.note?esc(doc.note)+" • ":"")+esc(doc.taxBasis||"Tutarlar KDV dahildir.")+" Düzenlenme: "+esc(new Date().toLocaleString("tr-TR",{timeZone:"Europe/Istanbul"}))),doc.header.length>=10);
}
export function openHtml(name: string, html: string) {
  const win = window.open("", "_blank");
  if (win && win.document) { win.document.open(); win.document.write(html); win.document.close(); return true; }
  downloadBytes(safeName(name) + ".html", html, "text/html;charset=utf-8");
  return false;
}
export function openTablePdf(name: string, doc: TableDoc) { return openHtml(name, tableHtml(doc)); }

// ------------------------------ Tahsilat makbuzu ------------------------------
export type ReceiptDoc = DocumentCompany & { documentNo: string; date: string; payer: string; amount: number; method: string; description: string; jobRef?: string };
const ONES = ["", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz"];
const TENS = ["", "on", "yirmi", "otuz", "kırk", "elli", "altmış", "yetmiş", "seksen", "doksan"];
function under1000(n: number) { const h = Math.floor(n / 100); const t = Math.floor((n % 100) / 10); const o = n % 10; return (h ? (h > 1 ? ONES[h] : "") + "yüz" : "") + TENS[t] + ONES[o]; }
/** 1250.5 → "Yalnız Binikiyüzelli TL elli Kr" (makbuzlarda yazıyla tutar; rakamlar bitişik yazılır). */
export function amountInWords(value: number) {
  const n = Math.round((Number(value) || 0) * 100); const lira = Math.floor(n / 100); const kurus = n % 100;
  const groups = [["", 1], ["bin", 1e3], ["milyon", 1e6], ["milyar", 1e9]] as const;
  let rest = lira; let words = "";
  for (let i = groups.length - 1; i >= 0; i -= 1) { const size = groups[i][1]; const part = Math.floor(rest / size); rest %= size; if (!part) continue; words += (i === 1 && part === 1 ? "" : under1000(part)) + groups[i][0]; }
  const main = words || "sıfır";
  return "Yalnız " + main.charAt(0).toLocaleUpperCase("tr") + main.slice(1) + " TL" + (kurus ? " " + under1000(kurus) + " Kr" : "");
}
export function receiptHtml(doc: ReceiptDoc) {
  return printDocument(doc,"Tahsilat Makbuzu "+doc.documentNo,printableHeader(doc,"TAHSİLAT MAKBUZU",d(doc.date),doc.documentNo||"—")+
    sectionBand("TAHSİLAT BİLGİLERİ")+'<dl><dt>Ödemeyi yapan</dt><dd>'+esc(doc.payer||"—")+'</dd><dt>Tutar</dt><dd class=amt>'+money(doc.amount)+'</dd><dt>Yazıyla</dt><dd>'+esc(amountInWords(doc.amount))+'</dd><dt>Ödeme şekli</dt><dd>'+esc(doc.method)+'</dd>'+(doc.jobRef?'<dt>İş / teklif</dt><dd>'+esc(doc.jobRef)+'</dd>':'')+'<dt>Açıklama</dt><dd>'+esc(doc.description||"—")+'</dd></dl>'+
    '<div class=sign><div>Teslim eden</div><div>Teslim alan (kaşe / imza)</div></div>'+
    documentFooter(doc,"Bu belge mali değeri olan fatura yerine geçmez; tahsilatın alındığını gösterir."));
}

