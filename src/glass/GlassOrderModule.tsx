import { glassPaymentAccountId, glassPaymentAccountNote } from "../lib/glass-finance";
import { isLocked, type FinanceAccount } from "../finance/model";
import { parseMoneyEntry, Sheet } from "../finance/ui";
import { glassLineFieldErrors } from "../lib/form-validation";
import { glassOrderCatalogRate } from "../lib/glass-order-catalog";
import type { GioSafePriceCatalog } from "../lib/giosafe-price-catalog";
import { GlassMeasurementGuide } from "../components/GlassMeasurementGuide";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Download, MessageCircle, Plus, Printer, Share2, Trash2 } from "lucide-react";
import {
  GLASS_COLORS,
  GLASS_FEATURES,
  GLASS_ORDER_STATUS_LABELS,
  GLASS_PAYMENT_STATUS_LABELS,
  applyQuoteToGlassOrder,
  calcGlassOrderCost,
  compactTl,
  duplicateGlassOrder,
  distinctSupplierPrices,
  updateSupplierPriceGroup,
  supplierPriceProblem,
  glassOrderMutationProblem,
  resetDraftPriceOnSpecificationChange,
  glassPaymentProblem,
  emptyGlassLine,
  formatTl,
  glassSupplierOrderReady,
  glassOrderReviewFingerprint,
  glassOrderCurrentMeasurementsVerified,
  glassLineReviewReady,
  reviewGlassLine,
  reviewGlassDocumentLine,
  rawGlassAreaM2,
  quoteGlassSourceFingerprint,
  quoteGlassEstimates,
  glassLinesAreBlank,
  jobGlassProfit,
  hasRecordedGlassCost,
  lineM2,
  nextGlassOrderCode,
  normalizeGlassOrder,
  orderBalance,
  parseBulkMeasures,
  summarizeGlassLines,
  supplierPayableTotal,
  type GlassOrder,
  type GlassOrderPayment,
  type GlassOrderStatus,
  type GlassSupplierPrice,
  type QuoteGlassItem,
} from "../lib/glass-order";
import type { WorkshopSettings } from "../lib/workshop-settings";
import { persistPhone } from "../lib/phone";
import { canSharePreparedFile, deliverPreparedFileToWhatsApp, WHATSAPP_RECIPIENT_URL, MANUAL_PDF_ATTACHMENT, whatsappDeliveryStatus, pdfShareDevice, manualPdfShareGuide, allowWhatsAppWebFallback, type PreparedDeliveryResult, type WhatsAppDeliveryResult } from "../lib/prepared-file-share";
import { downloadPdfFile } from "../lib/glass-order-pdf";

type CustomerLike = { id: string; name: string; phone?: string; address?: string; addresses?: string[] };
type QuoteLike = { id: string; orderCode?: string; customerName?: string; customerPhone?: string; customerAddress?: string; projectTitle?: string; status?: string; items?: QuoteGlassItem[]; salePrice?: number; saleExVat?: number };

type Props = {
  companyName: string;
  companyEmail?: string;
  companyPhone?: string;
  contactName?: string;
  logoUrl?: string;
  brandColor?: string;
  companyAddress?: string;
  customers: CustomerLike[];
  quotes: QuoteLike[];
  prices: GlassSupplierPrice[];
  catalog?: GioSafePriceCatalog | null;
  orders: GlassOrder[];
  payments: GlassOrderPayment[];
  workshop: WorkshopSettings;
  cloudHint: string;
  openOrderId?: string | null;
  onOpenOrderConsumed?: () => void;
  onPrices: (next: GlassSupplierPrice[]) => void;
  onOrders: (next: GlassOrder[]) => void;
  onPayments: (next: GlassOrderPayment[]) => void;
  onCommitPayment?: (payment: GlassOrderPayment) => Promise<boolean>;
  onCommitOrder?: (order: GlassOrder) => Promise<boolean>;
  showToast: (msg: string) => void;
  accounts: FinanceAccount[];
  today: string;
  lockedUntil: string;
  confirm: (options: {title: string; message: string; confirmLabel: string; onConfirm: () => void}) => void;
};

const inputClass = "w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white";

function newOrder(existing: GlassOrder[], workshop: WorkshopSettings): GlassOrder {
  const now = new Date().toISOString();
  return normalizeGlassOrder({
    id: crypto.randomUUID(),
    orderCode: nextGlassOrderCode(existing),
    vatEnabled: workshop.vatOnGlass,
    vatRate: workshop.vatRate,
    createdAt: now,
    updatedAt: now,
    lines: [emptyGlassLine({ id: crypto.randomUUID() })],
  });
}

export function GlassOrderModule({ companyName, companyEmail, companyPhone, contactName, logoUrl, brandColor, companyAddress, customers, quotes, prices, catalog, orders, payments, workshop, cloudHint, openOrderId, onOpenOrderConsumed, onPrices, onOrders, onPayments, onCommitPayment, onCommitOrder, showToast, accounts, today, lockedUntil, confirm }: Props) {
  const liveOrders = orders.filter((row) => !row.isDeleted);
  const livePrices = distinctSupplierPrices(prices);
  const [view, setView] = useState<"orders" | "prices" | "debt">("orders");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [debtTab, setDebtTab] = useState<"pending" | "issued">("issued");
  const [priceDraft, setPriceDraft] = useState<GlassSupplierPrice | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [inkSaver, setInkSaver] = useState(workshop.pdfGlassWhite);
  const [includeSupplierCost, setIncludeSupplierCost] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [preparedPdf, setPreparedPdf] = useState<{ key: string; file: File } | null>(null);
  const [sharingBusy, setSharingBusy] = useState(false);
  const [nativeFailedKey,setNativeFailedKey]=useState("");
  const [pdfDelivery, setPdfDelivery] = useState<{key:string;result:PreparedDeliveryResult|WhatsAppDeliveryResult}|null>(null);
  const [search, setSearch] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payOrderId, setPayOrderId] = useState("");
  const [payAccount, setPayAccount] = useState("");
  const [payAttempt, setPayAttempt] = useState(false);
  const [commitBusy, setCommitBusy] = useState(false);
  const editing = liveOrders.find((row) => row.id === editingId) || null;
  const measurementsVerified = (order: GlassOrder) => glassOrderCurrentMeasurementsVerified(order, quotes.find(q=>q.id===order.quoteId), workshop.cutAllowanceMm);
  const canFinalize = (order: GlassOrder) => measurementsVerified(order);
  const canPreview = (order: GlassOrder) => glassSupplierOrderReady(order);
  const latestReview = useRef({orders,canFinalize,editingId});
  latestReview.current = {orders,canFinalize,editingId};
  useEffect(() => {
    if (editingId && (view === "orders" || view === "debt")) {
      document.getElementById("glass-order-editor")?.scrollIntoView({ block: "start", behavior: "auto" });
    }
  }, [editingId, view]);
  const payable = supplierPayableTotal(liveOrders, livePrices, payments);
  const pendingOrders = liveOrders.filter(order => order.orderStatus === "draft");
  const issuedOrders = liveOrders.filter(order => order.orderStatus !== "draft");
  const unresolvedIssued = issuedOrders.filter(order => !hasRecordedGlassCost(order, livePrices)).length;
  const openDebtReview = (id: string) => { setView("debt"); setEditingId(id); };
  const switchView = (next: "orders" | "prices" | "debt") => {
    setEditingId(null); setView(next); setPayOrderId(""); setPriceDraft(null);
    if (next === "debt") setDebtTab(pendingOrders.length ? "pending" : "issued");
  };
  const startPrice = () => setPriceDraft({ id: crypto.randomUUID(), specKey: "", label: "Yeni cam", glassColor: "Şeffaf", glassFeature: "8mm Temperli", pricePerM2: 0, updatedAt: new Date().toISOString() });
  const savePrice = () => {
    if (!priceDraft) return;
    const row = {...priceDraft, updatedAt: new Date().toISOString()};
    onPrices(updateSupplierPriceGroup(prices, row));
    setPriceDraft(null);
  };

  useEffect(() => {
    if (!openOrderId) return;
    setView("orders");
    setEditingId(openOrderId);
    onOpenOrderConsumed?.();
  }, [openOrderId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr");
    return liveOrders.filter((order) => !q || `${order.orderCode} ${order.customerName} ${order.projectTitle} ${order.jobName} ${order.quoteCode}`.toLocaleLowerCase("tr").includes(q));
  }, [liveOrders, search]);

  const saveOrder = (order: GlassOrder, intent: "normal" | "return" | "legacy-price" = "normal") => {
    const previous = orders.find(row => row.id === order.id);
    if (previous) {
      const problem = glassOrderMutationProblem(previous, order, payments, intent);
      if (problem) { showToast(problem); return false; }
      order = resetDraftPriceOnSpecificationChange(previous, order);
      if (previous.orderStatus === "draft" && order.orderStatus !== "draft" && !canFinalize(previous)) { showToast("Önce üretim ölçülerini onaylayın."); return false; }
    }
    const next = { ...order, updatedAt: new Date().toISOString() };
    onOrders(orders.some((row) => row.id === next.id) ? orders.map((row) => row.id === next.id ? next : row) : [next, ...orders]);
    return true;
  };
  const commitOrder = async (order: GlassOrder, intent: "normal" | "return" | "legacy-price" = "normal") => {
    if (commitBusy) return false;
    const previous = orders.find(row => row.id === order.id);
    if (previous) {
      const problem = glassOrderMutationProblem(previous, order, payments, intent);
      if (problem) { showToast(problem); return false; }
      if (previous.orderStatus === "draft" && order.orderStatus !== "draft" && !canFinalize(previous)) { showToast("Önce üretim ölçülerini onaylayın."); return false; }
    }
    if (!onCommitOrder) return saveOrder(order, intent);
    setCommitBusy(true);
    try {
      const ok = await onCommitOrder({ ...order, updatedAt: new Date().toISOString() });
      if (!ok) showToast("Sipariş bulutta doğrulanamadı. Durumu değiştirmeden eşitleyin ve kontrol edin.");
      return ok;
    } finally { setCommitBusy(false); }
  };
  const commitPayment = async (payment: GlassOrderPayment) => {
    if (commitBusy) return false;
    if (!payment.isDeleted) {
      const order = orders.find(row => row.id === payment.orderId);
      const problem = order ? glassPaymentProblem(order, payment, payments) : "Sipariş bulunamadı.";
      if (problem) { showToast(problem); return false; }
    }
    if (!onCommitPayment) {
      onPayments(payments.some(row => row.id === payment.id) ? payments.map(row => row.id === payment.id ? payment : row) : [payment, ...payments]);
      return true;
    }
    setCommitBusy(true);
    try {
      const ok = await onCommitPayment(payment);
      if (!ok) showToast("Ödeme bulutta doğrulanmadı. Kasa ve borç değiştirilmedi; yeniden kayıt yapmadan önce eşitleyin.");
      return ok;
    } finally { setCommitBusy(false); }
  };

  const markOrdered = (order: GlassOrder) => {
    if (!canFinalize(order)) { showToast("Önce gerçek üretim ölçülerini satır satır doğrulayın."); return; }
    const cost = calcGlassOrderCost(order, livePrices);
    const needsExplicitPrice = supplierPriceProblem(order, livePrices) !== null;
    if (needsExplicitPrice || !(cost.unitPrice > 0) || !(cost.payable > 0)) {
      showToast("Camcıya ödenecek gerçek birim m² fiyatını girin; fiyat tahmini ile borç oluşturulmaz.");
      const field = document.getElementById("glass-unit-price");
      field?.scrollIntoView({block:"center",behavior:"smooth"}); field?.focus({preventScroll:true});
      field?.setAttribute("aria-invalid","true");
      return;
    }
    confirm({title:"Cam siparişi verildi mi?", message: formatTl(cost.payable) + " camcı borcu ana ekrana ve ön muhasebe özetine yansıyacak. Kasadan para çıkmayacak. Yalnızca siparişi gerçekten verdiyseniz onaylayın.", confirmLabel:"Sipariş verildi", onConfirm:()=>{
      const latest = latestReview.current.orders.find(row=>row.id===order.id);
      if (!latest || latestReview.current.editingId!==order.id || !latestReview.current.canFinalize(latest) || JSON.stringify(latest)!==JSON.stringify(order)) {showToast("Sipariş veya bağlı teklif değişti. Ölçü ve fiyatı yeniden kontrol edin.");return;}
      void commitOrder({...order, orderStatus:"ordered", unitPriceOverride:cost.unitPrice, issuedAt:new Date().toISOString()}).then(ok => { if (ok) showToast("Cam siparişi verildi; camcı borcu ana ekran ve muhasebeye işlendi."); });
    }});
  };

  const startNew = () => {
    const order = newOrder(liveOrders, workshop);
    onOrders([order, ...orders]);
    setEditingId(order.id);
    setView("orders");
  };

  const applyPaste = () => {
    if (!editing || editing.orderStatus !== "draft") return;
    const parsed = parseBulkMeasures(pasteText);
    if (!parsed.length) { showToast("Yapıştırılan metinde ölçü bulunamadı."); return; }
    const lines = parsed.map((row) => emptyGlassLine({ id: crypto.randomUUID(), widthMm: row.widthMm, heightMm: row.heightMm, quantity: row.quantity, glassColor: editing.lines[0]?.glassColor, glassFeature: editing.lines[0]?.glassFeature }));
    saveOrder({ ...editing, lines: [...editing.lines.filter((line) => line.widthMm || line.heightMm), ...lines] });
    setPasteOpen(false);
    setPasteText("");
    showToast(parsed.length + " ölçü satırı eklendi.");
  };

  const pdfOptions = { companyName, companyEmail, companyPhone, contactName, logoUrl, brandColor, companyAddress, prices: livePrices, inkSaver, includeSupplierCost };
  const pdfKey = (order: GlassOrder) => JSON.stringify([glassOrderReviewFingerprint(order), order, pdfOptions]);
  const currentPdfKey = editing && canFinalize(editing) ? pdfKey(editing) : "";
  const readyPdf = preparedPdf?.key === currentPdfKey ? preparedPdf.file : null;
  const currentDelivery = pdfDelivery?.key===currentPdfKey ? pdfDelivery.result : null;
  const pdfShareAvailable = Boolean(readyPdf && nativeFailedKey!==currentPdfKey && canSharePreparedFile(typeof navigator!=="undefined"?navigator:null,readyPdf));
  useEffect(() => { if (preparedPdf && preparedPdf.key !== currentPdfKey) setPreparedPdf(null); }, [currentPdfKey, preparedPdf]);
  // Open within the click gesture so Edge/Chrome do not block the window.
  // The dedicated document is outside the application's .no-print ancestor.
  const printNow = async (order: GlassOrder) => {
    if (!canFinalize(order)) { showToast("Önce gerçek üretim ölçülerini satır satır doğrulayın."); return; }
    if (includeSupplierCost && (order.orderStatus === "draft" ? supplierPriceProblem(order, livePrices) : !hasRecordedGlassCost(order,livePrices))) { showToast("Maliyetli belge için önce doğru m² fiyatını girin."); return; }
    const target = window.open("", "_blank");
    if (!target) { showToast("Yazdırma penceresi engellendi. Açılır pencerelere izin verin veya PDF indirin."); return; }
    target.opener = null;
    target.document.title = "Cam siparişi hazırlanıyor";
    target.document.body.textContent = "Cam siparişi hazırlanıyor…";
    setPdfBusy(true);
    try {
      const { renderGlassOrderJpegPages, showGlassOrderPrintPreview } = await import("../lib/glass-order-pdf");
      const pages = await renderGlassOrderJpegPages(order, pdfOptions);
      const latest=latestReview.current.orders.find(row=>row.id===order.id);
      if (!latest || latestReview.current.editingId!==order.id || !latestReview.current.canFinalize(latest) || JSON.stringify(latest)!==JSON.stringify(order)) { if (!target.closed) target.close();showToast("Sipariş değişti. Ölçüleri yeniden kontrol edip PDF hazırlayın.");return; }
      if (!target.closed) await showGlassOrderPrintPreview(target, pages, order.orderCode);
    } catch {
      if (!target.closed) target.close();
      showToast("Yazdırma ön izlemesi hazırlanamadı. PDF indirmeyi deneyin.");
    } finally { setPdfBusy(false); }
  };
  const buildPdf = async (order: GlassOrder) => {
    if (!canFinalize(order)) throw new Error("Önce cam ölçülerini onaylayın.");
    const { generateGlassOrderPdf } = await import("../lib/glass-order-pdf");
    return generateGlassOrderPdf(order, pdfOptions);
  };

  // PDF generation is asynchronous, but Web Share requires a recent user gesture.
  // Prepare once; the next tap shares the exact file synchronously, or downloads it.
  const preparePdf = async (order: GlassOrder, download=false) => {
    if (!canFinalize(order) || pdfBusy) return;
    if (includeSupplierCost && (order.orderStatus === "draft" ? supplierPriceProblem(order, livePrices) : !hasRecordedGlassCost(order,livePrices))) { showToast("Maliyetli belge için önce doğru m² fiyatını girin."); return; }
    setPdfBusy(true);
    try {
      const pdf = await buildPdf(order);
      const latest=latestReview.current.orders.find(row=>row.id===order.id);
      if(!latest || latestReview.current.editingId!==order.id || !latestReview.current.canFinalize(latest) || JSON.stringify(latest)!==JSON.stringify(order)){showToast("Ölçüler değişti; PDF yeniden hazırlanmalı.");return;}
      setPreparedPdf({ key: pdfKey(order), file: pdf.file });
      setPdfDelivery(null);setNativeFailedKey("");
      if(download){downloadPdfFile(pdf.file);setPdfDelivery({key:pdfKey(order),result:{status:"download-started",native:"skipped"}});showToast(MANUAL_PDF_ATTACHMENT);}
      else showToast("PDF hazır. Paylaşım destekleniyorsa PDF’yi paylaşın; değilse indirip belge olarak ekleyin.");
    } catch {
      showToast("PDF oluşturulamadı. Tekrar deneyin veya Yazdır seçeneğini kullanın.");
    } finally { setPdfBusy(false); }
  };
  const downloadPreliminary = async (order: GlassOrder) => {
    if (!canPreview(order) || pdfBusy) return;
    setPdfBusy(true);
    try {
      const {generateGlassOrderPdf}=await import("../lib/glass-order-pdf");
      const preliminaryOptions={...pdfOptions,includeSupplierCost:false,forcePreliminary:true};
      const pdf=await generateGlassOrderPdf(order, preliminaryOptions);
      const latest=latestReview.current.orders.find(row=>row.id===order.id);
      if(!latest || latestReview.current.editingId!==order.id || JSON.stringify(latest)!==JSON.stringify(order)){showToast("Ölçüler değişti; PDF yeniden hazırlanmalı.");return;}
      downloadPdfFile(pdf.file);
      showToast("Tahmini PDF indirme başlatıldı. Kesim için kullanmayın.");
    } catch { showToast("Kontrol nüshası hazırlanamadı."); }
    finally {setPdfBusy(false);}
  };
  const downloadPdf = (order: GlassOrder) => {
    if (!canFinalize(order)) return;
    if (!readyPdf) { void preparePdf(order, true); return; }
    try {
      downloadPdfFile(readyPdf);
      setPdfDelivery({key:currentPdfKey,result:{status:"download-started",native:"skipped"}});
      showToast(MANUAL_PDF_ATTACHMENT);
    } catch {
      setPdfDelivery({key:currentPdfKey,result:{status:"download-required",native:"skipped"}});
      showToast("İndirme başlatılamadı. PDF hâlâ hazır; tekrar deneyin.");
    }
  };
  const sharePdf = (order: GlassOrder) => {
    if (!canFinalize(order) || sharingBusy) return;
    if (!readyPdf) { void preparePdf(order); return; }
    const file = readyPdf;
    const key=currentPdfKey;
    setSharingBusy(true);
    // On desktops, deliverPreparedFile synchronously downloads in this click.
    // On mobile the exact cached File enters native share without an async build.
    void deliverPreparedFileToWhatsApp(navigator,file,"Cam siparişi PDF",downloadPdfFile,!pdfShareAvailable).then(result=>{
      setPdfDelivery({key,result});
      if(result.status==="native-failed") setNativeFailedKey(key);
      showToast(whatsappDeliveryStatus(result));
    }).finally(()=>setSharingBusy(false));
  };

  return (
    <section className="max-w-[1440px] mx-auto px-3 sm:px-6 py-6 space-y-4">
      <header className="glass-module-header">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold text-white">Cam siparişleri</h1>
          <p className="text-xs text-slate-400 mt-1">{cloudHint}</p>
        </div>
        {view === "orders" && !editing && <button type="button" onClick={startNew} className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950"><Plus className="w-4 h-4" aria-hidden="true" /> Yeni cam siparişi</button>}
        {view === "prices" && !priceDraft && <button type="button" onClick={startPrice} className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950"><Plus className="w-4 h-4" aria-hidden="true" /> Fiyat ekle</button>}
      </header>
      <nav aria-label="Cam siparişi bölümleri" className="glass-module-nav">
        <button type="button" aria-pressed={view === "orders"} onClick={() => switchView("orders")} className={view === "orders" ? "is-active" : ""}>Siparişler</button>
        <button type="button" aria-pressed={view === "prices"} onClick={() => switchView("prices")} className={view === "prices" ? "is-active" : ""}>m² fiyat listesi</button>
        <button type="button" aria-pressed={view === "debt"} onClick={() => switchView("debt")} className={view === "debt" ? "is-active" : ""}>Camcı borç{pendingOrders.length > 0 && <span className="glass-pending-count" aria-label={pendingOrders.length + " onay bekleyen"}>{pendingOrders.length}</span>}</button>
      </nav>

      {view === "prices" && (
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3" aria-label="Camcı alış fiyatları">
          <h2 className="text-base font-bold text-white">Camcı m² alış fiyatları <span className="text-xs text-slate-400 font-normal">· {livePrices.length} kalem</span></h2>
          {priceDraft && <form className="glass-price-editor" onSubmit={e => {e.preventDefault(); savePrice();}}>
            <label>Fiyat adı<input className={inputClass} value={priceDraft.label} onChange={e=>setPriceDraft({...priceDraft,label:e.target.value})}/></label>
            <label>Cam rengi<select className={inputClass} value={priceDraft.glassColor} onChange={e=>setPriceDraft({...priceDraft,glassColor:e.target.value})}>{(GLASS_COLORS.includes(priceDraft.glassColor) ? GLASS_COLORS : [priceDraft.glassColor,...GLASS_COLORS]).map(color=><option key={color}>{color}</option>)}</select></label>
            <label>Cam özelliği<select className={inputClass} value={priceDraft.glassFeature} onChange={e=>setPriceDraft({...priceDraft,glassFeature:e.target.value})}>{(GLASS_FEATURES.includes(priceDraft.glassFeature) ? GLASS_FEATURES : [priceDraft.glassFeature,...GLASS_FEATURES]).map(feature=><option key={feature}>{feature}</option>)}</select></label>
            <label>m² fiyatı (₺)<input className={inputClass} type="number" min="0" step="any" value={priceDraft.pricePerM2} onChange={e=>setPriceDraft({...priceDraft,pricePerM2:Number(e.target.value)||0})}/></label>
            <div className="flex flex-wrap gap-2"><button type="submit" className="rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950">Kaydet</button><button type="button" className="rounded-xl bg-slate-800 px-4 py-3 text-sm font-bold" onClick={()=>setPriceDraft(null)}>Vazgeç</button></div>
          </form>}
          <ul className="glass-price-list">
            {livePrices.map(row=><li key={row.id}>
              <div className="min-w-0"><strong>{row.label}</strong><small>{row.glassColor} · {row.glassFeature}</small></div>
              <strong className="glass-money">{formatTl(row.pricePerM2)} / m²</strong>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold" disabled={!!priceDraft} onClick={()=>setPriceDraft({...row})} aria-label={row.label + " fiyatını düzenle"}>Düzenle</button>
                <button type="button" className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-rose-300" disabled={!!priceDraft} onClick={()=>confirm({title:"Fiyat kaydını sil",message:row.label+" fiyat listesinde artık görünmeyecek. Devam edilsin mi?",confirmLabel:"Fiyatı sil",onConfirm:()=>onPrices(updateSupplierPriceGroup(prices,{...row,isDeleted:true,updatedAt:new Date().toISOString()}))})} aria-label={row.label + " fiyatını sil"}><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
              </div>
            </li>)}
          </ul>
          {!livePrices.length && !priceDraft && <p className="text-sm text-slate-400">Henüz fiyat kaydı yok.</p>}
        </section>
      )}

      {view === "debt" && !editing && (
        <div className="space-y-3">
          <div className="glass-debt-summary"><span>{unresolvedIssued ? "Doğrulanmış açık camcı borcu" : "Açık camcı borcu"}</span><strong className="glass-money">{formatTl(payable)}</strong></div>
          {unresolvedIssued > 0 && <p role="alert" className="ml-field-error">{unresolvedIssued} eski siparişin fiyatı doğrulanmamış; tutarı toplam borca dahil edilmedi.</p>}
          <nav className="glass-module-nav" aria-label="Camcı borç bölümleri">
            <button type="button" className={debtTab === "pending" ? "is-active" : ""} aria-pressed={debtTab === "pending"} onClick={()=>{setDebtTab("pending");setPayOrderId("");}}>Onay bekleyen ({pendingOrders.length})</button>
            <button type="button" className={debtTab === "issued" ? "is-active" : ""} aria-pressed={debtTab === "issued"} onClick={()=>{setDebtTab("issued");setPayOrderId("");}}>Verilen siparişler ({issuedOrders.length})</button>
          </nav>
          {debtTab === "pending" && <section className="glass-pending-panel" aria-label="Onay bekleyen cam siparişleri">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold">Onay bekleyen siparişler</h3>
              <span className="glass-pending-count">{pendingOrders.length}</span>
            </div>
            <p className="text-xs">Taslaklar henüz borç değildir. Camcıya gerçekten verilen siparişi inceleyip onaylayın.</p>
            {pendingOrders.length === 0 && <p className="text-xs">Bekleyen sipariş yok.</p>}
            {pendingOrders.map(order => {
              const cost = calcGlassOrderCost(order, livePrices);
              return <article key={order.id} className="glass-pending-row">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-sky-300">{order.orderCode}</div>
                  <div className="text-sm font-bold">{order.customerName || order.jobName || "Taslak sipariş"}</div>
                  <div className="text-xs text-slate-400">{order.projectTitle || order.quoteCode || "Bağımsız iş"} · {cost.totalQty} adet</div>
                  <div className="text-xs font-bold mt-1">{glassSupplierOrderReady(order) ? "Ölçü onayı gerekli" : "Eksik / hatalı ölçü var"}</div>
                </div>
                <div className="text-right min-w-0"><div className="text-xs text-slate-400">Taslak tutarı</div><div className="glass-money text-sm font-black">{supplierPriceProblem(order, livePrices) ? "Fiyat gerekli" : formatTl(cost.payable)}</div></div>
                <button type="button" className="glass-pending-action rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950" onClick={() => openDebtReview(order.id)}>İncele ve siparişi onayla</button>
              </article>;
            })}
          </section>}
          {debtTab === "issued" && <><h2 className="text-base font-bold px-1">Verilen siparişler ve ödemeler</h2>
          {issuedOrders.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-sm text-slate-400">Sipariş verildi olarak işaretlenen cam işleri burada cari borç olarak görünür.</div>
          ) : issuedOrders.map((order) => {
            const balance = orderBalance(order, livePrices, payments);
            const priceUnknown = !hasRecordedGlassCost(order, livePrices);
            const linkedQuote = quotes.find(q => String(q.id) === String(order.quoteId));
            const profit = jobGlassProfit(order, livePrices, linkedQuote?.saleExVat);
            return (
              <div key={order.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-sky-300">{order.orderCode}</div>
                    <div className="text-sm font-bold text-white truncate">{order.customerName || order.jobName || "İsimsiz iş"}</div>
                    <div className="text-[11px] text-slate-400">{GLASS_ORDER_STATUS_LABELS[order.orderStatus]} • {priceUnknown ? "Fiyat doğrulanmalı" : GLASS_PAYMENT_STATUS_LABELS[balance.paymentStatus]}</div>
                  </div>
                  <div className="text-right min-w-0">
                    <div className="glass-money text-sm font-black text-amber-300">{priceUnknown ? "Kalan tutar için fiyat gerekli" : "Kalan " + formatTl(balance.remaining)}</div>
                    <div className="glass-money text-[11px] text-slate-400">Ödenen {formatTl(balance.paid)} / {priceUnknown ? "Fiyat gerekli" : formatTl(balance.payable)}</div>
                  </div>
                </div>
                <details className="glass-detail"><summary>Cam maliyeti ve satış farkı</summary><div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="rounded-xl bg-slate-950 p-2 min-w-0"><div className="text-slate-500">Cam maliyeti {profit.vatBasisKnown ? "(KDV hariç)" : "(ödenecek)"}</div><div className="glass-money font-bold text-white">{priceUnknown ? "Fiyat gerekli" : compactTl(profit.cost)}</div></div>
                  <div className="rounded-xl bg-slate-950 p-2 min-w-0"><div className="text-slate-500">Satış {profit.vatBasisKnown ? "(KDV hariç)" : "(KDV bilgisi yok)"}</div><div className="glass-money font-bold text-white">{compactTl(profit.sale)}</div></div>
                  <div className="rounded-xl bg-slate-950 p-2 min-w-0"><div className="text-slate-500">Cam sonrası fark</div><div className={`glass-money font-bold ${profit.margin >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{priceUnknown ? "Hesaplanmadı" : compactTl(profit.margin)}</div></div>
                  <div className="rounded-xl bg-slate-950 p-2 min-w-0"><div className="text-slate-500">Fark oranı</div><div className="glass-money font-bold">{priceUnknown || profit.marginPct == null ? "—" : "%" + profit.marginPct.toLocaleString("tr-TR")}</div></div>
                </div><p className="text-xs text-slate-400 mt-2">Yalnızca bu cam siparişinin maliyeti düşülür; diğer maliyetler ve vergi yükü dahil değildir. Net kâr değildir. Kayıtlı alış fiyatı yoksa fark hesaplanmaz.</p></details>
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950" disabled={priceUnknown || commitBusy} onClick={() => { setPayOrderId(order.id); setPayAmount(""); setPayAccount(""); setPayAttempt(false); }}>Ödeme kaydet</button>
                    <button type="button" className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white" onClick={() => openDebtReview(order.id)}>Siparişi aç</button>
                  </div>
                  {payOrderId === order.id && <div className="space-y-2 rounded-xl border border-slate-700 p-3">
                    <label className="block text-xs font-bold">Ödenen tutar (₺)
                      <input className={inputClass + " mt-1"} inputMode="decimal" value={payAmount} aria-invalid={payAttempt && (!(parseMoneyEntry(payAmount)>0) || parseMoneyEntry(payAmount)>balance.remaining)} onChange={e=>setPayAmount(e.target.value)} placeholder="Örn. 5.000,00"/>
                    </label>
                    {payAttempt && (!(parseMoneyEntry(payAmount)>0) || parseMoneyEntry(payAmount)>balance.remaining) && <p className="ml-field-error">Tutar sıfırdan büyük ve kalan borcu aşmamalı.</p>}
                    <label className="block text-xs font-bold">Muhasebeye işlensin mi?
                      <select className={inputClass + " mt-1"} value={payAccount} aria-invalid={payAttempt && !payAccount} onChange={e=>setPayAccount(e.target.value)}>
                        <option value="">Seçin…</option>
                        {accounts.map(a=><option key={a.id} value={a.id}>{a.name} — muhasebeye işle</option>)}
                        <option value="already">Sadece cam borcunu düş (muhasebede zaten kayıtlı / ayrı takip)</option>
                      </select>
                    </label>
                    <p className="text-xs text-slate-400">Hesap seçerseniz ödeme otomatik olarak Para Çıktı hareketi olur. Daha önce işlediyseniz ikinci kez işlemeyin.</p>
                    <button type="button" className="rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950" onClick={()=>{
                      setPayAttempt(true);
                      const amount = parseMoneyEntry(payAmount);
                      if (!(amount>0) || amount>balance.remaining) { showToast("Geçerli ödeme tutarı girin; kalan borcu aşmayın."); return; }
                      if (!payAccount) { showToast("Muhasebeye işlenecek hesabı veya sadece borç düşme seçeneğini seçin."); return; }
                      const account = accounts.find(a=>a.id===payAccount);
                      if (payAccount!=="already" && !account) { showToast("Geçerli bir hesap seçin."); return; }
                      if (isLocked(today,lockedUntil)) { showToast("Bu tarih kapanmış döneme ait; ödeme kaydedilmedi."); return; }
                      const payment:GlassOrderPayment = {id:crypto.randomUUID(),orderId:order.id,amount,paidAt:today,method:account?.type==="bank"?"Havale/EFT":account?.type==="cash"?"Nakit":"Belirtilmemiş",note:glassPaymentAccountNote(account?.id||""),updatedAt:new Date().toISOString()};
                      confirm({title:"Camcı ödemesini kaydet",message:formatTl(amount)+(account?" • "+account.name+" hesabından düşülecek; cam borcu da azalacak.":" • Yalnızca cam borcu azalacak. Muhasebeye ikinci bir hareket eklenmeyecek."),confirmLabel:"Ödemeyi kaydet",onConfirm:()=>{
                        void commitPayment(payment).then(ok => {
                          setPayOrderId(""); setPayAmount(""); setPayAccount(""); setPayAttempt(false);
                          if (ok) showToast(account?"Camcı ödemesi kaydedildi; kasa/banka ve cam borcu güncellendi.":"Camcı ödemesi kaydedildi; cam borcu güncellendi.");
                        });
                      }});
                    }}>Ödemeyi onayla</button>
                    <button type="button" className="ml-2 text-xs font-bold" onClick={()=>setPayOrderId("")}>Vazgeç</button>
                  </div>}
                  {payments.some(p=>p.orderId===order.id&&!p.isDeleted) && <details className="glass-detail"><summary>Ödeme geçmişi ({payments.filter(p=>p.orderId===order.id&&!p.isDeleted).length})</summary>{payments.filter(p=>p.orderId===order.id&&!p.isDeleted).map(p=><div key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-xs border-t border-slate-700 pt-2"><span>{p.paidAt} · {formatTl(p.amount)} · {glassPaymentAccountId(p)?"Muhasebeye bağlı":"Cam borcu kaydı"}</span><button type="button" className="text-rose-300 font-bold" disabled={commitBusy || isLocked(p.paidAt,lockedUntil)} title={isLocked(p.paidAt,lockedUntil) ? "Kapanmış dönem" : undefined} onClick={()=>{
                    if(isLocked(p.paidAt,lockedUntil)){showToast("Bu ödeme kapanmış döneme ait; silinemez.");return;}
                    confirm({title:"Camcı ödemesini geri al",message:glassPaymentAccountId(p)?"Bu ödeme kaydı iptal edilecek; camcı borcu ve kasa bakiyesi yeniden hesaplanacak.":"Bu ödeme kaydı iptal edilecek; yalnız camcı borcu yeniden hesaplanacak. Muhasebe hareketi değişmeyecek.",confirmLabel:"Ödemeyi geri al",onConfirm:()=>{void commitPayment({...p,isDeleted:true,updatedAt:new Date().toISOString()}).then(ok=>{if(ok)showToast("Camcı ödemesi geri alındı; bakiyeler güncellendi.");});}});
                  }}>Geri al</button></div>)}</details>}
                </div>
              </div>
            );
          })}</>}
        </div>
      )}

      {view === "orders" && !editing && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 justify-between"><h2 className="text-base font-bold">Siparişler <span className="text-xs text-slate-400 font-normal">· {filtered.length} / {liveOrders.length}</span></h2><input className={inputClass + " glass-order-search"} aria-label="Cam siparişlerini ara" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Sipariş kodu, müşteri veya proje ara" /></div>
          {filtered.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-sm text-slate-400">Henüz cam siparişi yok. Ölçüleri yapıştırarak hızlıca başlayın.</div>
          ) : (
            <div className="glass-order-list">
              {filtered.map((order) => {
                const cost = calcGlassOrderCost(order, livePrices);
                const balance = orderBalance(order, livePrices, payments);
                return (
                  <button key={order.id} type="button" onClick={() => setEditingId(order.id)} className="text-left bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-sky-300">{order.orderCode}</div>
                        <div className="text-sm font-bold text-white truncate">{order.customerName || order.jobName || "Taslak sipariş"}</div>
                        <div className="text-[11px] text-slate-400 truncate">{order.projectTitle || order.quoteCode || "Proje bağlanmadı"}{order.deliveryDate ? " · Teslim: " + order.deliveryDate : ""}</div>
                      </div>
                      <div className="text-right min-w-0">
                        <div className="glass-money text-sm font-black text-white">{supplierPriceProblem(order, livePrices) ? "Fiyat gerekli" : compactTl(cost.payable)}</div>
                        <div className="text-[11px] text-slate-400">{cost.totalM2.toFixed(2)} m² • {cost.totalQty} adet</div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-slate-200">{GLASS_ORDER_STATUS_LABELS[order.orderStatus]}</span>
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-200">{order.orderStatus === "draft" ? "Onay bekliyor · borç değil" : !hasRecordedGlassCost(order, livePrices) ? "Fiyat doğrulanmalı" : GLASS_PAYMENT_STATUS_LABELS[balance.paymentStatus]}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {(view === "orders" || view === "debt") && editing && (
        <OrderEditor
          order={editing}
          prices={livePrices}
          catalog={catalog}
          customers={customers}
          quotes={quotes}
          payments={payments}
          workshop={workshop}
          inkSaver={inkSaver}
          onInkSaver={setInkSaver}
          includeSupplierCost={includeSupplierCost}
          onIncludeSupplierCost={setIncludeSupplierCost}
          pdfBusy={pdfBusy}
          pdfReady={Boolean(readyPdf)}
          pdfShareAvailable={pdfShareAvailable}
          pdfDelivery={currentDelivery}
          sharingBusy={sharingBusy}
          onDownloadPreliminary={() => void downloadPreliminary(editing)}
          onSharePdf={() => sharePdf(editing)}
          onDownloadPdf={() => downloadPdf(editing)}
          onChange={next => next.orderStatus !== editing.orderStatus ? void commitOrder(next) : saveOrder(next)}
          onCorrectLegacyPrice={value => {
            const next={...editing,unitPriceOverride:value};
            const problem=glassOrderMutationProblem(editing,next,payments,"legacy-price");
            if(problem){showToast(problem);return;}
            confirm({title:"Geçmiş alış fiyatını doğrula",message:"Yalnız eski, doğrulanmamış siparişin gerçek belgeye dayalı fiyatını girin. "+formatTl(calcGlassOrderCost(next,[]).payable)+" borç temeli olarak kaydedilecek.",confirmLabel:"Gerçek fiyatı doğrula",onConfirm:()=>{void commitOrder(next,"legacy-price").then(ok=>{if(ok)showToast("Geçmiş alış fiyatı doğrulandı.");});}});
          }}
          commitBusy={commitBusy}
          onMarkOrdered={() => markOrdered(editing)}
          onReturnDraft={() => {
            if (payments.some(p=>p.orderId===editing.id&&!p.isDeleted)) { showToast("Ödemesi bulunan sipariş taslağa dönemez; önce ödeme kayıtlarını kontrol edin."); return; }
            confirm({title:"Siparişi taslağa döndür",message:"Camcıya gerçekten verilen sipariş iptal edildiyse veya yanlış işaretlendiyse taslağa döndürebilirsiniz. Açık camcı borcu özetlerden kaldırılır.",confirmLabel:"Taslağa döndür",onConfirm:()=>{void commitOrder({...editing,orderStatus:"draft",issuedAt:null,reopenedAt:new Date().toISOString(),unitPriceOverride:null},"return").then(ok=>{if(ok)showToast("Sipariş taslağa döndü; camcı borcu güncellendi.");});}});
          }}
          showToast={showToast}
          onBack={() => setEditingId(null)}
          backLabel={view === "debt" ? "Camcı Borç listesi" : "Sipariş listesi"}
          onOpenDebt={() => {switchView("debt");setDebtTab("issued");}}
          onPaste={() => setPasteOpen(true)}
          onDuplicate={() => {
            const copy = duplicateGlassOrder(editing, liveOrders);
            onOrders([copy, ...orders]);
            setEditingId(copy.id);
            showToast(copy.orderCode + " olarak çoğaltıldı.");
          }}
          onPrint={() => printNow(editing)}
          onDelete={() => { if (editing.orderStatus !== "draft" || payments.some(p=>p.orderId===editing.id&&!p.isDeleted)) { showToast("Borç veya ödemenin kaybolmaması için verilmiş sipariş silinemez."); return; } saveOrder({ ...editing, isDeleted: true }); setEditingId(null); showToast("Cam siparişi silindi."); }}
          companyName={companyName}
        />
      )}

      {pasteOpen && <Sheet title="Toplu ölçü yapıştır" subtitle="Her satıra 2794 822 2 veya 2794x822x2 yazın. Excel, not veya WhatsApp’tan kopyalayabilirsiniz." onClose={()=>setPasteOpen(false)} footer={<div className="fx-foot-row"><button type="button" className="fx-btn is-ghost" onClick={()=>setPasteOpen(false)}>Vazgeç</button><button type="button" className="fx-btn is-primary" onClick={applyPaste}>Satırları ekle</button></div>}>
        <label className="fx-field"><span>Cam ölçü satırları</span><textarea className="fx-input min-h-[160px]" value={pasteText} onChange={e=>setPasteText(e.target.value)} placeholder={"2794 822 2\n1500x900x1"} /></label>
      </Sheet>}


    </section>
  );
}

function OrderEditor({ order, prices, catalog, customers, quotes, payments, workshop, inkSaver, onInkSaver, includeSupplierCost, onIncludeSupplierCost, pdfBusy, pdfReady, pdfShareAvailable, pdfDelivery, sharingBusy, onSharePdf, onDownloadPdf, onDownloadPreliminary, onChange, onMarkOrdered, onReturnDraft, onCorrectLegacyPrice, commitBusy, onBack, backLabel, onOpenDebt, onPaste, onDuplicate, onPrint, onDelete, companyName, showToast }: {
  order: GlassOrder;
  prices: GlassSupplierPrice[];
  catalog?: GioSafePriceCatalog | null;
  customers: CustomerLike[];
  quotes: QuoteLike[];
  payments: GlassOrderPayment[];
  workshop: WorkshopSettings;
  inkSaver: boolean;
  onInkSaver: (value: boolean) => void;
  includeSupplierCost: boolean;
  onIncludeSupplierCost: (value: boolean) => void;
  pdfBusy: boolean;
  pdfReady: boolean;
  pdfShareAvailable:boolean;
  pdfDelivery:PreparedDeliveryResult|WhatsAppDeliveryResult|null;
  sharingBusy:boolean;
  onSharePdf: () => void;
  onDownloadPdf: () => void;
  onDownloadPreliminary: () => void;
  onChange: (order: GlassOrder) => void;
  onCorrectLegacyPrice: (value: number) => void;
  commitBusy: boolean;
  onMarkOrdered: () => void;
  onReturnDraft: () => void;
  onBack: () => void;
  backLabel: string;
  onOpenDebt: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onPrint: () => void;
  onDelete: () => void;
  companyName: string;
  showToast: (msg: string) => void;
}) {
  const issued = order.orderStatus !== "draft";
  const [legacyPrice, setLegacyPrice] = useState("");
  useEffect(()=>setLegacyPrice(""),[order.id]);
  const cost = calcGlassOrderCost(order, prices);
  const balance = orderBalance(order, prices, payments);
  const profit = jobGlassProfit(order, prices, quotes.find(q => String(q.id) === String(order.quoteId))?.saleExVat);
  const measuresValid = glassSupplierOrderReady(order);
  const lineMeasureProps = (line: GlassOrder["lines"][number], field: "widthMm" | "heightMm" | "quantity", surface: string) => {
    const message = glassLineFieldErrors(line)[field];
    return { disabled: issued || commitBusy, "aria-label": field === "widthMm" ? "En (mm)" : field === "heightMm" ? "Boy (mm)" : "Adet", "aria-required": true,
      "aria-invalid": Boolean(message), "aria-describedby": message ? `glass-error-${surface}-${line.id}-${field}` : undefined };
  };
  const lineMeasureError = (line: GlassOrder["lines"][number], field: "widthMm" | "heightMm" | "quantity", surface: string) => {
    const message = glassLineFieldErrors(line)[field];
    return message ? <span className="ml-field-error" id={`glass-error-${surface}-${line.id}-${field}`}>{message}</span> : null;
  };
  const linkedQuote = quotes.find((row) => String(row.id) === String(order.quoteId)) || null;
  const selectedCustomer = customers.find(customer=>customer.id===order.customerId);
  const matchesCustomer = (quote:QuoteLike, customer:CustomerLike) => (quote.customerName||"").trim().toLocaleLowerCase("tr")===customer.name.trim().toLocaleLowerCase("tr");
  const projectChoices = selectedCustomer ? quotes.filter(quote=>matchesCustomer(quote,selectedCustomer)||quote.id===order.quoteId) : quotes;
  const sourceFingerprint = quoteGlassSourceFingerprint(linkedQuote,workshop.cutAllowanceMm);
  const exactMeasurements = glassOrderCurrentMeasurementsVerified(order,linkedQuote,workshop.cutAllowanceMm);
  const documentReady = measuresValid && exactMeasurements;
  const [reviewAttempt, setReviewAttempt] = useState(false);
  const [reviewOpen,setReviewOpen] = useState(false);
  useEffect(()=>setReviewOpen(false),[order.id]);
  const [priceAttempt,setPriceAttempt] = useState(false);
  const checkedRows = order.lines.filter(line=>glassLineReviewReady(order,line,issued ? undefined : sourceFingerprint)).length;
  const firstUnchecked = order.lines.findIndex(line=>!glassLineReviewReady(order,line,issued ? undefined : sourceFingerprint));
  // Prefill is a transient convenience only. It neither writes the order nor
  // sets a verified source; the fingerprinted review remains a separate action.
  const [prefillBatch,setPrefillBatch] = useState<{token:number; keys:Set<string>}>({token:0,keys:new Set()});
  const reviewRows = order.lines.map(line=>{
    const documentLine=reviewGlassDocumentLine(order,line,linkedQuote,workshop.cutAllowanceMm);
    const key=JSON.stringify([order.id,order.quoteId,line.id,line.widthMm,line.heightMm,line.quantity,line.glassColor,line.glassFeature,line.note,line.holeNote,line.measureSource,line.measureReview,sourceFingerprint]);
    const canPrefill=!issued&&!commitBusy&&(!order.quoteId||!!sourceFingerprint)&&
      !glassLineReviewReady(order,line,sourceFingerprint)&&!documentLine&&glassSupplierOrderReady({lines:[line]});
    return {line,key,documentLine,canPrefill};
  });
  const prefillAll = () => {
    const keys=new Set(reviewRows.filter(row=>row.canPrefill).map(row=>row.key));
    if(!keys.size)return;
    setPrefillBatch(previous=>({token:previous.token+1,keys}));
    const first=reviewRows.findIndex(row=>row.canPrefill);
    const details=document.getElementById("glass-review-row-"+first)?.querySelector<HTMLDetailsElement>("[data-glass-row-review]");
    if(details)details.open=true;
    showToast("Boş ölçü alanları dolduruldu. Teknik kaynakla karşılaştırıp doğrulayın.");
  };
  const pdfDevice=pdfShareDevice(typeof navigator==="undefined"?null:navigator);
  const catalogRate=glassOrderCatalogRate(order,prices,catalog);
  const priceMissing = order.orderStatus === "draft" ? !!supplierPriceProblem(order,prices) || !(cost.unitPrice>0) : !hasRecordedGlassCost(order,prices);
  const jumpTo = (target:HTMLElement|null|undefined, focus:HTMLElement|null|undefined=target) => {
    target?.scrollIntoView({block:"center",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
    focus?.focus({preventScroll:true});
  };
  const showMissingMeasure = () => {
    setReviewAttempt(true);
    if (!order.lines.length) {showToast("En az bir cam satırı ekleyin.");jumpTo(document.getElementById("glass-add-row"));return;}
    const invalid = !measuresValid && Array.from(document.querySelectorAll<HTMLElement>('.glass-line-cards [aria-invalid="true"], .glass-order-table [aria-invalid="true"]')).find(el=>el.getClientRects().length>0);
    if (invalid) {showToast("Kırmızı işaretlenen cam ölçüsünü düzeltin.");jumpTo(invalid);return;}
    if (order.quoteId && !sourceFingerprint && !issued) {showToast("Bağlı teklifi kontrol edin.");jumpTo(document.getElementById("glass-linked-quote"));return;}
    if (!exactMeasurements) {
      setReviewOpen(true);
      const reviewSection=document.getElementById("glass-exact-measures") as HTMLDetailsElement|null;
      if(reviewSection) reviewSection.open=true;
      const row = firstUnchecked >= 0 ? document.getElementById("glass-review-row-"+firstUnchecked) : null;
      const details = row?.querySelector<HTMLDetailsElement>("[data-glass-row-review]");
      const exactButton = row?.querySelector<HTMLElement>("[data-glass-document-verify]");
      if (details && !exactButton) details.open=true;
      showToast(firstUnchecked>=0?"İşaretli camın gerçek ölçüsünü doğrulayın.":"Cam adedi ve bağlı teklifi kontrol edin.");
      const target = row || document.getElementById("glass-exact-measures");
      jumpTo(target,exactButton || details?.querySelector<HTMLElement>("summary") || target);return;
    }

  };
  const requireReview = (action: () => void, needsPrice=false) => {
    if (!documentReady) {showMissingMeasure();return;}
    if (needsPrice && priceMissing) {
      setPriceAttempt(true);showToast("Gerçek m² fiyatını girin.");
      const finance=document.getElementById("glass-order-finance") as HTMLDetailsElement|null;if(finance)finance.open=true;
      jumpTo(document.getElementById(issued?"glass-legacy-price":"glass-unit-price") || document.getElementById("glass-unit-price"));return;
    }
    action();
  };
  const patchLine = (id: string, patch: Partial<GlassOrder["lines"][number]>) => onChange({ ...order, lines: order.lines.map((line) => {
    if (line.id !== id) return line;
    const {measureReview: _review, ...remaining} = line;
    return {...remaining,...patch};
  }) });
  const fillFromQuote = (quote: QuoteLike | null, force: boolean) => {
    if (!quote) { showToast("Önce bağlı teklifi seçin."); return; }
    const shouldFill = force || glassLinesAreBlank(order.lines) || (!!order.quoteId && order.quoteId!==quote.id && order.lines.every(line=>line.measureSource==="estimate" && !line.measureReview));
    const estimates = quoteGlassEstimates(quote.items, workshop.cutAllowanceMm);
    if (shouldFill && (!estimates.length || estimates.some(row => !row.valid))) {
      // Link a blank draft to its source so the user can see the error, but preserve existing measurements.
      if (!force) onChange({ ...order, quoteId: quote.id, quoteCode: quote.orderCode || "" });
      showToast("Teklifte eksik/geçersiz ölçü veya adet var; mevcut cam satırları değiştirilmedi."); return;
    }
    const filled = applyQuoteToGlassOrder(order, quote, workshop, { fillLines: shouldFill, prices, salePrice: quote.salePrice });
    const matchedCustomer = customers.find((row) => String(row.name || "").toLocaleLowerCase("tr") === String(quote.customerName || "").toLocaleLowerCase("tr"));
    if (matchedCustomer) {
      filled.customerId = matchedCustomer.id;
      filled.customerPhone = filled.customerPhone || matchedCustomer.phone || "";
      filled.customerAddress = filled.customerAddress || matchedCustomer.address || matchedCustomer.addresses?.[0] || "";
    }
    if (shouldFill && glassLinesAreBlank(filled.lines)) {
      showToast("Teklifte cam ölçüsü bulunamadı.");
    } else if (shouldFill) {
      showToast("Tahmini ölçüler aktarıldı.");
    }
    if (filled.quoteId !== order.quoteId) filled.lines=filled.lines.map(({measureReview: _review,...line})=>line);
    onChange(filled);
  };

  return (
    <div id="glass-order-editor" className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onBack} className="text-xs font-bold text-sky-300">← {backLabel}</button>
        <details className="glass-detail">
          <summary>Diğer işlemler</summary><div className="flex flex-wrap gap-2">
          <button type="button" disabled={issued || commitBusy} onClick={onPaste} className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white">Toplu Ölçü Yapıştır</button>
          <button type="button" onClick={onDuplicate} className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white"><Copy className="w-3.5 h-3.5" aria-hidden="true" /> Çoğalt</button>
        </div></details>
      </div>
      <header className="glass-simple-heading"><h2>Camcı PDF’si</h2><span>{order.orderCode} · {GLASS_ORDER_STATUS_LABELS[order.orderStatus]}</span></header>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-[11px] text-slate-400">Müşteri
          <select className={inputClass + " mt-1"} value={order.customerId} disabled={issued || commitBusy} onChange={(e) => {
            const customer = customers.find((row) => row.id === e.target.value);
            const unlink=!!(customer && linkedQuote && !matchesCustomer(linkedQuote,customer));
            onChange({ ...order, customerId: e.target.value, customerName: customer?.name || order.customerName, customerPhone: customer?.phone || order.customerPhone, customerAddress: customer?.address || customer?.addresses?.[0] || order.customerAddress,
              ...(unlink?{quoteId:"",quoteCode:"",lines:order.lines.map(({measureReview:_review,...line})=>line)}:{}) });
          }}>
            <option value="">Bağımsız iş / seçilmedi</option>
            {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-slate-400">Proje / teklif
          <select id="glass-linked-quote" aria-invalid={reviewAttempt && !!order.quoteId && !sourceFingerprint && !issued} className={inputClass + " mt-1"} value={order.quoteId} disabled={issued || commitBusy} onChange={(e) => {
            const quote = quotes.find((row) => String(row.id) === e.target.value) || null;
            if (!quote) {
              onChange({ ...order, quoteId: "", quoteCode: "", lines: order.lines.map(({measureReview: _review,...line})=>line) });
              return;
            }
            fillFromQuote(quote, false);
          }}>
            <option value="">Bağımsız ölçü</option>
            {projectChoices.map((quote) => <option key={quote.id} value={quote.id}>{quote.orderCode} · {quote.projectTitle || quote.customerName}</option>)}
          </select>
        </label>
      </div>
      <details className="glass-detail"><summary>Sipariş bilgileri</summary><div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="text-[11px] text-slate-400">Sipariş kodu<input className={inputClass + " mt-1"} value={order.orderCode} disabled={issued || commitBusy} onChange={(e) => onChange({ ...order, orderCode: e.target.value })} /></label>
        <label className="text-[11px] text-slate-400">İş / proje adı<input className={inputClass + " mt-1"} value={order.jobName} onChange={(e) => onChange({ ...order, jobName: e.target.value, projectTitle: order.projectTitle || e.target.value })} /></label>
        <label className="text-[11px] text-slate-400">Müşteri adı<input className={inputClass + " mt-1"} value={order.customerName} onChange={(e) => onChange({ ...order, customerName: e.target.value })} /></label>
        <label className="text-[11px] text-slate-400">Müşteri telefon<input className={inputClass + " mt-1"} value={order.customerPhone} inputMode="tel" onChange={(e) => onChange({ ...order, customerPhone: e.target.value })} onBlur={() => onChange({ ...order, customerPhone: persistPhone(order.customerPhone) || order.customerPhone })} /></label>
        <label className="text-[11px] text-slate-400">Teslim tarihi<input className={inputClass + " mt-1"} type="date" value={order.deliveryDate} onChange={(e) => onChange({ ...order, deliveryDate: e.target.value })} /></label>
        <label className="text-[11px] text-slate-400">Sipariş durumu
          <select className={inputClass + " mt-1"} value={order.orderStatus} onChange={(e) => onChange({ ...order, orderStatus: e.target.value as GlassOrderStatus })} disabled={order.orderStatus==="draft" || commitBusy}>
            {Object.entries(GLASS_ORDER_STATUS_LABELS).filter(([id])=>order.orderStatus==="draft"?id==="draft":id!=="draft").map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-slate-400">Müşteri satış tutarı (₺) · yalnızca firma içi<input className={inputClass + " mt-1"} type="number" value={order.salePrice} disabled={issued || commitBusy} onChange={(e) => onChange({ ...order, salePrice: Number(e.target.value) || 0 })} /></label>
      </div></details>


      <div className="glass-simple-heading"><h3>Cam ölçüleri</h3><span>{cost.totalQty} adet · {cost.totalM2.toFixed(2)} m²</span></div>
      <div className="glass-line-cards">
        {order.lines.map((line, index) => (
          <div key={line.id} className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400"><span>Cam {index + 1}</span><span className="glass-money text-sky-300 font-bold">{lineM2(line).toFixed(2)} m²</span></div>
            <div className="grid grid-cols-3 gap-2">
              <label className="text-[11px] text-slate-400">EN (mm)<input className={inputClass + " mt-1"} type="number" {...lineMeasureProps(line, "widthMm", "mobile")} value={line.widthMm || ""} onChange={(e) => patchLine(line.id, { widthMm: Number(e.target.value) || 0 })} />{lineMeasureError(line, "widthMm", "mobile")}</label>
              <label className="text-[11px] text-slate-400">BOY (mm)<input className={inputClass + " mt-1"} type="number" {...lineMeasureProps(line, "heightMm", "mobile")} value={line.heightMm || ""} onChange={(e) => patchLine(line.id, { heightMm: Number(e.target.value) || 0 })} />{lineMeasureError(line, "heightMm", "mobile")}</label>
              <label className="text-[11px] text-slate-400">ADET<input className={inputClass + " mt-1"} type="number" {...lineMeasureProps(line, "quantity", "mobile")} value={line.quantity || ""} onChange={(e) => patchLine(line.id, { quantity: Number(e.target.value) || 0 })} />{lineMeasureError(line, "quantity", "mobile")}</label>
            </div>
            <div className="grid grid-cols-1 gap-2">
              <select aria-label={"Cam rengi, " + (index+1) + ". satır"} className={inputClass} value={line.glassColor} disabled={issued || commitBusy} onChange={(e) => patchLine(line.id, { glassColor: e.target.value })}>{(GLASS_COLORS.includes(line.glassColor) ? GLASS_COLORS : [line.glassColor, ...GLASS_COLORS]).map((color) => <option key={color}>{color}</option>)}</select>
              <select aria-label={"Cam özelliği, " + (index+1) + ". satır"} className={inputClass} value={line.glassFeature} disabled={issued || commitBusy} onChange={(e) => patchLine(line.id, { glassFeature: e.target.value })}>{(GLASS_FEATURES.includes(line.glassFeature) ? GLASS_FEATURES : [line.glassFeature, ...GLASS_FEATURES]).map((feature) => <option key={feature}>{feature}</option>)}</select>
              <input aria-label={"Cephe veya not, " + (index+1) + ". satır"} className={inputClass} value={line.note} disabled={issued || commitBusy} onChange={(e) => patchLine(line.id, { note: e.target.value })} placeholder="Cephe / not (opsiyonel)" />
              <input aria-label={"Delik, " + (index+1) + ". satır"} className={inputClass} value={line.holeNote} disabled={issued || commitBusy} onChange={(e) => patchLine(line.id, { holeNote: e.target.value })} placeholder="Delik (opsiyonel)" />
            </div>
            <button type="button" className="text-xs font-bold text-rose-300" disabled={issued || commitBusy} onClick={() => onChange({ ...order, lines: order.lines.filter((row) => row.id !== line.id) })}>Satırı sil</button>
          </div>
        ))}
      </div>
      <div className="glass-order-table-wrap overflow-x-auto">
        <table className="glass-order-table text-xs">
          <thead>
            <tr className="text-slate-400">
              <th>EN (mm)</th><th>BOY (mm)</th><th>ADET</th><th>M2</th><th>CAM RENGİ</th><th>CAM ÖZELLİK</th><th>CEPHE</th><th>DELİK</th><th></th>
            </tr>
          </thead>
          <tbody>
            {order.lines.map((line, index) => (
              <tr key={line.id}>
                <td><input type="number" {...lineMeasureProps(line, "widthMm", "desktop")} value={line.widthMm || ""} onChange={(e) => patchLine(line.id, { widthMm: Number(e.target.value) || 0 })} />{lineMeasureError(line, "widthMm", "desktop")}</td>
                <td><input type="number" {...lineMeasureProps(line, "heightMm", "desktop")} value={line.heightMm || ""} onChange={(e) => patchLine(line.id, { heightMm: Number(e.target.value) || 0 })} />{lineMeasureError(line, "heightMm", "desktop")}</td>
                <td><input type="number" {...lineMeasureProps(line, "quantity", "desktop")} value={line.quantity || ""} onChange={(e) => patchLine(line.id, { quantity: Number(e.target.value) || 0 })} />{lineMeasureError(line, "quantity", "desktop")}</td>
                <td className="glass-money text-sky-300 font-bold">{lineM2(line).toFixed(2)}</td>
                <td><select aria-label={"Cam rengi, " + (index+1) + ". satır"} value={line.glassColor} disabled={issued || commitBusy} onChange={(e) => patchLine(line.id, { glassColor: e.target.value })}>{(GLASS_COLORS.includes(line.glassColor) ? GLASS_COLORS : [line.glassColor, ...GLASS_COLORS]).map((color) => <option key={color}>{color}</option>)}</select></td>
                <td><select aria-label={"Cam özelliği, " + (index+1) + ". satır"} value={line.glassFeature} disabled={issued || commitBusy} onChange={(e) => patchLine(line.id, { glassFeature: e.target.value })}>{(GLASS_FEATURES.includes(line.glassFeature) ? GLASS_FEATURES : [line.glassFeature, ...GLASS_FEATURES]).map((feature) => <option key={feature}>{feature}</option>)}</select></td>
                <td><input aria-label={"Cephe veya not, " + (index+1) + ". satır"} value={line.note} disabled={issued || commitBusy} onChange={(e) => patchLine(line.id, { note: e.target.value })} placeholder="cephe" /></td>
                <td><input aria-label={"Delik, " + (index+1) + ". satır"} value={line.holeNote} disabled={issued || commitBusy} onChange={(e) => patchLine(line.id, { holeNote: e.target.value })} placeholder="opsiyonel" /></td>
                <td><button type="button" className="text-rose-300" disabled={issued || commitBusy} onClick={() => onChange({ ...order, lines: order.lines.filter((row) => row.id !== line.id) })} aria-label="Satırı sil"><Trash2 className="w-4 h-4" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-2">
        <button id="glass-add-row" data-invalid={reviewAttempt&&!order.lines.length} type="button" disabled={issued || commitBusy} onClick={() => onChange({ ...order, lines: [...order.lines, emptyGlassLine({ id: crypto.randomUUID(), glassColor: order.lines[0]?.glassColor, glassFeature: order.lines[0]?.glassFeature })] })} className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white">+ Satır ekle</button>
        {linkedQuote && (
          <button type="button" disabled={issued || commitBusy} onClick={() => fillFromQuote(linkedQuote, true)} className="rounded-xl bg-sky-500/20 border border-sky-500/30 px-3 py-2 text-xs font-bold text-sky-200">Ölçüleri Tekliften Doldur</button>
        )}
      </div>

      <section className="glass-workflow" aria-label="Cam siparişini onayla ve gönder">
        <h3 className="text-base font-extrabold">PDF</h3>
        {!documentReady && <p role="status" className="glass-document-warning">Tahmini ölçü · Kesim için kullanılmaz.</p>}
        {documentReady && <p role="status" className="text-xs text-slate-300">✓ Gerçek ölçüler doğrulandı.</p>}
        <details className="glass-detail"><summary>Belge seçenekleri</summary><div className="glass-document-options">
          <label><input type="checkbox" disabled={!documentReady} checked={documentReady&&includeSupplierCost} onChange={e => onIncludeSupplierCost(e.target.checked)}/> Camcı maliyetini belgeye ekle</label>
          <label><input type="checkbox" checked={inkSaver} onChange={e => onInkSaver(e.target.checked)}/> Az mürekkepli belge</label>
        </div></details>
        <div className="glass-share-actions">
          <button type="button" disabled={pdfBusy||sharingBusy} onClick={()=>documentReady?requireReview(onDownloadPdf,includeSupplierCost):measuresValid?onDownloadPreliminary():showMissingMeasure()} className="glass-share-primary inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-extrabold text-slate-950 disabled:opacity-60"><Download className="w-4 h-4"/> {pdfBusy ? "PDF hazırlanıyor…" : documentReady ? "PDF indir" : "Tahmini PDF indir"}</button>
          {documentReady && (!pdfReady || pdfShareAvailable) && <button type="button" disabled={pdfBusy||sharingBusy} onClick={()=>requireReview(onSharePdf,includeSupplierCost)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-3 text-sm font-bold text-slate-100 disabled:opacity-60"><Share2 className="w-4 h-4"/> {sharingBusy ? "Paylaşım açılıyor…" : pdfReady ? "WhatsApp’ta PDF paylaş" : "WhatsApp için PDF hazırla"}</button>}
          {documentReady && pdfReady && pdfDelivery?.status==="download-started" && allowWhatsAppWebFallback(pdfDevice) && <a href={WHATSAPP_RECIPIENT_URL} target="_blank" rel="noreferrer noopener" className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-3 text-sm font-bold text-slate-100"><MessageCircle className="w-4 h-4"/> WhatsApp Web’i aç (belgeyi elle ekle)</a>}
          {documentReady && <details className="glass-detail"><summary>Diğer belge işlemleri</summary><button type="button" disabled={pdfBusy||sharingBusy} onClick={()=>requireReview(onPrint,includeSupplierCost)} className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-3 text-sm font-bold"><Printer className="w-4 h-4"/> Yazdır</button></details>}
        </div>
        {documentReady && pdfDelivery && <p role="status" className="text-xs text-sky-300">{pdfDelivery.status==="shared"?"PDF paylaşım ekranına aktarıldı. WhatsApp’ta PDF ekini kontrol edin; gönderim onayı alınmadı.":pdfDelivery.status==="cancelled"?"Paylaşım iptal edildi.":pdfDelivery.status==="download-started"?MANUAL_PDF_ATTACHMENT:pdfDelivery.status==="download-required"?"İndirme başlatılamadı; tekrar deneyin.":whatsappDeliveryStatus(pdfDelivery as WhatsAppDeliveryResult)}</p>}
        {documentReady && pdfReady && !pdfShareAvailable && !pdfDelivery && <p role="status" className="text-xs text-slate-300">Bu tarayıcı dosya paylaşımını desteklemiyor. PDF indir’e dokunun; ardından belge olarak paylaşın.</p>}
        {documentReady && pdfReady && !pdfShareAvailable && !allowWhatsAppWebFallback(pdfDevice) && <div className="rounded-lg border border-slate-500/30 p-3 text-xs" aria-label="Tablette PDF gönderme"><strong>WhatsApp uygulamasından gönder</strong><p>{pdfDelivery?.status==="download-started"?"İnen PDF’yi paylaşın.":"Önce PDF indir’e dokunun."} {manualPdfShareGuide(pdfDevice)}</p><p>WhatsApp Web’e yönlendirme yapılmaz.</p></div>}
        {!documentReady && !issued && <button type="button" className="glass-review-jump" onClick={showMissingMeasure}>Eksik ölçüyü göster</button>}
      <details className="glass-detail ml-measure-review space-y-3" aria-label="Gerçek kesim satırları" id="glass-exact-measures" tabIndex={-1} open={reviewOpen} onToggle={e=>setReviewOpen(e.currentTarget.open)} data-invalid={reviewAttempt&&!exactMeasurements&&firstUnchecked<0}>
        <summary>{exactMeasurements ? "Gerçek ölçüler doğrulandı" : "Gerçek ölçüleri doğrula"} · {checkedRows}/{order.lines.length}</summary>
        <div className="glass-verification-progress" role="status">{checkedRows}/{order.lines.length} satır doğrulandı</div>
        {reviewRows.some(row=>row.canPrefill) && <button type="button" className="glass-review-jump" onClick={prefillAll}>Tüm boş ölçü alanlarını otomatik doldur</button>}
        <details className="glass-detail glass-review-info"><summary>ⓘ Ölçü doğrulama bilgisi</summary><p>Üstteki taslak ölçülerini boş alanlara otomatik doldurabilir veya gerçek ölçüleri elle girebilirsiniz. Genel tahmin, üreticiye ait kesim ölçüsü değildir. EN, BOY, ADET, cam türü ve delikleri gerçek belge veya saha ölçümüyle karşılaştırın; teknik kaynakla ayrıca doğrulayın. Bir satırı birden çok ölçüye ayırmak için yeni satır ekleyin ve toplam adedi kontrol edin.</p></details>
        {order.quoteId && !sourceFingerprint && !issued && <p role="alert">Bağlı teklif bulunamadı. Teklif bağlantısını kontrol edin.</p>}
        {reviewRows.map(({line,key,documentLine,canPrefill},index)=><GlassActualReviewRow key={key}
          index={index} line={line} order={order} sourceFingerprint={issued ? undefined : sourceFingerprint} disabled={issued || commitBusy} highlight={reviewAttempt && firstUnchecked===index}
          documentLine={documentLine} canPrefill={canPrefill} prefillToken={prefillBatch.keys.has(key)?prefillBatch.token:0}
          onDocumentVerify={verified=>onChange({...order,lines:order.lines.map(row=>row.id===line.id?verified:row)})}
          onVerify={actual=>{const verified=reviewGlassLine(order,line,actual,sourceFingerprint);if(!verified){showToast("Gerçek en, boy, adet ve teknik kaynak açıklaması gerekli.");return;}onChange({...order,lines:order.lines.map(row=>row.id===line.id?verified:row)});}} />)}
        {measuresValid && !exactMeasurements && order.quoteId && sourceFingerprint && order.lines.every(line=>glassLineReviewReady(order,line,sourceFingerprint)) && <p role="alert">Cam adedi bağlı teklifin toplam kanat adediyle eşleşmiyor. Eksik veya fazla satırı düzeltin.</p>}
        {issued && !exactMeasurements && <p>Geçmiş kayıt korunur. Ölçü kaynağı doğrulanmamış eski bir sipariş yeni üretim belgesi olarak gönderilemez.</p>}
      </details>
        {linkedQuote && <details className="glass-detail"><summary>Ölçü hesabı ve çizim</summary><GlassMeasurementGuide items={linkedQuote.items} allowanceMm={workshop.cutAllowanceMm} /></details>}
        <details className="glass-detail" id="glass-order-finance"><summary>Fiyat ve muhasebe · {priceMissing?"Fiyat gerekli":formatTl(cost.payable)}</summary>
        {catalogRate&&<div className="flex flex-wrap items-center gap-2 text-xs" aria-label="Katalog cam alış fiyatı">
          <span>Fiyat kataloğu: {formatTl(catalogRate.netUnitPrice)} / m² · KDV hariç · {catalogRate.sourceDate}</span>
          <button type="button" disabled={commitBusy} onClick={()=>{onChange({...order,unitPriceOverride:catalogRate.netUnitPrice});showToast("Katalog fiyatı yalnız bu taslağa uygulandı.");}} className="rounded-xl bg-slate-800 px-3 py-2 font-bold">Katalog fiyatını kullan</button>
        </div>}
      {supplierPriceProblem(order, prices) && <p className="ml-field-error" role="alert">{supplierPriceProblem(order, prices) === "conflict" ? "Aynı cam özelliğinde birden fazla farklı fiyat var." : supplierPriceProblem(order, prices) === "mixed" ? "Birden fazla cam özelliği var; tek bir fiyat otomatik seçilemez." : "Camın tam özelliğine ait pozitif fiyat kaydı yok."} Uygun m² fiyatını doğrulayıp girin; tahmini veya başka camın fiyatı kullanılmaz.</p>}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-slate-950 p-3 min-w-0"><div className="text-[11px] text-slate-500">TOPLAM ADET</div><div className="glass-money font-black text-white">{cost.totalQty}</div></div>
      <div className="rounded-xl bg-slate-950 p-3 min-w-0"><div className="text-[11px] text-slate-500">{exactMeasurements?"FATURA M²":"TAHMİNİ M²"}</div><div className="glass-money font-black text-white">{cost.totalM2.toFixed(2)}</div><small className="text-xs text-slate-400">Ham toplam {rawGlassAreaM2(order.lines).toFixed(2)} m²</small></div>
        <label className="rounded-xl bg-slate-950 p-3 min-w-0 text-[11px] text-slate-500">Birim m² fiyat
          <input id="glass-unit-price" disabled={issued || commitBusy} min="0" step="any" aria-invalid={priceAttempt && priceMissing} data-valid={priceAttempt&&!priceMissing} aria-describedby={priceAttempt&&priceMissing?"glass-price-error":undefined} className={inputClass + " mt-1"} type="number" value={order.unitPriceOverride ?? (order.orderStatus !== "draft" || supplierPriceProblem(order, prices) ? "" : cost.unitPrice)} onChange={(e) => {onChange({ ...order, unitPriceOverride: e.target.value === "" || Number(e.target.value) < 0 ? null : Number(e.target.value) });}} />
          {priceAttempt&&priceMissing&&<span id="glass-price-error" className="ml-field-error">Gerçek m² fiyatı gerekli.</span>}
        </label>
        <div className="rounded-xl bg-slate-950 p-3 min-w-0"><div className="text-[11px] text-slate-500">Camcıya ödenecek</div><div className="glass-money font-black text-amber-300">{(order.orderStatus !== "draft" ? !hasRecordedGlassCost(order, prices) : supplierPriceProblem(order, prices)) ? "Fiyat gerekli" : formatTl(cost.payable)}</div></div>
      </div>

      {issued && !(Number(order.unitPriceOverride)>0) && <div className="flex flex-wrap gap-2 items-end"><label className="text-xs">Geçmiş belgeye ait gerçek m² alış fiyatı<input id="glass-legacy-price" aria-invalid={priceAttempt&&!(Number(legacyPrice)>0)} type="number" min="0.01" step="any" className={inputClass} value={legacyPrice} onChange={e=>setLegacyPrice(e.target.value)}/></label><button type="button" className="rounded-xl bg-sky-500 text-slate-950 px-3 py-2 text-xs font-bold" disabled={commitBusy || !(Number(legacyPrice)>0)} onClick={()=>onCorrectLegacyPrice(Number(legacyPrice))}>Geçmiş fiyatı doğrula</button></div>}
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={order.vatEnabled} disabled={issued || commitBusy} onChange={(e) => onChange({ ...order, vatEnabled: e.target.checked })} /> Cama KDV ekle (%{order.vatRate})</label>


        <span className="text-xs text-slate-400">Ödeme: {order.orderStatus === "draft" ? "Henüz borç oluşmadı" : !hasRecordedGlassCost(order, prices) ? "Fiyat doğrulanmalı" : GLASS_PAYMENT_STATUS_LABELS[balance.paymentStatus]} • {!profit.costKnown ? "Cam sonrası fark hesaplanmadı" : "Cam sonrası fark " + formatTl(profit.margin)} • {profit.vatBasisKnown ? "KDV hariç" : "Satış KDV bilgisi yok"}</span>
      </div>
      <details className="glass-detail glass-review-info"><summary>ⓘ Cam sonrası fark bilgisi</summary><p className="text-xs text-slate-400">Cam sonrası fark, satıştan yalnızca bu cam siparişinin maliyetini düşer; işin tüm giderlerini ve vergi yükünü kapsamaz. Net kâr değildir.</p></details>
        </details>
        <div className="glass-order-confirmation">
          <strong className="text-sm">{order.orderStatus==="draft"?"Taslak kaydedildi · borç henüz oluşmadı":"Sipariş verildi · borç muhasebe özetinde"}</strong>

          {order.orderStatus==="draft" && <button type="button" disabled={commitBusy} onClick={()=>requireReview(onMarkOrdered,true)} className="w-full rounded-xl bg-slate-800 px-4 py-3 text-sm font-bold text-slate-100">Cam siparişi verildi · {(order.orderStatus !== "draft" ? !hasRecordedGlassCost(order, prices) : supplierPriceProblem(order, prices)) ? "Fiyat gerekli" : formatTl(cost.payable)}</button>}
          {order.orderStatus!=="draft" && <button type="button" onClick={onOpenDebt} className="rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950">Camcı Borç ve ödemeleri aç</button>}
          {order.orderStatus!=="draft" && <button type="button" disabled={commitBusy} onClick={onReturnDraft} className="text-xs font-bold text-rose-300">Yanlış işaretlendi / sipariş iptal edildi</button>}
        </div>
        <details className="glass-detail glass-review-info"><summary>ⓘ Paylaşım ve gizlilik bilgisi</summary><p className="text-xs text-slate-400">Müşteri adı, telefonu, adresi ve satış tutarı camcı belgesine eklenmez. Mobil paylaşım ekranından WhatsApp ve alıcıyı seçin; masaüstünde indirilen belgeyi kendiniz ekleyin. Otomatik gönderim yapılmaz.</p></details>

      </section>
      <button type="button" onClick={onDelete} className="text-xs font-bold text-rose-300">Siparişi sil</button>
    </div>
  );
}

function GlassActualReviewRow({order,line,index,sourceFingerprint,disabled,highlight,documentLine,canPrefill,prefillToken,onDocumentVerify,onVerify}:{
  order: GlassOrder; line: GlassOrder["lines"][number]; index:number; sourceFingerprint?:string; disabled:boolean; highlight:boolean;
  documentLine: GlassOrder["lines"][number] | null; canPrefill:boolean; prefillToken:number;
  onDocumentVerify:(line:GlassOrder["lines"][number])=>void;
  onVerify:(actual:{widthMm:number;heightMm:number;quantity:number;evidence:string})=>void;
}) {
  const [width,setWidth]=useState("");const [height,setHeight]=useState("");const [quantity,setQuantity]=useState("");const [evidence,setEvidence]=useState("");
  const verified=glassLineReviewReady(order,line,sourceFingerprint);
  const [attempt,setAttempt]=useState(false);
  const [prefilled,setPrefilled]=useState(false);
  const fillSuggested=()=>{
    if(!canPrefill)return;
    setWidth(value=>value===""?String(line.widthMm):value);
    setHeight(value=>value===""?String(line.heightMm):value);
    setQuantity(value=>value===""?String(line.quantity):value);
    setPrefilled(true);
  };
  useEffect(()=>{if(prefillToken>0)fillSuggested();},[prefillToken]);
  const errors=glassLineFieldErrors({widthMm:Number(width),heightMm:Number(height),quantity:Number(quantity)});
  const sourceError=evidence.trim().length<5;
  const prefix="glass-review-row-"+index;
  const confirmActual=()=>{
    setAttempt(true);
    const missing=errors.widthMm?"width":errors.heightMm?"height":errors.quantity?"quantity":sourceError?"evidence":null;
    if(missing){const field=document.getElementById(prefix+"-"+missing);field?.scrollIntoView({block:"center",behavior:"smooth"});field?.focus({preventScroll:true});return;}
    onVerify({widthMm:Number(width),heightMm:Number(height),quantity:Number(quantity),evidence});
  };
  const fieldProps=(key:string,error:string|boolean)=>({id:prefix+"-"+key,"aria-invalid":attempt&&!!error,"data-valid":attempt&&!error,"aria-describedby":attempt&&error?prefix+"-"+key+"-error":undefined});
  const fieldError=(key:string,error:string)=>attempt&&error?<span id={prefix+"-"+key+"-error"} className="ml-field-error">{error}</span>:null;
  return <article id={prefix} tabIndex={-1} data-invalid={highlight&&!verified} data-verified={verified} className="glass-actual-review-row">
    <div className="flex flex-wrap justify-between gap-2 text-xs"><strong>Cam {index+1} · {line.note || "Ölçü satırı"}</strong><b className={verified?"text-emerald-300":"text-amber-200"}>{verified?"Gerçek ölçü doğrulandı":line.measureSource==="document"?"Belge referansı · teyit gerekli":"Tahmini / doğrulanmadı"}</b></div>
    <p className="text-xs">{line.widthMm || "—"} × {line.heightMm || "—"} mm × {line.quantity || "—"} adet · {line.glassColor} {line.glassFeature}{line.holeNote?" · "+line.holeNote:""}</p>
    {verified && <p className="text-xs">Kaynak: {line.measureReview?.evidence}</p>}
    {!verified && !disabled && documentLine && <button type="button" className="rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950" data-glass-document-verify onClick={()=>onDocumentVerify(documentLine)}>Seçilen birebir belge satırını karşılaştırdım ve doğruladım</button>}
    {!verified && !disabled && <details className="glass-detail glass-row-inputs" data-glass-row-review><summary>Ölçüleri kontrol et / doğrula</summary>
      {canPrefill && <button type="button" className="glass-review-jump" onClick={fillSuggested}>Üstteki ölçüleri otomatik doldur</button>}
      {prefilled && <p role="status" className="text-xs">Taslak ölçüler boş alanlara aktarıldı; henüz doğrulanmadı. Gerçek teknik kaynakla karşılaştırın.</p>}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2">
      <label className="text-xs">Kesim EN (mm)<input type="number" min="1" step="any" className={inputClass} aria-label="Kesim EN (mm)" {...fieldProps("width",errors.widthMm)} value={width} onChange={e=>setWidth(e.target.value)} />{fieldError("width",errors.widthMm)}</label>
      <label className="text-xs">Kesim BOY (mm)<input type="number" min="1" step="any" className={inputClass} aria-label="Kesim BOY (mm)" {...fieldProps("height",errors.heightMm)} value={height} onChange={e=>setHeight(e.target.value)} />{fieldError("height",errors.heightMm)}</label>
      <label className="text-xs">Kesim ADET<input type="number" min="1" step="1" className={inputClass} aria-label="Kesim ADET" {...fieldProps("quantity",errors.quantity)} value={quantity} onChange={e=>setQuantity(e.target.value)} />{fieldError("quantity",errors.quantity)}</label>
      </div>
      <label className="block text-xs">Ölçü kaynağı (usta / teknik belge)<input className={inputClass} aria-label="Ölçü kaynağı (usta / teknik belge)" {...fieldProps("evidence",sourceError)} value={evidence} maxLength={300} onChange={e=>setEvidence(e.target.value)} placeholder="Örn. usta teyidi, tarih veya imalat fişi no" />{fieldError("evidence",sourceError?"Ölçü kaynağı gerekli (en az 5 karakter).":"")}</label>
      <details className="glass-detail glass-review-info"><summary>ⓘ Kaynak bilgisi</summary><p className="text-xs">Ölçüleri gerçek üretici belgesi veya saha ölçümüyle, cam türü ve delik bilgisiyle karşılaştırın.</p></details>
      <button type="button" disabled={!!order.quoteId&&!sourceFingerprint} className="rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-50" onClick={confirmActual}>Bu ölçüleri doğrula</button>
    </details>}
  </article>;
}
