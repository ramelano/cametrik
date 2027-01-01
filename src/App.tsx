import BugReportDialog from "./components/BugReportDialog";
import { noticeTone, type NoticeTone } from "./lib/notifications";
import { clearIdleActivity, idleStorage, memberIdleIdentity, startIdleActivity, type IdleRole } from "./lib/idle-session";
import { useIdleSession, type IdleEndReason } from "./lib/use-idle-session";
import IdleSessionWarning from "./components/IdleSessionWarning";
import { useDesktopNavigation } from "./lib/use-desktop-navigation";
import RailTooltip from "./components/RailTooltip";
import { FirmWatermark } from "./components/FirmWatermark";
import FirmLogoUpload from "./components/FirmLogoUpload";
import FirmLogo from "./components/FirmLogo";
import DocumentAntet from "./components/DocumentAntet";
import { documentCssVariables } from "./lib/document-style";
import { ValidatedNumberInput } from "./components/ValidatedNumberInput";
import type { LogoChoice } from "./lib/logo-background";
import { linkedGlassFinanceEntries, glassPaymentAccountId, recordedGlassJobCosts } from "./lib/glass-finance";
import { referenceMaterialPlan } from "./lib/giosafe-materials";
import { ReferenceMaterialPanel } from "./components/ReferenceMaterialPanel";
import { GioSafeCostCalculator } from "./components/GioSafeCostCalculator";
import { glassOrderCatalogRate } from "./lib/glass-order-catalog";
import { GioSafeCatalogPanel } from "./components/GioSafeCatalogPanel";
import { fetchGioSafeCatalog, saveGioSafeCatalog, resetGioSafeCatalog, type GioSafeCatalogSnapshot } from "./lib/giosafe-catalog-store";
import type { GioSafePriceCatalog } from "./lib/giosafe-price-catalog";
import { matchingDocumentReference, selectedDocumentReference, referenceSeriesLabel, documentReferenceNote, documentReferenceGlassFeature } from "./lib/document-reference";
import { quoteItemFieldErrors } from "./lib/form-validation";
import { GlassMeasurementGuide } from "./components/GlassMeasurementGuide";
import { ManualManufacturingPanel } from "./components/ManualManufacturingPanel";
import { carryManualCutList, manualCutListStatus, manualFacadeFingerprint, normalizeManualCutList, type ManualCutList } from "./lib/manual-cut-list";
import React, { Suspense, lazy, useState, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { supabase, isSupabaseConfigured } from "./lib/supabase";
import AdminPanel, { type AdminAudit, type AdminFirm, type AdminFirmTombstone, type AdminBrandSettings, type AdminUiSettings } from "./AdminPanel";
import "./admin.css";
import "./admin-shadcn.css";
import { buildBackup, parseBackup, mergeFinanceRestore, mergeExtrasRestore } from "./lib/backup";
import type { FinanceTab } from "./finance/FinanceModule";
import type { MoneyIntent } from "./finance/MoneyDialog";
// Ön muhasebe ekranları ayrı parça (chunk) olarak yüklenir; ilk açılış ve giriş hızlanır.
const FinanceModule = lazy(() => import("./finance/FinanceModule").then((m) => ({ default: m.FinanceModule })));
const GlassOrderModule = lazy(() => import("./glass/GlassOrderModule").then((m) => ({ default: m.GlassOrderModule })));
const StatsModule = lazy(() => import("./stats/StatsModule").then((m) => ({ default: m.StatsModule })));
const CalendarModule = lazy(() => import("./calendar/CalendarModule").then((m) => ({ default: m.CalendarModule })));
const FinanceLockedCard = lazy(() => import("./finance/FinanceModule").then((m) => ({ default: m.FinanceLockedCard })));
const StatementSheet = lazy(() => import("./finance/FinanceModule").then((m) => ({ default: m.StatementSheet })));
const MoneyDialog = lazy(() => import("./finance/MoneyDialog").then((m) => ({ default: m.MoneyDialog })));
function FinanceChunkFallback({ overlay = false }: { overlay?: boolean }) {
  return <div className={overlay ? "no-print fixed inset-0 z-[70] bg-black/60 flex items-center justify-center" : "max-w-[1440px] mx-auto px-3 sm:px-6 py-10 flex justify-center"} role="status" aria-live="polite"><span className="mh-spinner-row"><span className="mh-spinner" aria-hidden="true" />Ön muhasebe yükleniyor…</span></div>;
}
import { EMPTY_EXTRAS, accountBalances, activeAccounts, cancelJobInstallments, collectibleInstallments, chequePortfolioId, computeReceivables, defaultAccountId as defaultFinanceAccountId, depositEntriesToCreate, isLocked, installmentRemaining, reconcileInstallmentPayments, signedAmount, effectiveFinanceEntries, buildOutgoingChequeSettlement, chequeEntryFieldsChanged, recurringToGenerate, todayTR, type FinanceEntry, type FinanceExtras } from "./finance/model";
import type { MoneyExtra } from "./finance/MoneyDialog";
import { ExportMenu } from "./finance/ExportMenu";
import { buildFullExport } from "./finance/fullExport";
import { EXTRA_TABLES, entryFromRow, extrasFromSnapshot, mergeCloudWithLocal } from "./finance/cloud";
import { createReceiptApi } from "./finance/receipts";
import "./finance/finance.css";
import { friendlyErrorMessage } from "./lib/friendly-error";
import { calcQuoteTotals as calcQuoteTotalsPure, clampQuoteDiscount, calcQuoteLineTotal, calcQuoteLaborTotal, resolveQuoteRoundingPolicy, type QuoteRoundingPolicy, resolveQuoteVatRate, isValidQuoteVatRate } from "./lib/pricing";
import { studioProfit, readCostEstimate, costSignature, planStudioTargetPrices } from "./lib/studio-profit";
import { automaticGioSafeCost } from "./lib/giosafe-automatic-cost";
import {DEFAULT_GIOSAFE_PROCUREMENT,normalizeGioSafeProcurement,type GioSafeProcurement} from "./lib/giosafe-procurement";
import {GioSafeProcurementFields} from "./components/GioSafeProcurementFields";
import { gioSafeRequiresExplicitMaterial } from "./lib/giosafe-consumption-cost";
import { applyProfitMargin, calcLaborCost, type LaborKind, nextProjectCode, normalizeWorkshopSettings, profitPctForTier, readWorkshopSettings, writeWorkshopSettings, type ProfitTier, type WorkshopSettings } from "./lib/workshop-settings";
import { estimateItemCostPerM2, quoteMatchesSearch, quoteMatchesSystem } from "./lib/quote-profit";
import { commitGlassOrderCloud, commitGlassPaymentCloud, fetchGlassCloud, mergeGlassCloud, readLocalGlassBundle, syncGlassCloud, writeLocalGlassBundle } from "./lib/glass-store";
import { quoteGlassEstimates, buildGlassOrderFromQuote, findLiveGlassOrderForQuote, normalizeGlassOrder, normalizeGlassPayment, normalizeSupplierPrice, matchSupplierPrice, hasRecordedGlassCost, orderBalance, supplierPayableTotal, type GlassOrder, type GlassOrderPayment, type GlassSupplierPrice } from "./lib/glass-order";
import { WorkshopSettingsCard } from "./glass/WorkshopSettingsCard";
import { QuoteFilters, QuoteMoney, type QuoteStatusFilter } from "./glass/QuoteFilters";
import { AUTH_MODE, SESSION_RENEW_MESSAGE, authSessionMatches, clearAppSession, currentAuthUsername, readAppSession, readAuthSession, routeAllowed, signInTenant, signOutTenant, writeAppSession } from "./lib/auth";
import { overlayQueuedRecords } from "./lib/sync-plan";
import { ACCENT_PRESETS, DEFAULT_ACCENT_ID, PRODUCT_BRAND, brandCssVars, firmInitials, normalizeHexColor, resolveFirmAccent, salesWhatsAppUrl } from "./lib/brand";
import { reloadForBuild, startVersionWatch } from "./lib/version-check";
import { relativeDayLabel, summarizeHome } from "./lib/home-summary";
import { HOME_KPIS } from "./lib/member-home";
import { OutputModeToggle } from "./components/OutputModeToggle";
import { projectSiteQuote, siteIdentity, type OutputMode } from "./lib/site-output";
import { formatPhoneDisplay, persistPhone, telHref, whatsappHref as buildWhatsAppHref } from "./lib/phone";
import { fitFacadeDimensions } from "./lib/document-layout";
import { planQuoteDocument, normalizeQuoteTerms, quoteFlowOverflow, assertQuoteDocumentFits } from "./lib/quote-pages";
import { defaultOpeningDirection, giyotinPanelRole, normalizeOpeningDirection, openingFieldLabel, openingOptions, openingSummary, panelFieldLabel, surmePanelRole } from "./lib/system-opening";
import { renameCustomerRecords } from "./lib/customer-rename";
import { cleanCustomerName, customerNameCollision, customerNameKey, mergeContactAddress, resolveQuoteCustomer } from "./lib/customer-identity";
import { quoteItemsForSave, preserveQuoteState, withQuoteRevision, unpackWorkflowMeta, PRODUCTION_STAGES, projectActions, quoteStatusOnSave, quoteInFormsFilter, formsDocumentAccess } from "./lib/quote-workflow";
import { readQuoteDraft, saveQuoteDraft, removeQuoteDraft, type QuoteDraft } from "./lib/quote-draft";
import { LEGAL_DEFAULTS } from "./config/legal";
import { downloadPdfFile } from "./lib/glass-order-pdf";
import { WorkOverview } from "./components/WorkOverview";
import "./customer-first.css";
import { formatTabBadge } from "./lib/quote-badge";
import { generateQuotePdf, printQuoteFallback } from "./lib/quote-pdf";
import { PreparedPdfActions } from "./components/PreparedPdfActions";
import { ProjectDocumentDialog } from "./components/ProjectDocumentDialog";
import type { ProjectDocumentKind } from "./lib/project-documents";
import { A4PreviewFit } from "./components/A4PreviewFit";
import { readQuoteDeliveryDate, stripPackedDeliveryDate, unpackQuoteDeliveryDate, withQuoteDeliveryDate } from "./lib/quote-schedule";
import { DEFAULT_MEMBER_THEME, normalizeMemberTheme, applyOpaqueAppearance } from "./lib/member-theme";
import Landing from "./components/Landing";
import LegalPage, { LegalLinks } from "./components/LegalPage";
import CookieBanner from "./components/CookieBanner";
import DemoRequestDialog, { OPEN_DEMO_EVENT, openDemoDialog } from "./components/DemoRequestDialog";
import { MemberAnnouncements, TermsGate } from "./components/MemberExtras";
import { parseLegalHash, TERMS_VERSION, type LegalDoc } from "./config/legal";
import { analyticsAllowed, CONSENT_EVENT } from "./lib/consent";
import { acceptTerms, dismissAnnouncement, memberBootstrap, recordMemberEvent, reportLoginFailed, type MemberAnnouncement } from "./lib/member-api";
import "./extras.css";
import "./landing.css";
import { mergeStoredSettings, isOnboardingDone, headerCompanyName } from "./lib/onboarding";
import { defaultMarhLabRoute, parseMarhLabRoute, resolveOpeningRoute, serializeMarhLabRoute, type MarhLabRoute } from "./lib/route";
import { hasRememberedUsername, migrateRememberedLogin, readRememberedUsername, writeRememberedUsername } from "./lib/remember-login";
const routeOverlayIsOnboarding = () => { try { return new URLSearchParams(window.location.hash.split("?")[1] || "").get("overlay") === "onboarding"; } catch { return false; } };
import {
  customerFromCloud,
  fetchAdminTenants,
  fetchTenant,
  fetchTenantSnapshot,
  flushCloudQueue,
  persistTenants,
  publishSyncStatus,
  quoteFromCloud,
  settingsFromCloud,
  subscribeToCloudQueue,
  subscribeToCloudQueueStatus,
  retryFailedCloudJobs,
  markTombstonesSent,
  rememberSyncedFinanceRows,
  type CloudQueueStatus,
  syncTenantSnapshot,
  tenantFromCloud,
  uploadFirmLogo,
  fetchAdminAuditLogs,
  createAdminAuditSession,
  fetchAdminFirmSummaries,
  fetchSiteAnalytics,
  clearAdminAudits,
  revokeAdminSessions,
  type SiteAnalyticsRange,
  trackSiteVisit,
  writeAdminAuditLog,
  publishTenantMutation,
  subscribeToTenantMutations,
  fetchTenantForLegacyLogin,
  fetchTenantSnapshotAsAdmin,
  setAdminTenantPassword,
  rememberSyncedTenantRows,
  hasAdminAuditSession, clearAdminAuditSession,
  readQueuedRows,
  reportCloudAuthFailure,
  subscribeToAuthRequired,
  readSyncedFinanceIds,
  readQueuedIds,
  readSyncedExtraIds,
  rememberSyncedFinanceExtras,
} from "./lib/cloud-sync";
import {
  Plus,
  Clock,
  CheckCircle2,
  Users,
  Settings,
  Printer,
  FileText,
  Trash2,
  Copy,
  Send,
  Search,
  X,
  Check,
  Phone,
  MapPin,
  Eye,
  EyeOff,
  Compass,
  Play,
  Pause,
  Edit3,
  Sparkles,
  LogOut,
  Upload,
  MessageCircle,
  Lock,
  AlertTriangle,
  ArrowRight,
  Layers,
  ShieldCheck,
  Zap,
  Smartphone,
  Calculator,
  Download,
  DatabaseBackup,
  WalletCards,
  Menu,
  PanelLeftClose, PanelLeftOpen, LayoutDashboard,
  ArrowLeft,
  BarChart3,
  CalendarDays,
  Bug,
  Sun, Moon,
} from "lucide-react";

const APP_HISTORY_KEY = "__marhlab_app_route";

function openingSession() {
  const tenantSession = readAppSession();
  const adminSession = hasAdminAuditSession();
  return {
    tenantAllowed: routeAllowed("member", { tenantSession, adminSession, supportSession: false }),
    adminAllowed: adminSession,
  };
}

// ============================================================================
// 1. KURUMSAL SABİTLER, CAM BALKON SİSTEM VİTRİNİ & MÜHENDİSLİK KATALOĞU
// ============================================================================

// White-label defaults: no firm-specific name, contact or watermark is baked in. A signed-in
// firm's own values come from its tenant row, tenant_settings and local settings.
// NOTE: "username" is only the legacy localStorage key prefix used before multi-tenant login;
// it is kept unchanged so devices of the original firm keep their exact restore path.
const trDate = (value: unknown) => { const m = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "." + m[2] + "." + m[1] : String(value || ""); };
const QUOTE_STATUS_LABELS: Record<string, string> = { pending: "Onay bekliyor", approved: "Onaylandı", archived: "Arşiv", rejected: "Reddedildi" };
export function quoteExportRows(list: any[], total: (q: any) => number) {
  return [["Teklif no", "Tarih", "Müşteri", "Telefon", "Proje", "Durum", "Tutar", "Aşama", "Kalem sayısı"], ...list.map((q) => [q.orderCode || "", trDate(q.date || q.createdAt), q.customerName || "", q.customerPhone || "", q.projectTitle || "", QUOTE_STATUS_LABELS[q.status] || q.status || "", Math.round((total(q) || 0) * 100) / 100, q.productionStage || "", Array.isArray(q.items) ? q.items.length : 0])];
}
export function customerExportRows(list: any[]) {
  return [["Müşteri", "Telefon", "Adres", "Not", "Kayıt tarihi"], ...list.map((c) => [c.name || "", c.phone || "", (Array.isArray(c.addresses) ? c.addresses.join(" | ") : c.address || ""), c.notes || "", trDate(c.createdAt)])];
}

const DEFAULT_FIRM_SETTINGS = {
  username: "kondes_metal",
  companyName: "",
  tagline: "Profesyonel Katlanır, Giyotin, Sürme ve Isıcamlı Cam Balkon Sistemleri",
  // Yetkili adı ve telefon firma kaydından / ayarlardan gelir; kaynakta kişisel veri tutulmaz.
  ownerName: "",
  phone: "",
  email: "",
  address: "",
  orderPrefix: "PRJ",
  nextOrderNumber: 797,
  aluminumKgPrice: 450,
  defaultProfitMargin: 84.24,
  vatRate: 20,
  logoUrl: "",
  watermarkText: "",
  watermarkOpacity: 0.07,
  cityTariffs: [{ city: "Merkez", unitPrice: 13300, travel: 0 }],
  dailyAllowance: 1500,
  showClassicSignatures: false,
  memberTheme: DEFAULT_MEMBER_THEME,
  memberAccentTheme: "blue",
  // Custom firm accent (#rrggbb). Synced to tenant_settings.brand_color so every device shows it.
  brandColor: "",
  // Ön muhasebe: KDV ayrı takip edilsin mi (varsayılan kapalı; tutarlar KDV dahil).
  financeVatEnabled: false,
  financeDefaultVatRate: 20,
  // Dönem kapama (bu tarih dahil öncesi kilitli) ve tahsilat makbuzu öneki.
  financeLockedUntil: "",
  financeReceiptPrefix: "MKB",
  glassPricePerM2: 850,
  onboardingCompleted: false,
  cityDistrict: "",
  termsTemplate: `krom kaplama çelik zincir tahrik sistemi
mosel marka tüp motor ve uzaktan kumanda
silinebilir özellikli hareketli kanatlar
iki yıl mekanik ve iki yıl motor garantisi
%100'e kadar su ve rüzgar sızdırmazlık garantisi`,
};

// Ana Ekran (MARH-LAB SaaS Pazarlama Vitrini) - Sadece Cam Balkon Odaklı 5 Sistem
const SHOWCASE_SYSTEMS = [
  {
    id: "katlanir",
    tabTitle: "Katlanır Cam",
    seriesName: "Alya™ Seri",
    mechanismLabel: "TS EN 12519 • KÖŞE PARK MEKANİZMASI",
    mechanismNote: "Kanatlar ray içinde sola kayar ve köşede 90° kitap yaprağı gibi katlanır",
    heroTitle: "Cam Balkon İşletmeniz İçin Akıllı Teklif ve 3D CAD Yazılımı",
    heroDescription:
      "Ölçüleri girin; Alya™ Katlanır, Giyotin, Sürme ve Xena™ Isıcamlı sistemler için saniyeler içinde ISO 128 teknik çizimli, maliyet hesaplı ve firmanıza özel antetli PDF teklifinizi hazırlayıp WhatsApp'tan gönderin.",
    badges: ["30 Saniyede PDF Teklif", "Otomatik CAD Kesit Çizimi", "WhatsApp Hızlı Paylaşım"],
  },
  {
    id: "giyotin",
    tabTitle: "Giyotin Motorlu",
    seriesName: "Giosafe™ Seri",
    mechanismLabel: "ZİNCİRLİ DİKEY MOTOR HAREKETİ",
    mechanismNote: "Alt cam sabit korkuluk kalır; üst hareketli camlar dikey aşağı toplanır",
    heroTitle: "Motorlu Giyotin Sistemlerde Sıfır Hata Metraj ve Teknik Çizim",
    heroDescription:
      "Cam adedine göre sabit korkuluk ve hareketli üst panelleri otomatik bölen, motor kutusu ve zincir detayını teklif formuna işleyen akıllı cam balkon mühendislik altyapısı.",
    badges: ["Otomatik Cam Bölme", "Motor & Zincir Detayı", "Anlık m² & Kâr Hesabı"],
  },
  {
    id: "surme",
    tabTitle: "Eşiksiz Sürme",
    seriesName: "Linea™ Seri",
    mechanismLabel: "ÇOK RAYLI TELESKOPİK SÜRGÜ",
    mechanismNote: "Kanatlar paralel ray kademelerinde yatay kayarak sabit kanat arkasında toplanır",
    heroTitle: "Sürme ve Eşiksiz Sistemlerde Çoklu Cephe & Şantiye Yönetimi",
    heroDescription:
      "Tek bir müşteri teklifine ister 2 balkon ister 30 dairelik müteahhit cephesi ekleyin; ray kademeleri ve yatay kayma yönleri teknik çizime otomatik yansısın.",
    badges: ["Çoklu Balkon Sepeti", "Ray Kademe Çizimi", "A-Z Müşteri & Şantiye Arşivi"],
  },
  {
    id: "isicamli",
    tabTitle: "Xena™ Isıcamlı",
    seriesName: "Xena™ Seri",
    mechanismLabel: "ISI BARİYERLİ ÇİFT CAM KESİT",
    mechanismNote: "4+16+4 ısıcam ve EPDM çift conta ile yalıtımlı köşe park mekaniği",
    heroTitle: "Xena™ Isıcamlı Sistemlerde Otomatik Cam & Profil Fark Hesabı",
    heroDescription:
      "8mm temperliden 4+16+4 konfor ısıcam seçeneklerine, antrasit griden ahşap desene kadar tüm profil ve cam farklarını tek tıkla hesaplayıp müşterinize sunun.",
    badges: ["4+16+4 Isıcam Hesabı", "Profil Renk Simülasyonu", "Provizyon & Onay Takibi"],
  },
  {
    id: "kose",
    tabTitle: "Köşe Dönüşlü",
    seriesName: "Gold™ Panorama",
    mechanismLabel: "90° / 135° AÇILI CEPHE BİRLEŞİMİ",
    mechanismNote: "L ve U tipi balkonlarda köşe dönüş profili ile kesintisiz panoramik açılım",
    heroTitle: "L ve U Tipi Açılı Balkonlarda Profesyonel Mühendislik Sunumu",
    heroDescription:
      "Köşe dönüş açılarını girin; Cametrik iki cepheyi yan yana köşe profiliyle çizsin, müşterinize güven veren kurumsal teklif formunu A4 sayfalarda hazırlasın.",
    badges: ["L & U Balkon Desteği", "A4 PDF · Otomatik Sayfalama", "Firma Logo & Filigran"],
  },
];

// Teklif Stüdyosu Cam Balkon Kategorileri ve Serileri (Sadece Cam Balkon Odaklı)
const SYSTEM_CATEGORIES = ["Katlanır", "Giyotin", "Sürme", "Isıcamlı"];

const SYSTEM_SERIES = [
  {
    id: "alya-katlanir",
    category: "Katlanır",
    code: "AL-80",
    name: "Alya™ Katlanır Cam Balkon Serisi (3.4 kg/m²)",
    shortName: "Alya™ Katlanır Cam Balkon Serisi",
    weightPerM2: 3.4,
    baseCostPerM2: 2730,
    defaultUnitPrice: 5214,
    mechType: "katlanir",
  },
  {
    id: "gold-katlanir",
    category: "Katlanır",
    code: "GL-10",
    name: "Gold™ Eşiksiz Vitrin Katlanır Seri (3.8 kg/m²)",
    shortName: "Gold™ Eşiksiz Katlanır Seri",
    weightPerM2: 3.8,
    baseCostPerM2: 3050,
    defaultUnitPrice: 5690,
    mechType: "katlanir",
  },
  {
    id: "giosafe-giyotin",
    category: "Giyotin",
    code: "GS-110",
    name: "Giosafe™ Motorlu Giyotin Seri (5.6 kg/m²)",
    shortName: "Giosafe™ Motorlu Giyotin Seri",
    weightPerM2: 5.6,
    baseCostPerM2: 8400,
    defaultUnitPrice: 13300,
    mechType: "giyotin",
  },
  {
    id: "vela-giyotin",
    category: "Giyotin",
    code: "VL-130",
    name: "Vela™ Zincirli Ağır Hizmet Giyotin (6.1 kg/m²)",
    shortName: "Vela™ Ağır Hizmet Giyotin Seri",
    weightPerM2: 6.1,
    baseCostPerM2: 9100,
    defaultUnitPrice: 15800,
    mechType: "giyotin",
  },
  {
    id: "slide-leon-surme", category: "Sürme", code: "SL-4R", name: "Slide Leon · Eşikli 4 raylı sürme", shortName: "Slide Leon Seri", weightPerM2: 4.96, baseCostPerM2: 2291.24, defaultUnitPrice: 8500, mechType: "surme",
  },
  {
    id: "linea-surme",
    category: "Sürme",
    code: "LN-5R",
    name: "Linea™ 5 Raylı Eşiksiz Sürme Seri (3.9 kg/m²)",
    shortName: "Linea™ Eşiksiz Sürme Seri",
    weightPerM2: 3.9,
    baseCostPerM2: 3150,
    defaultUnitPrice: 5890,
    mechType: "surme",
  },
  {
    id: "panorama-surme",
    category: "Sürme",
    code: "PN-3R",
    name: "Panorama™ Kilitli Sürme Seri (3.6 kg/m²)",
    shortName: "Panorama™ Kilitli Sürme Seri",
    weightPerM2: 3.6,
    baseCostPerM2: 2950,
    defaultUnitPrice: 5490,
    mechType: "surme",
  },
  {
    id: "xena-isicam",
    category: "Isıcamlı",
    code: "XN-32",
    name: "Xena™ Isıcamlı Katlanır Seri (4.8 kg/m²)",
    shortName: "Xena™ Isıcamlı Katlanır Seri",
    weightPerM2: 4.8,
    baseCostPerM2: 4100,
    defaultUnitPrice: 7490,
    mechType: "isicamli",
  },
  {
    id: "thermo-surme",
    category: "Isıcamlı",
    code: "TH-28",
    name: "Thermo™ Isıcamlı Sürme Seri (5.1 kg/m²)",
    shortName: "Thermo™ Isıcamlı Sürme Seri",
    weightPerM2: 5.1,
    baseCostPerM2: 4450,
    defaultUnitPrice: 7990,
    mechType: "surme",
  },
];

const GLASS_OPTIONS = [
  { id: "8mm", label: "8mm Temperli + Rodaj", short: "8mm Cam Temper+Rodaj" },
  { id: "10mm", label: "10mm Temperli + Rodaj", short: "10mm Cam Temper+Rodaj" },
  { id: "4+12+4", label: "4+12+4 Isıcam Temper+Rodaj", short: "4+12+4 Cam Temper+Rodaj" },
  { id: "4+22+4", label: "4+22+4 Isıcam Temper+Rodaj", short: "4+22+4 Cam Temper+Rodaj" },
  { id: "4+16+4", label: "4+16+4 Konfor Isıcam", short: "4+16+4 Konfor Isıcam" },
];

const GLASS_COLORS = [
  { id: "Şeffaf", label: "Şeffaf", fill: "#bae6fd", opacity: 0.32, stroke: "#0284c7" },
  { id: "Füme", label: "Füme", fill: "#475569", opacity: 0.44, stroke: "#1e293b" },
  { id: "Şeffaf+Füme", label: "Şeffaf+Füme", fill: "#8bc6dc", opacity: 0.72, stroke: "#4f8198" },
  { id: "Füme+Şeffaf", label: "Füme+Şeffaf", fill: "#8bc6dc", opacity: 0.72, stroke: "#4f8198" },
  { id: "Füme+Füme", label: "Füme+Füme", fill: "#475569", opacity: 0.72, stroke: "#1e293b" },
  { id: "Bronz", label: "Bronz", fill: "#92400e", opacity: 0.36, stroke: "#78350f" },
  { id: "Mavi", label: "Reflekte Mavi", fill: "#0369a1", opacity: 0.38, stroke: "#075985" },
  { id: "Yeşil", label: "Reflekte Yeşil", fill: "#047857", opacity: 0.35, stroke: "#065f46" },
  { id: "Buzlu", label: "Buzlu / Kumlu", fill: "#cbd5e1", opacity: 0.72, stroke: "#64748b" },
];

const ALUMINUM_COLORS = [
  { id: "Antrasit Gri", fill: "#334155", stroke: "#0f172a", labelColor: "#ffffff" },
  { id: "Siyah", fill: "#0f172a", stroke: "#000000", labelColor: "#ffffff" },
  { id: "Bronz", fill: "#5c3a21", stroke: "#29180c", labelColor: "#ffffff" },
  { id: "Eloksal Gümüş", fill: "#94a3b8", stroke: "#475569", labelColor: "#0f172a" },
  { id: "RAL 9016 Beyaz", fill: "#f1f5f9", stroke: "#334155", labelColor: "#0f172a" },
  { id: "Ahşap Desen", fill: "#854d0e", stroke: "#422006", labelColor: "#ffffff" },
];

const SITE_OUTPUT_CATALOG = {
  series: SYSTEM_SERIES, glass: GLASS_OPTIONS, glassColors: GLASS_COLORS, aluminumColors: ALUMINUM_COLORS,
};

const ANGLE_OPTIONS = [
  { value: 0, label: "Düz Cephe (0°)" },
  { value: 90, label: "90° Köşe Dönüş" },
  { value: 135, label: "135° Açılı Dönüş" },
  { value: 45, label: "45° Açılı Dönüş" },
];

const VALIDITY_PILLS = [3, 5, 7, 10, 15, 30];

// Örnek müşteri verisi kaynakta tutulmaz; ilk açılışta liste boştur.
const INITIAL_CUSTOMERS: any[] = [];

const INITIAL_QUOTES = [
  {
    id: "q-796",
    orderCode: "PRJ-796",
    date: "23 Kas 2026",
    projectTitle: "Motorlu Giyotin",
    customerName: "Örnek Müşteri",
    customerPhone: "",
    customerAddress: "",
    status: "pending",
    productionStage: "Üretimde",
    vatIncluded: false,
    showValidity: true,
    validityDays: 7,
    discountPercent: 0,
    terms: DEFAULT_FIRM_SETTINGS.termsTemplate,
    items: [
      {
        id: "item-1",
        facadeName: "1. Salon Teras Cephesi",
        seriesId: "giosafe-giyotin",
        seriesName: "Giosafe™ Motorlu Giyotin Seri",
        seriesCode: "GS-110",
        mechType: "giyotin",
        widthCm: 560,
        heightCm: 240,
        panels: 3,
        angleDeg: 0,
        quantity: 1,
        glassType: "4+12+4",
        glassColor: "Şeffaf+Füme",
        aluminumColor: "Antrasit Gri",
        motorized: true,
        unitPrice: 13300,
      },
    ],
  },
  {
    id: "q-795",
    orderCode: "PRJ-795",
    date: "20 Kas 2026",
    projectTitle: "Katlanır Cam Balkon",
    customerName: "Ahmet Yılmaz",
    customerPhone: "0532 418 72 10",
    customerAddress: "Örnek Mah. Demo Cad. No:1",
    status: "approved",
    productionStage: "Montajda",
    vatIncluded: false,
    showValidity: true,
    validityDays: 7,
    discountPercent: 0,
    terms: DEFAULT_FIRM_SETTINGS.termsTemplate,
    items: [
      {
        id: "item-2",
        facadeName: "1. Ön Balkon",
        seriesId: "alya-katlanir",
        seriesName: "Alya™ Katlanır Cam Balkon Serisi",
        seriesCode: "AL-80",
        mechType: "katlanir",
        widthCm: 490,
        heightCm: 230,
        panels: 7,
        angleDeg: 0,
        quantity: 1,
        glassType: "8mm",
        glassColor: "Füme",
        aluminumColor: "Antrasit Gri",
        motorized: false,
        unitPrice: 5214,
      },
    ],
  },
];

// ============================================================================
// 2. YARDIMCI BİLEŞENLER: iOS SWITCH & ANA EKRAN CAM BALKON SİSTEM VİTRİNİ
// ============================================================================

function readableError(error: unknown, fallback = "Beklenmeyen hata") {
  const value = error as any;
  const code = String(value?.code || value?.status || "");
  const raw = error instanceof Error ? error.message : typeof error === "string" ? error : String(value?.message || "");
  const text = raw || (value && typeof value === "object" ? (() => { try { return JSON.stringify(value); } catch { return ""; } })() : "");
  const lower = text.toLocaleLowerCase("tr");
  if (code === "42501" || lower.includes("42501") || lower.includes("permission denied") || lower.includes("row-level security")) {
    return "Bulut erişim izni reddedildi (42501). Uygulama güvenli yerel modda devam ediyor; Supabase tabloları için uygun GRANT/RLS politikalarını kontrol edin.";
  }
  if (code === "42P01" || code === "PGRST205" || lower.includes("relation") && lower.includes("does not exist") || lower.includes("table") && lower.includes("not found")) {
    return "Supabase tablosu bulunamadı veya erişilemiyor. Uygulama yerel modda devam ediyor; gerekli tablo/migration ve yetkileri kontrol edin.";
  }
  return text && text !== "[object Object]" ? text : fallback;
}

function NumericInput({ value, onChange, fallback = 0, live = false, ...props }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(value === undefined || value === null ? "" : String(value));
  useEffect(() => {
    if (document.activeElement !== inputRef.current) setDraft(value === undefined || value === null ? "" : String(value));
  }, [value]);
  return <input ref={inputRef} {...props} type="number" value={draft} onChange={(event) => { const next = event.target.value; setDraft(next); if (live) onChange(next.trim() && Number.isFinite(Number(next)) ? Number(next) : fallback); }} onBlur={() => {
    const parsed = Number(draft);
    const next = draft.trim() === "" || !Number.isFinite(parsed) ? fallback : parsed;
    if (!Object.is(next, value)) onChange(next);
  }} />;
}

function IOSSwitch({ checked, onChange, label, sublabel = "", compact = false, disabled = false }) {
  return (
    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={"lg-switch" + (checked ? " is-on" : "") + (compact ? " is-compact" : "")}
      >
        <span className="lg-switch-thumb" />
      </button>
      <div className="flex flex-col text-left">
        <span className="text-xs font-medium text-slate-200 leading-tight">{label}</span>
        {sublabel && <span className="text-[10px] text-slate-400 leading-tight">{sublabel}</span>}
      </div>
    </label>
  );
}

function ShowcaseSystemAnimation({ systemId, openness }) {
  const ratio = Math.max(0, Math.min(100, openness)) / 100;
  const frameLeft = 76;
  const frameTop = 46;
  const frameWidth = 448;
  const frameHeight = 188;

  return (
    <svg viewBox="0 0 600 280" className="w-full h-auto block select-none">
      <defs>
        <linearGradient id="glassGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.34" />
          <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#0284c7" stopOpacity="0.32" />
        </linearGradient>
      </defs>

      <text
        x="300"
        y="24"
        textAnchor="middle"
        fontSize="10"
        fontWeight="700"
        letterSpacing="2.2"
        fill="#f59e0b"
      >
        CAMETRİK • GERÇEK ZAMANLI CAM BALKON SİMÜLASYONU
      </text>

      {/* Dış Alüminyum Ana Kasa Çerçevesi */}
      <rect
        x="68"
        y="38"
        width="464"
        height="204"
        rx="4"
        fill="#0b1220"
        stroke="#475569"
        strokeWidth="6"
      />
      <line x1="74" y1="44" x2="526" y2="44" stroke="#94a3b8" strokeWidth="1.5" />
      <line x1="74" y1="236" x2="526" y2="236" stroke="#94a3b8" strokeWidth="1.5" />
      <rect x="54" y="242" width="492" height="8" rx="3" fill="#64748b" />

      {/* 1. KATLANIR, ISICAMLI (XENA) & KÖŞE DÖNÜŞLÜ CAM BALKON */}
      {(systemId === "katlanir" || systemId === "isicamli" || systemId === "kose") &&
        (() => {
          const count = 7;
          const closedW = frameWidth / count;
          return (
            <g>
              {systemId === "kose" && (
                <>
                  <rect
                    x={frameLeft + frameWidth * 0.57 - 4}
                    y={frameTop}
                    width="8"
                    height={frameHeight}
                    fill="#334155"
                    stroke="#f59e0b"
                    strokeWidth="1"
                  />
                  <text
                    x={frameLeft + frameWidth * 0.57}
                    y={frameTop + 14}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="800"
                    fill="#fbbf24"
                  >
                    90° KÖŞE
                  </text>
                </>
              )}
              {Array.from({ length: count }).map((_, i) => {
                const closedX = frameLeft + i * closedW;
                const parkX = frameLeft + 6 + i * 11;
                const panelProgress = Math.max(0, Math.min(1, ratio * 1.25 - i * 0.04));
                const currentX = closedX - (closedX - parkX) * panelProgress;
                const foldFactor = Math.max(0, (panelProgress - 0.55) / 0.45);
                const visualWidth = Math.max(11, closedW * (1 - foldFactor * 0.82));
                const skewY = foldFactor * -9;

                return (
                  <g
                    key={i}
                    transform={`translate(${currentX}, ${frameTop + 2}) skewY(${skewY})`}
                  >
                    <rect
                      x="0"
                      y="0"
                      width={visualWidth - 1.5}
                      height={frameHeight - 4}
                      fill="url(#glassGrad)"
                      stroke={systemId === "isicamli" ? "#38bdf8" : "#93c5fd"}
                      strokeWidth={systemId === "isicamli" ? "2" : "1.3"}
                    />
                    {systemId === "isicamli" && visualWidth > 18 && (
                      <rect
                        x="3"
                        y="3"
                        width={visualWidth - 7.5}
                        height={frameHeight - 10}
                        fill="none"
                        stroke="#f59e0b"
                        strokeOpacity="0.65"
                        strokeWidth="0.9"
                      />
                    )}
                    <circle cx="3" cy="6" r="2" fill="#f59e0b" />
                    <circle cx="3" cy={frameHeight - 10} r="2" fill="#f59e0b" />
                    {visualWidth > 22 && (
                      <line
                        x1="8"
                        y1="14"
                        x2={Math.min(visualWidth - 8, 26)}
                        y2="32"
                        stroke="#e0f2fe"
                        strokeOpacity="0.45"
                        strokeWidth="1.2"
                      />
                    )}
                  </g>
                );
              })}
            </g>
          );
        })()}

      {/* 2. MOTORLU GİYOTİN SİSTEM (Giosafe™) */}
      {systemId === "giyotin" &&
        (() => {
          const sashH = frameHeight / 3;
          const bottomY = frameTop + sashH * 2;
          const midY = frameTop + sashH + sashH * ratio;
          const topY = frameTop + sashH * 2 * ratio;

          return (
            <g>
              <rect x={frameLeft} y={frameTop} width="8" height={frameHeight} fill="#1e293b" />
              <rect
                x={frameLeft + frameWidth - 8}
                y={frameTop}
                width="8"
                height={frameHeight}
                fill="#1e293b"
              />
              <line
                x1={frameLeft + 4}
                y1={frameTop + 6}
                x2={frameLeft + 4}
                y2={frameTop + frameHeight - 6}
                stroke="#f59e0b"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
              <line
                x1={frameLeft + frameWidth - 4}
                y1={frameTop + 6}
                x2={frameLeft + frameWidth - 4}
                y2={frameTop + frameHeight - 6}
                stroke="#f59e0b"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />

              <g transform={`translate(${frameLeft + 9}, ${topY + 1})`}>
                <rect
                  width={frameWidth - 18}
                  height={sashH - 2}
                  fill="url(#glassGrad)"
                  stroke="#7dd3fc"
                  strokeWidth="1.4"
                />
              </g>

              <g transform={`translate(${frameLeft + 9}, ${midY + 1})`}>
                <rect
                  width={frameWidth - 18}
                  height={sashH - 2}
                  fill="url(#glassGrad)"
                  stroke="#bae6fd"
                  strokeWidth="1.5"
                />
              </g>

              <g transform={`translate(${frameLeft + 9}, ${bottomY + 1})`}>
                <rect
                  width={frameWidth - 18}
                  height={sashH - 2}
                  fill="url(#glassGrad)"
                  stroke="#f59e0b"
                  strokeWidth="1.8"
                />
                <text
                  x={(frameWidth - 18) / 2}
                  y={sashH / 2 + 4}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  fill="#fde68a"
                >
                  SABİT CAM KORKULUK MODÜLÜ
                </text>
              </g>
            </g>
          );
        })()}

      {/* 3. EŞİKSİZ SÜRME SİSTEM (Linea™) */}
      {systemId === "surme" &&
        (() => {
          const count = 4;
          const panelW = frameWidth / count;
          return Array.from({ length: count }).map((_, i) => {
            const closedX = frameLeft + i * panelW;
            const targetX = frameLeft + i * 8;
            const currentX = closedX - (closedX - targetX) * ratio;
            const railInsetY = i * 2;

            return (
              <g key={i} transform={`translate(${currentX}, ${frameTop + 2 + railInsetY})`}>
                <rect
                  width={panelW}
                  height={frameHeight - 4 - railInsetY * 2}
                  fill="url(#glassGrad)"
                  stroke={i === 0 ? "#f59e0b" : "#93c5fd"}
                  strokeWidth="1.5"
                />
                <rect x="0" y="0" width="4" height={frameHeight - 4 - railInsetY * 2} fill="#64748b" />
                <rect
                  x={panelW - 4}
                  y="0"
                  width="4"
                  height={frameHeight - 4 - railInsetY * 2}
                  fill="#64748b"
                />
                <line
                  x1="16"
                  y1="16"
                  x2="40"
                  y2="42"
                  stroke="#e0f2fe"
                  strokeOpacity="0.4"
                  strokeWidth="1.2"
                />
              </g>
            );
          });
        })()}

      <text x="300" y="268" textAnchor="middle" fontSize="10" fontWeight="600" fill="#94a3b8">
        KASA İÇİ MEKANİK SİMÜLASYON • %{Math.round(openness)} AÇILIM
      </text>
    </svg>
  );
}

// ============================================================================
// 3. FİLİGRAN & ISO 128 / TS EN 12519 DİNAMİK VEKTÖREL (SVG) TEKNİK ÇİZİM
// ============================================================================

/**
 * ISO 128, TS EN 12519 ve ISO 129-1 Standartlarında Dinamik Vektörel (SVG) Teknik Çizim Bileşeni
 */
function ISOTechnicalCADDrawing({ items, largeMode = false, whiteGlass = false }) {
  const safeItems = items && items.length > 0 ? items : [INITIAL_QUOTES[0].items[0]];
  const primaryItem = safeItems[0];

  const totalWidthMm = safeItems.reduce((acc, it) => acc + (Number(it.widthCm) || 0) * 10, 0);
  const maxHeightMm = Math.max(...safeItems.map((it) => (Number(it.heightCm) || 240) * 10));

  const alumSpec =
    ALUMINUM_COLORS.find((a) => a.id === primaryItem.aluminumColor) || ALUMINUM_COLORS[0];
  const glassSpec = whiteGlass
    ? { id: "white", label: "Beyaz", fill: "#ffffff", opacity: 1, stroke: "#94a3b8" }
    : (GLASS_COLORS.find((g) => g.id === primaryItem.glassColor) || GLASS_COLORS[0]);

  const hasKatlanir = safeItems.some(
    (it) => it.mechType === "katlanir" || it.mechType === "isicamli"
  );

  const vbWidth = 960;
  const drawTop = 40;
  const cornerGap = 18;
  const widths = safeItems.map(it => Math.max(1,(Number(it.widthCm) || 300)*10));
  const heights = safeItems.map(it => Math.max(1,(Number(it.heightCm) || 240)*10));
  const fitted = fitFacadeDimensions(widths, heights, 790, largeMode ? 330 : safeItems.length === 1 ? 235 : 170, cornerGap);
  const baseFrameH = fitted.height;
  const drawLeft = (vbWidth - fitted.width)/2;
  const vbHeight = Math.ceil(drawTop + baseFrameH + (hasKatlanir ? 95 : 48));
  const drawTotalW = fitted.width;
  let cursorX = drawLeft;
  const moduleLayouts = safeItems.map((it, idx) => {
    const modWidthMm = widths[idx], modHeightMm = heights[idx];
    const wPx = fitted.widths[idx], hPx = fitted.heights[idx];
    const yPx = drawTop + (baseFrameH - hPx);
    const xPx = cursorX;
    cursorX += wPx + cornerGap;
    return { item:it,index:idx,x:xPx,y:yPx,w:wPx,h:hPx,modWidthMm,modHeightMm };
  });
  const dimX = drawLeft - 42;

  const actualRightX =
    moduleLayouts.length > 0
      ? moduleLayouts[moduleLayouts.length - 1].x + moduleLayouts[moduleLayouts.length - 1].w
      : drawLeft + drawTotalW;

  return (
    <div className="border border-slate-300 rounded-md bg-white overflow-hidden">
      {/* Üst Teknik Başlık Bandı */}
      <div className="quote-cad-heading-band bg-[#e6eef1] text-[#26444c] px-3 py-1.5 flex flex-wrap justify-between items-center text-[9.5px]">
        <div className="quote-cad-heading-main flex items-center gap-2">
          <span className="quote-cad-heading-number px-1.5 py-0.2 rounded bg-[#d2e5df] text-[#254a43] font-black">
            1. ÇİZİM
          </span>
          <span className="font-bold tracking-wide uppercase ml-cad-heading">
            ÖLÇÜLÜ CEPHE GÖRÜNÜŞÜ
          </span>
        </div>
        <span className="quote-cad-heading-details text-[#47646b] font-semibold">
          Profil: {primaryItem.aluminumColor} • Cam: {primaryItem.glassType} ({primaryItem.glassColor})
        </span>
      </div>

      {/* Vektörel CAD Sahnesi */}
      <svg viewBox={`0 0 ${vbWidth} ${vbHeight}`} className="w-full h-auto block">
        <defs>
          <pattern id="isoCadGrid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#f1f5f9" strokeWidth="0.8" />
          </pattern>
          <pattern id="frostedGlass" width="8" height="8" patternUnits="userSpaceOnUse">
            <path d="M 0 8 L 8 0 M -2 2 L 2 -2 M 6 10 L 10 6" stroke="#94a3b8" strokeWidth="0.7" />
          </pattern>
        </defs>

        <rect x="0" y="0" width={vbWidth} height={vbHeight} fill="url(#isoCadGrid)" />

        {/* 1. ISO 129-1 ÜST TOPLAM GENİŞLİK ÖLÇÜ ÇİZGİSİ (mm) */}
        <line x1={drawLeft} y1="10" x2={drawLeft} y2={drawTop - 3} stroke="#0f172a" strokeWidth="1" />
        <line
          x1={actualRightX}
          y1="10"
          x2={actualRightX}
          y2={drawTop - 3}
          stroke="#0f172a"
          strokeWidth="1"
        />
        <line
          x1={drawLeft}
          y1="17"
          x2={actualRightX}
          y2="17"
          stroke="#0f172a"
          strokeWidth="1.2"
        />
        <polygon points={`${drawLeft},17 ${drawLeft + 8},14 ${drawLeft + 8},20`} fill="#0f172a" />
        <polygon
          points={`${actualRightX},17 ${actualRightX - 8},14 ${actualRightX - 8},20`}
          fill="#0f172a"
        />
        <rect
          x={(drawLeft + actualRightX) / 2 - 74}
          y="9"
          width="148"
          height="15"
          fill="#ffffff"
        />
        <text
          x={(drawLeft + actualRightX) / 2}
          y="20.5"
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="800"
          fill="#0f172a"
        >
          L = {totalWidthMm} mm ({safeItems.length} Cephe)
        </text>

        {/* 2. ISO 129-1 SOL YÜKSEKLİK ÖLÇÜ ÇİZGİSİ (mm) */}
        <line x1={dimX-10} y1={drawTop} x2={drawLeft - 5} y2={drawTop} stroke="#0f172a" strokeWidth="1" />
        <line
          x1={dimX-10}
          y1={drawTop + baseFrameH}
          x2={drawLeft - 5}
          y2={drawTop + baseFrameH}
          stroke="#0f172a"
          strokeWidth="1"
        />
        <line
          x1={dimX}
          y1={drawTop}
          x2={dimX}
          y2={drawTop + baseFrameH}
          stroke="#0f172a"
          strokeWidth="1.2"
        />
        <polygon points={`${dimX},${drawTop} ${dimX-3},${drawTop + 8} ${dimX+3},${drawTop + 8}`} fill="#0f172a" />
        <polygon
          points={`${dimX},${drawTop + baseFrameH} ${dimX-3},${drawTop + baseFrameH - 8} ${dimX+3},${
            drawTop + baseFrameH - 8
          }`}
          fill="#0f172a"
        />
        <text
          x={dimX-14}
          y={drawTop + baseFrameH / 2}
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="800"
          fill="#0f172a"
          transform={`rotate(-90 ${dimX-14} ${drawTop + baseFrameH / 2})`}
        >
          H = {maxHeightMm} mm
        </text>

        {/* 3. CEPHE MODÜLLERİ */}
        {moduleLayouts.map((mod) => {
          const { item, index, x, y, w, h, modWidthMm } = mod;
          const mAlum =
            ALUMINUM_COLORS.find((a) => a.id === item.aluminumColor) || alumSpec;
          const mGlass = whiteGlass ? glassSpec : (GLASS_COLORS.find((g) => g.id === item.glassColor) || glassSpec);
          const mMotorized = Boolean(item.motorized);
          const mType = item.mechType || "katlanir";
          const panelCount = Math.max(1, Math.min(14, Number(item.panels) || 3));

          const topBoxH = mMotorized ? 14 : 6;
          const bottomSillH = 6;
          const sideJambW = 6;
          const innerX = x + sideJambW;
          const innerY = y + topBoxH;
          const innerW = Math.max(20, w - sideJambW * 2);
          const innerH = Math.max(20, h - topBoxH - bottomSillH);

          return (
            <g key={item.id || index}>
              {safeItems.length > 1 && (
                <text
                  x={x + w / 2}
                  y={y - 4}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  fill="#334155"
                >
                  {item.facadeName}: {modWidthMm} mm
                </text>
              )}

              {/* Dış Alüminyum Kasa */}
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                fill={mAlum.fill}
                stroke={mAlum.stroke}
                strokeWidth="1.6"
              />

              {/* Motorlu Sistem Motor Kutusu & Zincir Sembolü */}
              {mMotorized && (
                <g>
                  <line
                    x1={x}
                    y1={y + topBoxH}
                    x2={x + w}
                    y2={y + topBoxH}
                    stroke="#f59e0b"
                    strokeWidth="1.2"
                  />
                  <circle
                    cx={x + 14}
                    cy={y + topBoxH / 2}
                    r="5"
                    fill="#f59e0b"
                    stroke="#0f172a"
                    strokeWidth="1"
                  />
                  <text
                    x={x + 14}
                    y={y + topBoxH / 2 + 2.8}
                    textAnchor="middle"
                    fontSize="7"
                    fontWeight="900"
                    fill="#0f172a"
                  >
                    M
                  </text>
                  <line
                    x1={x + 3}
                    y1={y + topBoxH}
                    x2={x + 3}
                    y2={y + h - bottomSillH}
                    stroke="#f59e0b"
                    strokeWidth="1.3"
                    strokeDasharray="3 2"
                  />
                  <line
                    x1={x + w - 3}
                    y1={y + topBoxH}
                    x2={x + w - 3}
                    y2={y + h - bottomSillH}
                    stroke="#f59e0b"
                    strokeWidth="1.3"
                    strokeDasharray="3 2"
                  />
                  <text
                    x={x + 25}
                    y={y + topBoxH / 2 + 3}
                    fontSize="7.5"
                    fontWeight="700"
                    fill={mAlum.labelColor}
                  >
                    {w < 220 ? "MOTOR" : "MOTOR KUTUSU & ZİNCİR TAHRİK"}
                  </text>
                </g>
              )}

              {/* A) GİYOTİN SİSTEM: Yatay Üst Üste Cam Bölme (Alt Sabit + Üst Hareketli) */}
              {mType === "giyotin" &&
                (() => {
                  const rowCount = Math.max(1, Math.min(14, panelCount));
                  const rowH = innerH / rowCount;
                  return Array.from({ length: rowCount }).map((_, rIdx) => {
                    const py = innerY + rIdx * rowH;
                    const role = giyotinPanelRole(item.openingDirection, rIdx, rowCount);
                    const referenceBottom = selectedDocumentReference(item) && rIdx === rowCount - 1;
                    const isFixed = role.fixed;
                    const midX = innerX + innerW / 2;
                    const midY = py + rowH / 2;

                    return (
                      <g key={rIdx}>
                        <rect
                          x={innerX}
                          y={py}
                          width={innerW}
                          height={rowH}
                          fill={mGlass.fill}
                          fillOpacity={mGlass.opacity}
                          stroke={mAlum.stroke}
                          strokeWidth="1.4"
                        />
                        {item.glassColor === "Buzlu" && (
                          <rect
                            x={innerX}
                            y={py}
                            width={innerW}
                            height={rowH}
                            fill="url(#frostedGlass)"
                          />
                        )}
                        <rect x={innerX} y={py} width={innerW} height="3" fill={mAlum.fill} />
                        <line
                          x1={innerX + 12}
                          y1={py + 7}
                          x2={innerX + 24}
                          y2={py + Math.min(rowH - 5, 19)}
                          stroke="#ffffff"
                          strokeOpacity="0.65"
                          strokeWidth="1.1"
                        />
                        <line
                          x1={innerX + 17}
                          y1={py + 7}
                          x2={innerX + 29}
                          y2={py + Math.min(rowH - 5, 19)}
                          stroke="#ffffff"
                          strokeOpacity="0.65"
                          strokeWidth="1.1"
                        />

                        {referenceBottom ? <text x={midX} y={midY+3} textAnchor="middle" fontSize="7.5" fontWeight="800" fill="#0f172a">ALT AÇILIR</text> : isFixed ? (
                          <g>
                            <polygon
                              points={`${midX},${midY - 7} ${midX - 7},${midY + 6} ${
                                midX + 7
                              },${midY + 6}`}
                              fill="none"
                              stroke="#0f172a"
                              strokeWidth="1.2"
                            />
                            <line
                              x1={midX - 4}
                              y1={midY + 1}
                              x2={midX + 4}
                              y2={midY + 1}
                              stroke="#0f172a"
                              strokeWidth="1.2"
                            />
                            <line
                              x1={midX}
                              y1={midY - 3}
                              x2={midX}
                              y2={midY + 5}
                              stroke="#0f172a"
                              strokeWidth="1.2"
                            />
                            <text
                              x={midX + 14}
                              y={midY + 3}
                              fontSize="7.5"
                              fontWeight="800"
                              fill="#0f172a"
                            >
                              SABİT
                            </text>
                          </g>
                        ) : (
                          <g>
                            <line
                              x1={midX}
                              y1={py + 6}
                              x2={midX}
                              y2={py + rowH - 5}
                              stroke="#0f172a"
                              strokeWidth="1.2"
                            />
                            {role.slide === "down" ? (
                              <polyline
                                points={`${midX - 4},${py + rowH - 9} ${midX},${py + rowH - 5} ${midX + 4},${py + rowH - 9}`}
                                fill="none"
                                stroke="#0f172a"
                                strokeWidth="1.2"
                              />
                            ) : (
                              <polyline
                                points={`${midX - 4},${py + 10} ${midX},${py + 6} ${midX + 4},${py + 10}`}
                                fill="none"
                                stroke="#0f172a"
                                strokeWidth="1.2"
                              />
                            )}
                          </g>
                        )}
                      </g>
                    );
                  });
                })()}

              {/* B) KATLANIR & ISICAMLI KATLANIR SİSTEM */}
              {(mType === "katlanir" || mType === "isicamli") &&
                (() => {
                  const colW = innerW / panelCount;
                  const foldRight = /sağ|sag/i.test(String(item.openingDirection || ""));
                  const foldCenter = /orta/i.test(String(item.openingDirection || ""));
                  return Array.from({ length: panelCount }).map((_, cIdx) => {
                    const px = innerX + cIdx * colW;
                    const cx = px + colW / 2;
                    const cy = innerY + innerH / 2;
                    const panelFoldsRight = foldCenter ? cIdx >= panelCount / 2 : foldRight;

                    return (
                      <g key={cIdx}>
                        <rect
                          x={px}
                          y={innerY}
                          width={colW}
                          height={innerH}
                          fill={mGlass.fill}
                          fillOpacity={mGlass.opacity}
                          stroke={mAlum.stroke}
                          strokeWidth="1.2"
                        />
                        {item.glassColor === "Buzlu" && (
                          <rect
                            x={px}
                            y={innerY}
                            width={colW}
                            height={innerH}
                            fill="url(#frostedGlass)"
                          />
                        )}
                        {mType === "isicamli" && (
                          <rect
                            x={px + 2.5}
                            y={innerY + 2.5}
                            width={Math.max(2, colW - 5)}
                            height={Math.max(2, innerH - 5)}
                            fill="none"
                            stroke="#f59e0b"
                            strokeWidth="0.9"
                          />
                        )}
                        <polyline
                          points={panelFoldsRight
                            ? `${px + 2},${innerY + 3} ${px + colW - 3},${cy} ${px + 2},${innerY + innerH - 3}`
                            : `${px + colW - 2},${innerY + 3} ${px + 3},${cy} ${px + colW - 2},${innerY + innerH - 3}`}
                          fill="none"
                          stroke="#0f172a"
                          strokeWidth="1"
                          strokeDasharray="3.5 2.5"
                        />
                        <line
                          x1={panelFoldsRight ? px + 8 : px + colW - 8}
                          y1={cy}
                          x2={panelFoldsRight ? px + colW - 8 : px + 8}
                          y2={cy}
                          stroke="#0f172a"
                          strokeWidth="1.1"
                        />
                        <polyline
                          points={panelFoldsRight
                            ? `${px + colW - 12},${cy - 3.5} ${px + colW - 8},${cy} ${px + colW - 12},${cy + 3.5}`
                            : `${px + 12},${cy - 3.5} ${px + 8},${cy} ${px + 12},${cy + 3.5}`}
                          fill="none"
                          stroke="#0f172a"
                          strokeWidth="1.1"
                        />
                        <rect
                          x={cx - 10}
                          y={innerY + innerH - 16}
                          width="20"
                          height="12"
                          rx="2"
                          fill="#ffffff"
                          fillOpacity="0.9"
                          stroke="#0f172a"
                          strokeWidth="0.8"
                        />
                        <text
                          x={cx}
                          y={innerY + innerH - 7.5}
                          textAnchor="middle"
                          fontSize="8"
                          fontWeight="800"
                          fill="#0f172a"
                        >
                          K{cIdx + 1}
                        </text>
                      </g>
                    );
                  });
                })()}

              {/* C) SÜRME SİSTEM */}
              {mType === "surme" &&
                (() => {
                  const colW = innerW / panelCount;
                  return Array.from({ length: panelCount }).map((_, cIdx) => {
                    const px = innerX + cIdx * colW;
                    const cx = px + colW / 2;
                    const cy = innerY + innerH / 2;
                    const stepOffset = (cIdx % 3) * 2;
                    const role = surmePanelRole(item.openingDirection, cIdx, panelCount);
                    const isFixed = role.fixed;

                    return (
                      <g key={cIdx}>
                        <rect
                          x={px}
                          y={innerY + stepOffset}
                          width={colW}
                          height={innerH - stepOffset * 2}
                          fill={mGlass.fill}
                          fillOpacity={mGlass.opacity}
                          stroke={mAlum.stroke}
                          strokeWidth="1.3"
                        />
                        <rect x={px} y={innerY} width="3" height={innerH} fill={mAlum.fill} />
                        {isFixed ? (
                          <text
                            x={cx}
                            y={cy + 3}
                            textAnchor="middle"
                            fontSize="8"
                            fontWeight="800"
                            fill="#0f172a"
                          >
                            SABİT
                          </text>
                        ) : (
                          <g>
                            <line
                              x1={px + 9}
                              y1={cy}
                              x2={px + colW - 9}
                              y2={cy}
                              stroke="#0f172a"
                              strokeWidth="1.2"
                            />
                            {(role.slide === "left" || role.slide === "both") && (
                              <polyline
                                points={`${px + 13},${cy - 3.5} ${px + 9},${cy} ${px + 13},${cy + 3.5}`}
                                fill="none"
                                stroke="#0f172a"
                                strokeWidth="1.2"
                              />
                            )}
                            {(role.slide === "right" || role.slide === "both") && (
                              <polyline
                                points={`${px + colW - 13},${cy - 3.5} ${px + colW - 9},${cy} ${px + colW - 13},${cy + 3.5}`}
                                fill="none"
                                stroke="#0f172a"
                                strokeWidth="1.2"
                              />
                            )}
                          </g>
                        )}
                      </g>
                    );
                  });
                })()}

              {/* Köşe Dönüş Profili */}
              {index < moduleLayouts.length - 1 && (
                <g>
                  <rect
                    x={x + w + 2}
                    y={y}
                    width={cornerGap - 4}
                    height={h}
                    fill="#f59e0b"
                    fillOpacity="0.22"
                    stroke="#d97706"
                    strokeWidth="1"
                    strokeDasharray="3 2"
                  />
                  <text
                    x={x + w + cornerGap / 2}
                    y={y + h / 2}
                    textAnchor="middle"
                    fontSize="7.5"
                    fontWeight="800"
                    fill="#b45309"
                    transform={`rotate(-90 ${x + w + cornerGap / 2} ${y + h / 2})`}
                  >
                    {safeItems[index + 1]?.angleDeg || 90}° KÖŞE
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* 4. KATLANIR SİSTEM 1:20 ÜSTTEN RAY & PARK PLAN KESİTİ */}
        {hasKatlanir && (
          <g transform={`translate(${drawLeft}, ${drawTop + baseFrameH + 12})`}>
            <text x="0" y="9" fontSize="8.5" fontWeight="800" fill="#0f172a">
              ŞEMATİK ÜSTTEN RAY &amp; KANAT TOPLANMA PLAN KESİTİ
            </text>
            <rect
              x="0"
              y="13"
              width={actualRightX - drawLeft}
              height="16"
              fill="#f8fafc"
              stroke="#334155"
              strokeWidth="1.2"
            />
            <line
              x1="0"
              y1="19"
              x2={actualRightX - drawLeft}
              y2="19"
              stroke="#94a3b8"
              strokeWidth="0.9"
            />
            <line
              x1="0"
              y1="24"
              x2={actualRightX - drawLeft}
              y2="24"
              stroke="#94a3b8"
              strokeWidth="0.9"
            />
            {Array.from({ length: Math.min(10, primaryItem.panels || 7) }).map((_, idx) => (
              <rect
                key={idx}
                x={8 + idx * 7}
                y="10"
                width="4.5"
                height="22"
                fill="#0284c7"
                stroke="#0f172a"
                strokeWidth="0.8"
              />
            ))}
            <text
              x={16 + Math.min(10, primaryItem.panels || 7) * 7}
              y="24"
              fontSize="8.5"
              fontWeight="700"
              fill="#0284c7"
            >
              ◀ PARK / TOPLANMA BÖLGESİ
            </text>
          </g>
        )}

        {/* 5. SAĞ ALT TEKNİK BİLGİ ETİKETİ */}
        <rect
          x={vbWidth - 332}
          y={vbHeight - 20}
          width="322"
          height="16"
          rx="3"
          fill="#f1f5f9"
          stroke="#cbd5e1"
          strokeWidth="0.8"
        />
        <text
          x={vbWidth - 171}
          y={vbHeight - 9}
          textAnchor="middle"
          fontSize="8.5"
          fontWeight="700"
          fill="#334155"
        >
          İçten bakış · mm · Temsili detaylar
        </text>
      </svg>
    </div>
  );
}

function optimizeProfileCuts(lengths, stockLength = 6000, kerf = 3) {
  const pieces = lengths.filter(n => Number.isFinite(n) && n > 0).sort((a,b)=>b-a);
  const bars = [];
  pieces.forEach(length => {
    let bin = bars.find(b => b.remaining >= length + kerf);
    if (!bin) { bin = { remaining: stockLength, pieces: [] }; bars.push(bin); }
    bin.pieces.push(length); bin.remaining -= length + kerf;
  });
  const used = pieces.reduce((a,b)=>a+b,0), purchased = bars.length * stockLength;
  return { bars, used, purchased, waste: Math.max(0,purchased-used), wastePct: purchased ? Math.max(0,(purchased-used)/purchased*100) : 0 };
}

const runtimeDataIssues: string[] = [];
const MEMBER_STORAGE_SCHEMA = 2;

function tenantStorageMetaKey(username: string) {
  return `marhlab.tenant.${username}.storage-meta`;
}

function markTenantStorageSynchronized(username: string, details: Record<string, unknown> = {}) {
  writeStoredValue(tenantStorageMetaKey(username), {
    schema: MEMBER_STORAGE_SCHEMA,
    updatedAt: new Date().toISOString(),
    ...details,
  });
}

function financeDeletionKey(username: string) { return `marhlab.tenant.${username}.deleted-finance-at`; }
function readFinanceDeletionTimes(username: string): Record<string, string> {
  try { const value = JSON.parse(window.localStorage.getItem(financeDeletionKey(username)) || "{}"); return value && typeof value === "object" && !Array.isArray(value) ? value : {}; } catch { return {}; }
}
function recordFinanceDeletion(username: string, id: string, at = new Date().toISOString()) {
  try {
    const times = readFinanceDeletionTimes(username);
    if (!times[id]) { times[id] = at; window.localStorage.setItem(financeDeletionKey(username), JSON.stringify(times)); }
  } catch { /* storage kapalı olabilir */ }
}

function reportAppDataIssue(source: string, error: unknown) {
  const detail = {
    source,
    message: readableError(error, "Veri güvenli varsayılana döndürüldü."),
  };
  runtimeDataIssues.push(`${source}: ${detail.message}`);
  console.error("MARH-LAB veri hatası:", detail);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("marhlab:app-error", { detail }));
  }
}

function readStoredArray<T>(key: string, fallback: T[], normalize: (value: any) => T): T[] {
  try {
    const saved = window.localStorage.getItem(key);
    if (!saved) return fallback.map(normalize);
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) {
      reportAppDataIssue(`Yerel kayıt (${key})`, new Error("Beklenen veri bir dizi değildi."));
      return fallback.map(normalize);
    }
    return parsed.map((value: any, index: number) => {
      try { return normalize(value); }
      catch (error) {
        reportAppDataIssue(`Yerel kayıt (${key}, satır ${index + 1})`, error);
        return null;
      }
    }).filter((value: T | null): value is T => value !== null);
  } catch (error) {
    reportAppDataIssue(`Yerel kayıt (${key})`, error);
    return fallback.map(normalize);
  }
}

function readStoredObject(key: string) {
  try {
    const saved = window.localStorage.getItem(key);
    if (!saved) return {};
    const parsed = JSON.parse(saved);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    reportAppDataIssue(`Yerel kayıt (${key})`, new Error("Beklenen veri bir nesne değildi."));
    return {};
  } catch (error) {
    reportAppDataIssue(`Yerel kayıt (${key})`, error);
    return {};
  }
}

function writeStoredValue(key: string, value: unknown) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); }
  catch (error) { reportAppDataIssue(`Yerel kayıt (${key})`, error); }
}

function normalizeSettings(value: any, base = DEFAULT_FIRM_SETTINGS) {
  if (value !== undefined && (!value || typeof value !== "object" || Array.isArray(value))) {
    reportAppDataIssue("Firma ayarları", new Error("Ayarlar nesne biçiminde değil; geçerli varsayılanlar kullanıldı."));
  }
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const stringFields = ["username", "companyName", "tagline", "ownerName", "phone", "email", "address", "orderPrefix", "logoUrl", "watermarkText", "termsTemplate", "brandColor"] as const;
  const numberFields = ["nextOrderNumber", "aluminumKgPrice", "glassPricePerM2", "defaultProfitMargin", "vatRate", "watermarkOpacity", "dailyAllowance"] as const;
  const normalized = { ...base, ...source };
  // Şifre ayarlarda tutulmaz (eski kayıtlardan da temizlenir).
  delete (normalized as any).password;
  for (const key of stringFields) {
    if (typeof source[key] === "string") normalized[key] = source[key];
    else if (source[key] !== undefined) {
      normalized[key] = base[key];
      reportAppDataIssue("Firma ayarları", new Error(`${key} alanının türü geçersiz; varsayılan değer kullanıldı.`));
    }
  }
  for (const key of numberFields) {
    if (Number.isFinite(Number(source[key]))) normalized[key] = Number(source[key]);
    else if (source[key] !== undefined) {
      normalized[key] = base[key];
      reportAppDataIssue("Firma ayarları", new Error(`${key} alanı sonlu bir sayı değil; varsayılan değer kullanıldı.`));
    }
  }
  normalized.memberTheme = normalizeMemberTheme(source.memberTheme);
  const accentThemes = ["purple-orange", "purple", "orange", "emerald", "blue"];
  normalized.memberAccentTheme = accentThemes.includes(source.memberAccentTheme) ? source.memberAccentTheme : DEFAULT_ACCENT_ID;
  normalized.brandColor = normalizeHexColor(normalized.brandColor) || "";
  normalized.glassPricePerM2 = Number.isFinite(Number(source.glassPricePerM2)) ? Number(source.glassPricePerM2) : 850;
  if (typeof source.onboardingCompleted === "boolean") normalized.onboardingCompleted = source.onboardingCompleted;
  else if (source.onboardingCompleted !== undefined) normalized.onboardingCompleted = Boolean(source.onboardingCompleted);
  if (typeof source.cityDistrict === "string") normalized.cityDistrict = source.cityDistrict;
  if (typeof source.showClassicSignatures === "boolean") normalized.showClassicSignatures = source.showClassicSignatures;
  else if (source.showClassicSignatures !== undefined) {
    normalized.showClassicSignatures = base.showClassicSignatures;
    reportAppDataIssue("Firma ayarları", new Error("showClassicSignatures alanının türü geçersiz; varsayılan değer kullanıldı."));
  }
  if (source.cityTariffs !== undefined && !Array.isArray(source.cityTariffs)) {
    reportAppDataIssue("Firma ayarları", new Error("cityTariffs bir liste değil; varsayılan şehir tarifeleri kullanıldı."));
  }
  const validTariffs = Array.isArray(source.cityTariffs) ? source.cityTariffs.filter((row: any) => row && typeof row === "object" && !Array.isArray(row)) : [];
  if (Array.isArray(source.cityTariffs) && validTariffs.length !== source.cityTariffs.length) {
    reportAppDataIssue("Firma ayarları", new Error("Geçersiz şehir tarifesi satırları atlandı."));
  }
  return {
    ...normalized,
    cityTariffs: Array.isArray(source.cityTariffs) ? validTariffs.map((row: any) => ({
      city: String(row.city || ""),
      unitPrice: Number.isFinite(Number(row.unitPrice)) ? Number(row.unitPrice) : 0,
      travel: Number.isFinite(Number(row.travel)) ? Number(row.travel) : 0,
    })) : base.cityTariffs,
  };
}

function normalizeCustomer(value: any) {
  if (!value || typeof value !== "object" || Array.isArray(value)) reportAppDataIssue("Müşteri kaydı", new Error("Kayıt nesne biçiminde değil; güvenli müşteri alanları kullanıldı."));
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  if (source.addresses !== undefined && !Array.isArray(source.addresses)) reportAppDataIssue("Müşteri kaydı", new Error("Adres listesi dizi değil; tekil adres varsa listeye dönüştürüldü."));
  const addresses = Array.isArray(source.addresses) ? source.addresses : (source.address ? [source.address] : []);
  return {
    ...source,
    id: String(source.id || `customer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
    name: typeof source.name === "string" ? source.name : "Adsız müşteri",
    phone: persistPhone(typeof source.phone === "string" ? source.phone : "") || (typeof source.phone === "string" ? source.phone : ""),
    addresses: addresses.filter((address: unknown): address is string => typeof address === "string"),
  };
}

function normalizeQuoteItem(value: any) {
  if (!value || typeof value !== "object" || Array.isArray(value)) reportAppDataIssue("Teklif kalemi", new Error("Kalem nesne biçiminde değil; güvenli varsayılanlar kullanıldı."));
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const numberOr = (input: unknown, fallback: number) => Number.isFinite(Number(input)) ? Number(input) : fallback;
  return {
    ...source,
    id: String(source.id || `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
    facadeName: typeof source.facadeName === "string" ? source.facadeName : "Adsız cephe",
    widthCm: numberOr(source.widthCm, 0),
    heightCm: numberOr(source.heightCm, 0),
    panels: numberOr(source.panels, 0),
    quantity: source.quantity == null ? 1 : numberOr(source.quantity, 0),
    unitPrice: source.unitPrice == null || source.unitPrice === "" ? null : numberOr(source.unitPrice, null),
    manualCutList: normalizeManualCutList(source.manualCutList),
  };
}

function normalizeQuote(value: any) {
  if (!value || typeof value !== "object" || Array.isArray(value)) reportAppDataIssue("Teklif kaydı", new Error("Kayıt nesne biçiminde değil; güvenli teklif alanları kullanıldı."));
  const source = unpackWorkflowMeta(value && typeof value === "object" && !Array.isArray(value) ? value : {});
  if (source.items !== undefined && !Array.isArray(source.items)) reportAppDataIssue("Teklif kaydı", new Error("Teklif kalemleri dizi değil; boş kalem listesi kullanıldı."));
  return {
    ...source,
    id: String(source.id || `quote-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
    orderCode: typeof source.orderCode === "string" ? source.orderCode : "KODSUZ",
    customerName: typeof source.customerName === "string" ? source.customerName : "Sayın Müşteri",
    customerPhone: persistPhone(typeof source.customerPhone === "string" ? source.customerPhone : "") || (typeof source.customerPhone === "string" ? source.customerPhone : ""),
    customerAddress: typeof source.customerAddress === "string" ? source.customerAddress : "",
    items: Array.isArray(source.items) ? stripPackedDeliveryDate(source.items).map(normalizeQuoteItem) : [],
    deliveryDate: readQuoteDeliveryDate(source),
  };
}

function normalizeAdminFirm(value: any) {
  if (!value || typeof value !== "object" || Array.isArray(value)) reportAppDataIssue("Firma kaydı", new Error("Kayıt nesne biçiminde değil; firma giriş alanları güvenli varsayılanlara döndürüldü."));
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return { ...source, id: String(source.id || `firm-${Date.now()}`), username: typeof source.username === "string" ? source.username : "", companyName: typeof source.companyName === "string" ? source.companyName : "Adsız firma" };
}

const ADMIN_AUDIT_KEY = "marhlab.admin.audit.v1";
function readLocalAudit(): AdminAudit[] {
  try { const value = JSON.parse(localStorage.getItem(ADMIN_AUDIT_KEY) || "[]"); return Array.isArray(value) ? value : []; } catch { return []; }
}
function auditDeviceType() {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  if (/mobile|android|iphone|ipad/i.test(ua)) return "Mobil tarayıcı";
  if (/windows/i.test(ua)) return "Windows tarayıcı";
  if (/macintosh|mac os/i.test(ua)) return "macOS tarayıcı";
  if (/linux/i.test(ua)) return "Linux tarayıcı";
  return ua ? "Masaüstü tarayıcı" : null;
}

function normalizeFinanceEntry(value: any) {
  if (!value || typeof value !== "object" || Array.isArray(value)) reportAppDataIssue("Finans hareketi", new Error("Kayıt nesne biçiminde değil; güvenli finans alanları kullanıldı."));
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  // paymentMethod "" = Belirtilmemiş (eski kayıtlarda ödeme şekli bilinmiyor; "Nakit" varsayılmaz).
  const vat = source.vatRate === null || source.vatRate === undefined || source.vatRate === "" ? null : Number(source.vatRate);
  return { ...source, id: String(source.id || `finance-${Date.now()}`), customerId: String(source.customerId || ""), customerName: String(source.customerName || ""), quoteCode: String(source.quoteCode || ""), quoteId: String(source.quoteId || ""), kind: String(source.kind || "expense"), amount: Number.isFinite(Number(source.amount)) ? Number(source.amount) : 0, date: String(source.date || ""), paymentMethod: String(source.paymentMethod ?? ""), dueDate: String(source.dueDate || ""), isClosed: Boolean(source.isClosed), description: String(source.description || ""), category: String(source.category || ""), accountId: String(source.accountId || ""), vatRate: Number.isFinite(vat) ? vat : null, installmentId: String(source.installmentId || ""), attachmentPath: String(source.attachmentPath || ""), recurringId: String(source.recurringId || ""), updatedAt: String(source.updatedAt || "") };
}

function readFinanceExtras(prefix: string): FinanceExtras {
  const value = readStoredObject(prefix + "finance-extras") as any;
  const list = (key: string) => (Array.isArray(value?.[key]) ? value[key].filter((item: any) => item && typeof item === "object" && typeof item.id === "string") : []);
  return { accounts: list("accounts"), transfers: list("transfers"), installments: list("installments"), recurring: list("recurring"), parties: list("parties"), bills: list("bills"), cheques: list("cheques"), cashCounts: list("cashCounts") };
}
function readPlanFeatures(prefix: string): Record<string, boolean> | null {
  try { const raw = window.localStorage.getItem(prefix + "plan-features"); const v = raw ? JSON.parse(raw) : null; return v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch { return null; }
}
function readFinanceEnabled(prefix: string) {
  try { return window.localStorage.getItem(prefix + "finance-enabled") !== "false"; } catch { return true; }
}

function normalizeTrashEntry(value: any) {
  if (!value || typeof value !== "object" || Array.isArray(value)) reportAppDataIssue("Çöp kutusu kaydı", new Error("Kayıt nesne biçiminde değil; güvenli varsayılan kayıt oluşturuldu."));
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const data = source.type === "customer" ? normalizeCustomer(source.data) : normalizeQuote(source.data);
  return { ...source, id: String(source.id || `trash-${Date.now()}`), type: source.type === "customer" ? "customer" : "quote", data };
}

// ============================================================================
// 4. ANA UYGULAMA BİLEŞENİ (App)
// ============================================================================

// Bildirimin hata/uyarı mı, başarı mı olduğunu metinden ayırt eder (başarıda onay animasyonu gösterilir).


// Dostça boş durum: ne olduğunu söyler ve bir sonraki adımı tek dokunuşla sunar.
function EmptyState({ icon: Icon, title, text, actionLabel, onAction, compact = false }: { icon: React.ComponentType<{ className?: string }>; title: string; text: string; actionLabel?: string; onAction?: () => void; compact?: boolean }) {
  return (
    <div className={"lg-empty" + (compact ? " is-compact" : "")}>
      <span className="lg-empty-ic" aria-hidden="true"><Icon className="w-6 h-6" /></span>
      <p className="lg-empty-title">{title}</p>
      <p className="lg-empty-text">{text}</p>
      {actionLabel && onAction && <button type="button" onClick={onAction} className="lg-empty-cta"><Plus className="w-4 h-4" aria-hidden="true" /> {actionLabel}</button>}
    </div>
  );
}

export default function App() {
  const [viewMode, setViewMode] = useState("landing");
  // Capture the identity this tab opened with. A different login in another
  // tab must close this view, not silently switch its active customer.
  const memberIdleIdentityRef = useRef(memberIdleIdentity(readAppSession()));
  const [landingTheme, setLandingTheme] = useState<"dark" | "light">(() => {
    try { return normalizeMemberTheme(localStorage.getItem("marhlab.landing.theme.v1")); }
    catch { return DEFAULT_MEMBER_THEME; }
  });
  useEffect(() => { try { localStorage.setItem("marhlab.landing.theme.v1", landingTheme); } catch { /* device storage unavailable */ } }, [landingTheme]);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  // Girişten sonra bulut verileri gelene kadar tam ekran "Verileriniz yükleniyor" ekranı.
  const [bootLoading, setBootLoading] = useState(false);
  const [adminSection, setAdminSection] = useState("overview");
  const [adminDrawerOpen, setAdminDrawerOpen] = useState(false);
  const [loginUser, setLoginUser] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginOtp, setLoginOtp] = useState("");
  const [loginOtpRequired, setLoginOtpRequired] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loginPasswordVisible, setLoginPasswordVisible] = useState(false);
  const [loginHelp, setLoginHelp] = useState(false);
  const routeRef = useRef<MarhLabRoute>(defaultMarhLabRoute());
  const historyApplyingRef = useRef(false);
  const routeKey = (route: MarhLabRoute) => `${route.viewMode}|${route.memberTab}|${route.adminSection}|${route.overlay || ""}|${route.adminDrawer ? "1" : "0"}`;
  const applyRoute = (route: MarhLabRoute, payload?: any) => {
    historyApplyingRef.current = true;
    routeRef.current = route;
    setViewMode(route.viewMode);
    setMemberTab(route.memberTab);
    if (route.viewMode === "member" && route.memberTab === "pending") setQuoteStatusFilter((prev) => (prev === "all" ? prev : "pending"));
    if (route.viewMode === "member" && route.memberTab === "approved") setQuoteStatusFilter((prev) => (prev === "all" ? prev : "approved"));
    setAdminSection(route.adminSection);
    setAdminDrawerOpen(route.adminDrawer);
    setShowLoginModal(route.overlay === "login");
    if (route.overlay !== "login") { setLoginPasswordVisible(false); setLoginHelp(false); setLoginOtp(""); setLoginOtpRequired(false); }
    setPdfQuote(route.overlay === "pdf" ? payload?.pdfQuote || null : null);
    if (route.overlay === "pdf") {
      // A history entry restores its intended document type, never the last
      // transient output mode. Explicit technical entry remains price-free.
      const mode: OutputMode = payload?.pdfOutputMode === "site" ? "site" : "customer";
      setPdfOutputMode(mode);
      setPdfShowUnitPrices(mode === "customer");
      setPdfIncludePage2(mode === "site");
    }
    setFinanceCustomer(route.overlay === "finance" ? payload?.financeCustomer || null : null);
    setCuttingQuote(route.overlay === "cutting" ? payload?.cuttingQuote || null : null);
    setOnboardingOpen(route.overlay === "onboarding");
    setLogoutDialogOpen(route.overlay === "logout");
    setMobileMemberMenuOpen(route.overlay === "member-menu");
    window.setTimeout(() => { historyApplyingRef.current = false; }, 0);
  };
  const [legalDoc, setLegalDoc] = useState<LegalDoc | null>(() => (typeof window === "undefined" ? null : parseLegalHash(window.location.hash)));
  useEffect(() => {
    const onHash = () => setLegalDoc(parseLegalHash(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const [demoDialogOpen, setDemoDialogOpen] = useState(false);
  useEffect(() => {
    const onOpen = () => setDemoDialogOpen(true);
    window.addEventListener(OPEN_DEMO_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_DEMO_EVENT, onOpen);
  }, []);
  const closeLegal = () => {
    const state = window.history.state as { [APP_HISTORY_KEY]?: boolean } | null;
    setLegalDoc(null);
    if (state === null && window.history.length > 1) { window.history.back(); return; }
    window.history.replaceState({ [APP_HISTORY_KEY]: true, route: routeRef.current }, "", serializeMarhLabRoute(routeRef.current));
  };
  const navigateRoute = (patch: Partial<MarhLabRoute>, payload?: any) => {
    const next = { ...routeRef.current, ...patch };
    if (routeKey(next) === routeKey(routeRef.current)) return;
    window.history.pushState({ [APP_HISTORY_KEY]: true, route: next, payload }, "", serializeMarhLabRoute(next));
    applyRoute(next, payload);
  };
  useEffect(() => {
    const initial = resolveOpeningRoute(window.location, openingSession());
    const initialLegal = parseLegalHash(window.location.hash);
    window.history.replaceState({ [APP_HISTORY_KEY]: true, route: initial }, "", initialLegal ? window.location.hash : serializeMarhLabRoute(initial));
    applyRoute(initial);
    const onPopState = (event: PopStateEvent) => {
      const legal = parseLegalHash(window.location.hash);
      setLegalDoc(legal);
      if (legal) return;
      const state = event.state as { [APP_HISTORY_KEY]?: boolean; route?: MarhLabRoute; payload?: any } | null;
      const route = state?.[APP_HISTORY_KEY] && state.route ? state.route : parseMarhLabRoute(window.location);
      applyRoute(route, state?.payload);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  useEffect(() => {
    try {
      const remembered = migrateRememberedLogin();
      if (remembered) {
        setLoginUser(remembered);
        setRememberLogin(true);
      }
      for (let index = localStorage.length - 1; index >= 0; index -= 1) {
        const key = localStorage.key(index) || "";
        if (!/^marhlab\.tenant\..+\.settings$/.test(key)) continue;
        const value = JSON.parse(localStorage.getItem(key) || "null");
        if (value && typeof value === "object" && "password" in value) { delete value.password; localStorage.setItem(key, JSON.stringify(value)); }
      }
    } catch { /* storage kapalı olabilir */ }
  }, []);
  const [analyticsConsent, setAnalyticsConsent] = useState(() => analyticsAllowed());
  useEffect(() => {
    const onConsent = () => setAnalyticsConsent(analyticsAllowed());
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => window.removeEventListener(CONSENT_EVENT, onConsent);
  }, []);
  useEffect(() => {
    // KVKK: anonim ziyaret sayımı yalnızca çerez/depolama bildiriminde "Kabul et" seçildikten sonra çalışır.
    if (!analyticsConsent) return;
    if (viewMode !== "landing" || typeof window === "undefined" || ["localhost", "127.0.0.1"].includes(window.location.hostname)) return;
    try {
      const sentKey = "marhlab.site-visit.sent.v1";
      const visitorKey = "marhlab.site-visit.session.v1";
      if (window.sessionStorage.getItem(sentKey)) return;
      const visitorId = window.sessionStorage.getItem(visitorKey) || crypto.randomUUID();
      window.sessionStorage.setItem(visitorKey, visitorId);
      window.sessionStorage.setItem(sentKey, "1");
      const userAgent = navigator.userAgent || "";
      const deviceType = /ipad|tablet|playbook|silk/i.test(userAgent) || (/android/i.test(userAgent) && !/mobile/i.test(userAgent))
        ? "Tablet"
        : /mobile|android|iphone|ipod/i.test(userAgent) ? "Mobil" : "Masaüstü";
      void trackSiteVisit({ visitorId, path: window.location.pathname || "/", deviceType });
    } catch {
      // Private mode/sessionStorage kapalıysa analytics ziyaretçi takibini atlar.
    }
  }, [viewMode, analyticsConsent]);

  const [showcaseIndex, setShowcaseIndex] = useState(0);
  const [showcasePlaying, setShowcasePlaying] = useState(true);
  const [showcaseOpenness, setShowcaseOpenness] = useState(48);
  const [showcaseDirection, setShowcaseDirection] = useState(1);
  const [cloudTenantId, setCloudTenantId] = useState("");
  const [syncState, setSyncState] = useState(isSupabaseConfigured ? "syncing" : "local");
  const [syncMessage, setSyncMessage] = useState("");
  const [syncBusy, setSyncBusy] = useState(false);
  const [cloudRefreshToken, setCloudRefreshToken] = useState(0);
  const [runtimeNotice, setRuntimeNotice] = useState(() => runtimeDataIssues[0] || "");
  const [queueStatus, setQueueStatus] = useState<CloudQueueStatus>({ pending: 0, failing: 0, failed: 0, lastError: null });
  const [queueRetrying, setQueueRetrying] = useState(false);
  useEffect(() => subscribeToCloudQueueStatus(setQueueStatus), []);

  useEffect(() => {
    const onAppError = (event: CustomEvent<{ source?: string; message?: string }>) => {
      setRuntimeNotice(`${event.detail?.source || "Uygulama verisi"}: ${event.detail?.message || "Beklenmeyen veri hatası."}`);
    };
    window.addEventListener("marhlab:app-error", onAppError as EventListener);
    if (runtimeDataIssues.length) setRuntimeNotice(runtimeDataIssues[0]);
    return () => window.removeEventListener("marhlab:app-error", onAppError as EventListener);
  }, []);

  const [firmSettings, setFirmSettings] = useState(() => {
    try {
      const saved = window.localStorage.getItem(`marhlab.tenant.${DEFAULT_FIRM_SETTINGS.username}.settings`);
      return saved ? normalizeSettings(JSON.parse(saved)) : normalizeSettings(DEFAULT_FIRM_SETTINGS);
    } catch (error) {
      reportAppDataIssue("Firma ayarları", error);
      return DEFAULT_FIRM_SETTINGS;
    }
  });

  const [customers, setCustomers] = useState(() => {
    return readStoredArray(`marhlab.tenant.${DEFAULT_FIRM_SETTINGS.username}.customers`, INITIAL_CUSTOMERS, normalizeCustomer);
  });

  const [quotes, setQuotes] = useState(() => {
    return readStoredArray(`marhlab.tenant.${DEFAULT_FIRM_SETTINGS.username}.quotes`, INITIAL_QUOTES, normalizeQuote);
  });

  useEffect(() => {
    writeStoredValue(`marhlab.tenant.${firmSettings.username}.settings`, firmSettings);
  }, [firmSettings]);

  useEffect(() => {
    writeStoredValue(`marhlab.tenant.${firmSettings.username}.customers`, customers);
  }, [customers]);

  useEffect(() => {
    writeStoredValue(`marhlab.tenant.${firmSettings.username}.quotes`, quotes);
  }, [quotes]);

  useEffect(() => {
    if (viewMode !== "landing" || !showcasePlaying) return;
    const timer = setInterval(() => {
      setShowcaseOpenness((prev) => {
        if (prev >= 96) {
          setShowcaseDirection(-1);
          return 94;
        }
        if (prev <= 4) {
          setShowcaseDirection(1);
          return 6;
        }
        return prev + showcaseDirection * 2;
      });
    }, 65);
    return () => clearInterval(timer);
  }, [viewMode, showcasePlaying, showcaseDirection]);

  const [memberTab, setMemberTab] = useState("studio");
  const [bugReportScreen, setBugReportScreen] = useState<string | null>(null);
  useEffect(() => { if (viewMode !== "member") setBugReportScreen(null); }, [viewMode]);
  const [mobileMemberMenuOpen, setMobileMemberMenuOpen] = useState(false);
  const memberDesktopNav = useDesktopNavigation("member");
  const memberRailRef = useRef<HTMLElement>(null);
  const [toastMsg, setToastMsg] = useState("");
  const [toastTone, setToastTone] = useState<NoticeTone>("info");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeToast = () => { if (toastTimer.current) clearTimeout(toastTimer.current); setToastMsg(""); };
  const showToast = (msg: string, tone: NoticeTone = noticeTone(msg)) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastTone(tone); setToastMsg(msg);
    toastTimer.current = setTimeout(() => setToastMsg(""), tone === "warning" ? 8000 : viewMode === "member" && memberTab === "studio" ? 3500 : 5000);
  };
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  const [confirmDialog, setConfirmDialog] = useState(null);
  useEffect(() => {
    if (!mobileMemberMenuOpen || viewMode !== "member" || confirmDialog || !window.matchMedia("(max-width: 900px)").matches) return;
    const panel = document.getElementById("member-workspace-nav");
    if (!panel) return;
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusable = () => Array.from(panel.querySelectorAll<HTMLElement>("button:not(:disabled),a[href]")).filter(el => el.getClientRects().length > 0);
    const frame = requestAnimationFrame(() => focusable()[0]?.focus());
    const keydown = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); navigateRoute({overlay:null}); }
      if (e.key !== "Tab") return;
      const nodes = focusable(); if (!nodes.length) return;
      const first = nodes[0], last = nodes[nodes.length-1];
      if (e.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", keydown);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("keydown",keydown); if (origin && origin.getClientRects().length) requestAnimationFrame(() => origin.focus()); };
  }, [mobileMemberMenuOpen, viewMode, confirmDialog]);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [rememberLogin, setRememberLogin] = useState(() => (typeof window === "undefined" ? false : hasRememberedUsername()));
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingForm, setOnboardingForm] = useState({ companyName: "", logoUrl: "", ownerName: "", phone: "", email: "", cityDistrict: "", address: "" });

  // TEKLİF STÜDYOSU DURUMLARI
  const [editingQuoteId, setEditingQuoteId] = useState(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [studioStep, setStudioStep] = useState(0);
  const [studioPreview, setStudioPreview] = useState(false);
  const [memberSettingsSection, setMemberSettingsSection] = useState("profile");
  const [quoteValidationMode, setQuoteValidationMode] = useState<"save" | "items" | "current" | "customer" | "project" | null>(null);
  const [draftAvailable, setDraftAvailable] = useState<QuoteDraft | null>(null);
  const [draftStatus, setDraftStatus] = useState<"idle" | "saved" | "failed">("idle");
  const draftOwnerRef = useRef("");
  const memoryDraftsRef = useRef(new Map<string, QuoteDraft>());
  const [draftReadyFor, setDraftReadyFor] = useState("");
  const draftResumeRef = useRef(false);
  const [revisionDialog, setRevisionDialog] = useState<any>(null);
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [newCustomerForm, setNewCustomerForm] = useState({ name: "", phone: "", address: "" });
  const [newCustomerError, setNewCustomerError] = useState("");
  const [orderCode, setOrderCode] = useState(
    `${DEFAULT_FIRM_SETTINGS.orderPrefix}-${DEFAULT_FIRM_SETTINGS.nextOrderNumber}`
  );
  const [orderCodeAutomatic,setOrderCodeAutomatic] = useState(true);
  const [projectTitle, setProjectTitle] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [selectedArchiveCustomer, setSelectedArchiveCustomer] = useState(null);
  const [studioCustomerMode,setStudioCustomerMode]=useState<"select"|"new">("select");
  const [studioCustomerQuery,setStudioCustomerQuery]=useState("");
  const [studioCustomerError,setStudioCustomerError]=useState("");

  const [selectedCategory, setSelectedCategory] = useState("Giyotin");
  const [facadeName, setFacadeName] = useState("1. Salon Balkonu");
  const [selectedSeriesId, setSelectedSeriesId] = useState("giosafe-giyotin");
  const [widthCm, setWidthCm] = useState(560);
  const [heightCm, setHeightCm] = useState(240);
  const [panels, setPanels] = useState(3);
  const [openingDirection, setOpeningDirection] = useState("Yukarı Açılır");
  const [angleDeg, setAngleDeg] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [glassType, setGlassType] = useState("4+12+4");
  const [glassColor, setGlassColor] = useState("Şeffaf+Füme");
  const [aluminumColor, setAluminumColor] = useState("Antrasit Gri");
  const [motorized, setMotorized] = useState(true);
  const [customUnitPrice, setCustomUnitPrice] = useState(13300);
  const [glassReferenceId, setGlassReferenceId] = useState("");

  const [basketItems, setBasketItems] = useState([]);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [vatIncluded, setVatIncluded] = useState(() => readWorkshopSettings(DEFAULT_FIRM_SETTINGS.username).vatOnProjects);
  const [showValidity, setShowValidity] = useState(true);
  const [validityDays, setValidityDays] = useState(7);
  const [quoteTerms, setQuoteTerms] = useState(firmSettings.termsTemplate);

  const [pdfQuote, setPdfQuote] = useState(null);
  const [projectDoc,setProjectDoc] = useState<{kind:ProjectDocumentKind;quoteId:string}|null>(null);
  useEffect(()=>{setProjectDoc(null);},[memberTab,firmSettings.username,viewMode]);
  const [pdfIncludePage2, setPdfIncludePage2] = useState(false);
  const [pdfShowWatermark, setPdfShowWatermark] = useState(true);
  const [pdfShowUnitPrices, setPdfShowUnitPrices] = useState(true);
  const [pdfOutputMode, setPdfOutputMode] = useState<OutputMode>("customer");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfStatus, setPdfStatus] = useState("");
  const [preparedPdf, setPreparedPdf] = useState<File | null>(null);
  const pdfGenerationRef = useRef(0);
  // Invalidate a previously prepared file before the changed document is
  // painted, so the user can never tap a stale attachment for another mode.
  useLayoutEffect(() => { pdfGenerationRef.current++; setPreparedPdf(null); setPdfStatus(""); }, [pdfQuote, pdfIncludePage2, pdfShowWatermark, pdfShowUnitPrices, pdfOutputMode, firmSettings.username, firmSettings.logoUrl, firmSettings.watermarkText, firmSettings.companyName, firmSettings.ownerName, firmSettings.phone, firmSettings.address, firmSettings.showClassicSignatures, firmSettings.vatRate, firmSettings.brandColor]);
  const [editingCustomerId, setEditingCustomerId] = useState("");
  const [customerEditForm, setCustomerEditForm] = useState({ name: "", phone: "", address: "" });

  const [adminRevenueVisible, setAdminRevenueVisible] = useState(true);
  const [adminSearch, setAdminSearch] = useState("");
  const [adminAnnouncement, setAdminAnnouncement] = useState("");
  const [showNewFirmForm, setShowNewFirmForm] = useState(false);
  const [newFirm, setNewFirm] = useState({ companyName: "", ownerName: "", username: "", password: "", phone: "", city: "", plan: "7 Günlük Demo" });
  const [adminFirms, setAdminFirms] = useState(() => readStoredArray("marhlab.admin.firms.v1", [], normalizeAdminFirm));
  useEffect(() => { writeStoredValue("marhlab.admin.firms.v1", adminFirms); }, [adminFirms]);
  const [adminFirmTombstones, setAdminFirmTombstones] = useState<AdminFirmTombstone[]>(() => readStoredArray("marhlab.admin.firm-tombstones.v1", [], (value) => ({ firm: normalizeAdminFirm(value?.firm), deletedAt: String(value?.deletedAt || new Date().toISOString()) })));
  useEffect(() => { writeStoredValue("marhlab.admin.firm-tombstones.v1", adminFirmTombstones); }, [adminFirmTombstones]);
  const [adminAudits, setAdminAudits] = useState<AdminAudit[]>(() => readLocalAudit());
  const [adminAuditLoading, setAdminAuditLoading] = useState(false);
  const [adminAuditConfigured, setAdminAuditConfigured] = useState(false);
  const [adminAuditError, setAdminAuditError] = useState("");
  const [siteAnalyticsRange, setSiteAnalyticsRange] = useState<SiteAnalyticsRange>({ days: 7 });
  const [adminBrandSettings, setAdminBrandSettings] = useState<AdminBrandSettings>(() => {
    const defaults = { displayName: "Cametrik Admin", title: PRODUCT_BRAND.name, subtitle: "CONTROL TOWER", logoUrl: "" };
    try {
      const saved = JSON.parse(localStorage.getItem("marhlab.admin.brand.v1") || "{}");
      const migrated = { ...defaults, ...saved };
      if (migrated.title === "MARH-LAB") migrated.title = defaults.title;
      if (migrated.displayName === "MARH-LAB Admin") migrated.displayName = defaults.displayName;
      return migrated;
    } catch { return defaults; }
  });
  useEffect(() => { try { localStorage.setItem("marhlab.admin.brand.v1", JSON.stringify(adminBrandSettings)); } catch { showToast("Marka ayarları bu tarayıcıda saklanamadı."); } }, [adminBrandSettings]);
  // Admin and member surfaces are always opaque. Old device-local wallpaper
  // and glass preferences are deliberately ignored, not deleted.
  useEffect(() => { applyOpaqueAppearance(); }, []);

  const [adminUiSettings, setAdminUiSettings] = useState<AdminUiSettings>(() => {
    try { const stored = JSON.parse(localStorage.getItem("marhlab.admin.ui.v1") || "{}"); return { radius: "rounded", density: "comfortable", contrast: "standard", ...stored, mode: normalizeMemberTheme(stored.mode) }; }
    catch { return { mode: DEFAULT_MEMBER_THEME, radius: "rounded", density: "comfortable", contrast: "standard" }; }
  });
  useEffect(() => { try { localStorage.setItem("marhlab.admin.ui.v1", JSON.stringify(adminUiSettings)); } catch { showToast("Görsel arayüz ayarları bu tarayıcıda saklanamadı."); } }, [adminUiSettings]);
  const [siteAnalytics, setSiteAnalytics] = useState<Awaited<ReturnType<typeof fetchSiteAnalytics>> | null>(null);
  const [siteAnalyticsLoading, setSiteAnalyticsLoading] = useState(false);
  const [siteAnalyticsError, setSiteAnalyticsError] = useState("");
  const [adminFirmSummaries, setAdminFirmSummaries] = useState<Awaited<ReturnType<typeof fetchAdminFirmSummaries>>>([]);
  const recordAdminAudit = async (entry: Omit<AdminAudit, "id" | "created_at">) => {
    const safeEntry = JSON.parse(JSON.stringify(entry, (key, value) => /password|pass|secret|token/i.test(key) ? undefined : value));
    const enriched = { ...safeEntry, idempotency_key: crypto.randomUUID(), ip_address: null, user_agent: typeof navigator === "undefined" ? null : navigator.userAgent, device_type: auditDeviceType(), source: "client-local; IP backend/edge yok" };
    const localEntry = { ...enriched, id: `local-${Date.now()}-${Math.random().toString(36).slice(2)}`, created_at: new Date().toISOString() };
    setAdminAudits((current) => { const next = [localEntry, ...current].slice(0, 500); writeStoredValue(ADMIN_AUDIT_KEY, next); return next; });
    const stored = await writeAdminAuditLog(enriched);
    if (stored) setAdminAuditConfigured(true);
  };
  const refreshAdminAudits = async () => {
    setAdminAuditLoading(true);
    setAdminAuditError("");
    try { const remote = await fetchAdminAuditLogs(); setAdminAudits(remote); setAdminAuditConfigured(true); writeStoredValue(ADMIN_AUDIT_KEY, remote); setAdminAuditError(""); }
    catch (error) { const detail = readableError(error, "Audit kayıtları Edge Function üzerinden okunamadı."); setAdminAuditConfigured(false); setAdminAuditError(detail); publishSyncStatus("error", detail); }
    finally { setAdminAuditLoading(false); }
  };
  const refreshAdminAnalytics = async (range = siteAnalyticsRange) => {
    setSiteAnalyticsLoading(true);
    setSiteAnalyticsError("");
    try {
      const result = await fetchSiteAnalytics(range);
      if (!result) throw new Error("site_analytics_empty_response: Edge Function analytics gövdesi döndürmedi.");
      setSiteAnalytics(result);
    }
    catch (error) { setSiteAnalyticsError(readableError(error, "site_analytics çağrısı başarısız.")); }
    finally { setSiteAnalyticsLoading(false); }
  };
  const refreshAdminFirmSummaries = async () => {
    try { setAdminFirmSummaries(await fetchAdminFirmSummaries()); }
    catch { /* Firma özetleri tenant senkronizasyon durumundan bağımsızdır. */ }
  };
  useEffect(() => { if (viewMode === "admin") void refreshAdminAudits(); }, [viewMode]);
  useEffect(() => { if (viewMode === "admin") { void refreshAdminAnalytics(siteAnalyticsRange); void refreshAdminFirmSummaries(); } }, [viewMode, siteAnalyticsRange]);
  useEffect(() => { setAdminFirms(prev => prev.map(f => f.username === firmSettings.username ? { ...f, companyName: firmSettings.companyName, ownerName: firmSettings.ownerName, phone: firmSettings.phone, city: siteCity } : f)); }, [firmSettings.companyName, firmSettings.ownerName, firmSettings.phone, firmSettings.username]);
  const [activeTenantUsername, setActiveTenantUsername] = useState(DEFAULT_FIRM_SETTINGS.username);
  // An acknowledged asynchronous mutation must never enter another firm's
  // local state after logout, support-mode entry, or a tenant switch.
  const glassCommitContext = useRef("");
  const glassSession = readAppSession();
  glassCommitContext.current = JSON.stringify([viewMode, cloudTenantId, activeTenantUsername, glassSession?.username, glassSession?.at]);

  const [adminSupportFirm, setAdminSupportFirm] = useState<AdminFirm | null>(null);
  const [siteCity, setSiteCity] = useState(() => firmSettings.cityTariffs?.[0]?.city || "Merkez");
  useEffect(() => {
    if (viewMode !== "member") return;
    const stop = subscribeToTenantMutations((message) => {
      if (message.username && message.username === (activeTenantUsername || firmSettings.username).toLowerCase()) {
        setCloudRefreshToken((value) => value + 1);
        publishSyncStatus("syncing", "Bu firma başka bir sekmede güncellendi; bulut kaydı yenileniyor.");
      }
    });
    const poll = window.setInterval(() => setCloudRefreshToken((value) => value + 1), 15000);
    return () => { stop(); window.clearInterval(poll); };
  }, [viewMode, activeTenantUsername, firmSettings.username]);
  const [travelCost, setTravelCost] = useState(0);
  const [procurement,setProcurement]=useState<GioSafeProcurement|undefined>(DEFAULT_GIOSAFE_PROCUREMENT);
  const [teamSize, setTeamSize] = useState(2);
  const [workDays, setWorkDays] = useState(1);
  const [materialCostOverride, setMaterialCostOverride] = useState<number | null>(null);
  const [materialOverrideGeometry, setMaterialOverrideGeometry] = useState("");
  const [refreshCostEstimate, setRefreshCostEstimate] = useState(false);
  const [saleOnlyCostGeometry,setSaleOnlyCostGeometry]=useState("");
  const [targetProfit, setTargetProfit] = useState(185000);
  const [targetProfitPct, setTargetProfitPct] = useState(30);
  const [priceMode, setPriceMode] = useState("unit");
  const [siteMode, setSiteMode] = useState(false);
  const [laborKind, setLaborKind] = useState<LaborKind>("install");
  const [approvedStage, setApprovedStage] = useState("Tümü");
  const [quoteStatusFilter, setQuoteStatusFilter] = useState<QuoteStatusFilter>("pending");
  const [quoteSearch, setQuoteSearch] = useState("");
  const [quoteSystemFilter, setQuoteSystemFilter] = useState("Tümü");
  const [workshopSettings, setWorkshopSettings] = useState<WorkshopSettings>(() => readWorkshopSettings(DEFAULT_FIRM_SETTINGS.username, DEFAULT_FIRM_SETTINGS));
  const [glassPrices, setGlassPrices] = useState<GlassSupplierPrice[]>(() => readLocalGlassBundle(DEFAULT_FIRM_SETTINGS.username).prices);
  const [glassOrders, setGlassOrders] = useState<GlassOrder[]>(() => readLocalGlassBundle(DEFAULT_FIRM_SETTINGS.username).orders);
  const [glassPayments, setGlassPayments] = useState<GlassOrderPayment[]>(() => readLocalGlassBundle(DEFAULT_FIRM_SETTINGS.username).payments);
  const [glassCloudSupported, setGlassCloudSupported] = useState(false);
  const [glassFocusOrderId, setGlassFocusOrderId] = useState<string | null>(null);
  const [profitTier, setProfitTier] = useState<ProfitTier>("retail");
  const [customerSearch, setCustomerSearch] = useState("");
  const [financeCustomer, setFinanceCustomer] = useState(null);
  const [financeEntries, setFinanceEntries] = useState(() => readStoredArray(`marhlab.tenant.${DEFAULT_FIRM_SETTINGS.username}.finance`, [], normalizeFinanceEntry));
  const [deletedFinanceIds, setDeletedFinanceIds] = useState(() => readStoredArray(`marhlab.tenant.${DEFAULT_FIRM_SETTINGS.username}.deleted-finance`, [], (value) => String(value)));
  const [financeCloudEnabled, setFinanceCloudEnabled] = useState(false);
  // Ön muhasebe: ek kayıtlar (hesaplar, virmanlar, taksitler, tekrarlayan giderler) ve paket bayrağı.
  const [financeExtras, setFinanceExtras] = useState<FinanceExtras>(() => readFinanceExtras(`marhlab.tenant.${DEFAULT_FIRM_SETTINGS.username}.`));
  const [financeEnabled, setFinanceEnabled] = useState(() => readFinanceEnabled(`marhlab.tenant.${DEFAULT_FIRM_SETTINGS.username}.`));
  // Paket özellikleri (tenant_features.features). Kayıt yoksa her şey açık sayılır (eski firmalar etkilenmez).
  const [planFeatures, setPlanFeatures] = useState<Record<string, boolean> | null>(() => readPlanFeatures(`marhlab.tenant.${DEFAULT_FIRM_SETTINGS.username}.`));
  const hasFeature = (key: string) => !planFeatures || planFeatures[key] !== false;
  const brandLogo = hasFeature("branding") ? firmSettings.logoUrl : "";
  useLayoutEffect(() => { pdfGenerationRef.current++; setPreparedPdf(null); setPdfStatus(""); }, [workshopSettings.pdfGlassWhite, workshopSettings.pdfShowProjectFeatures, brandLogo]);
  const [exportBusy, setExportBusy] = useState(false);
  const [financeTab, setFinanceTab] = useState<FinanceTab>("overview");
  const [moneyIntent, setMoneyIntent] = useState<MoneyIntent | null>(null);
  const [statementKey, setStatementKey] = useState("");
  const [financeAmount, setFinanceAmount] = useState("");
  const [financeKind, setFinanceKind] = useState("income");
  const [financeDate, setFinanceDate] = useState(new Date().toISOString().slice(0, 10));
  const [financeDescription, setFinanceDescription] = useState("");
  const [financeQuoteCode, setFinanceQuoteCode] = useState("");
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState("all");
  const [ledgerCustomerFilter, setLedgerCustomerFilter] = useState("all");
  const [ledgerDateFilter, setLedgerDateFilter] = useState("");
  const [ledgerAmount, setLedgerAmount] = useState("");
  const [ledgerKind, setLedgerKind] = useState("expense");
  const [ledgerDate, setLedgerDate] = useState(new Date().toISOString().slice(0, 10));
  const [ledgerDescription, setLedgerDescription] = useState("");
  const [ledgerCustomerName, setLedgerCustomerName] = useState("");
  const [ledgerPaymentMethod, setLedgerPaymentMethod] = useState("Nakit");
  const [ledgerDueDate, setLedgerDueDate] = useState("");
  const [trash, setTrash] = useState(() => readStoredArray(`marhlab.tenant.${DEFAULT_FIRM_SETTINGS.username}.trash`, [], normalizeTrashEntry));
  const [cuttingQuote, setCuttingQuote] = useState(null);
  const [manufacturingBusy, setManufacturingBusy] = useState(false);
  const [preparedManufacturingPdf,setPreparedManufacturingPdf]=useState<{key:string;file:File}|null>(null);
  const [tenantCloudReady, setTenantCloudReady] = useState(false);
  // Shared dated defaults are read only by an authenticated firm. Overrides are
  // private to that firm. Never carry a prior tenant's catalog across a session.
  const catalogSession=readAppSession();
  const catalogKey=viewMode==="member"&&!adminSupportFirm&&supabase&&cloudTenantId&&tenantCloudReady&&catalogSession?.username===activeTenantUsername
    ? JSON.stringify([cloudTenantId,activeTenantUsername,catalogSession?.at]) : "";
  const catalogKeyRef=useRef("");
  catalogKeyRef.current=catalogKey;
  const [catalogState,setCatalogState]=useState<{key:string;snapshot:GioSafeCatalogSnapshot|null;loading:boolean;error:string}>({key:"",snapshot:null,loading:false,error:""});
  const catalogSnapshot=catalogState.key===catalogKey&&catalogKey?catalogState.snapshot:null;
  const currentGioSafeCatalog=catalogSnapshot?.catalog??null;
  const [catalogReload,setCatalogReload]=useState(0);
  const catalogWriteRef=useRef("");
  const catalogLoadEpoch=useRef(0);
  useEffect(()=>{
    const epoch=++catalogLoadEpoch.current;
    if(!catalogKey){setCatalogState({key:"",snapshot:null,loading:false,error:""});return;}
    if(catalogWriteRef.current===catalogKey)return;
    let cancelled=false;
    setCatalogState(prev=>({key:catalogKey,snapshot:prev.key===catalogKey?prev.snapshot:null,loading:true,error:""}));
    void fetchGioSafeCatalog(cloudTenantId).then(snapshot=>{
      if(!cancelled&&catalogLoadEpoch.current===epoch&&catalogKeyRef.current===catalogKey)setCatalogState({key:catalogKey,snapshot,loading:false,error:""});
    }).catch(error=>{
      if(!cancelled&&catalogLoadEpoch.current===epoch&&catalogKeyRef.current===catalogKey)setCatalogState({key:catalogKey,snapshot:null,loading:false,error:error instanceof Error?error.message:"Fiyat listesi yüklenemedi."});
    });
    return()=>{cancelled=true;};
  },[catalogKey,catalogReload,cloudRefreshToken]);
  const saveCatalogForFirm=async(catalog:GioSafePriceCatalog):Promise<boolean>=>{
    const key=catalogKey, tenantId=cloudTenantId, snapshot=catalogSnapshot;
    if(!key||!snapshot||catalogState.loading||catalogState.error||catalogWriteRef.current===key)return false;
    catalogWriteRef.current=key;
    catalogLoadEpoch.current++;
    try{
      const version=await saveGioSafeCatalog(tenantId,catalog,snapshot.overrideVersion);
      if(catalogKeyRef.current!==key)return false;
      setCatalogState({key,snapshot:{...snapshot,override:catalog,catalog,overrideVersion:version},loading:false,error:""});
      showToast("Firma fiyatları kaydedildi.","success");return true;
    }catch(error){
      if(catalogKeyRef.current===key){const msg=error instanceof Error?error.message:"Fiyatlar kaydedilemedi.";showToast(msg,"warning");setCatalogReload(n=>n+1);}
      return false;
    }finally{if(catalogWriteRef.current===key)catalogWriteRef.current="";}
  };
  const resetCatalogForFirm=async():Promise<boolean>=>{
    const key=catalogKey,tenantId=cloudTenantId,snapshot=catalogSnapshot;
    if(!key||!snapshot?.defaults||catalogState.loading||catalogState.error||catalogWriteRef.current===key)return false;
    catalogWriteRef.current=key;
    catalogLoadEpoch.current++;
    try{
      await resetGioSafeCatalog(tenantId,snapshot.overrideVersion);
      if(catalogKeyRef.current!==key)return false;
      const refreshed=await fetchGioSafeCatalog(tenantId);
      if(catalogKeyRef.current!==key)return false;
      setCatalogState({key,snapshot:refreshed,loading:false,error:""});
      showToast("Varsayılan fiyatlar geri yüklendi.","success");return true;
    }catch(error){
      if(catalogKeyRef.current===key){showToast(error instanceof Error?error.message:"Varsayılan fiyatlar yüklenemedi.","warning");setCatalogReload(n=>n+1);}
      return false;
    }finally{if(catalogWriteRef.current===key)catalogWriteRef.current="";}
  };
  useEffect(() => {
    if (!bootLoading) return;
    if (tenantCloudReady) { setBootLoading(false); return; }
    // Bağlantı çok yavaşsa ekranı en geç 20 sn sonra kaldır; yerel kayıtlarla devam edilir.
    const timer = window.setTimeout(() => setBootLoading(false), 20000);
    return () => window.clearTimeout(timer);
  }, [bootLoading, tenantCloudReady]);
  const draftBaselineRef = useRef(null);
  const skipSnapshotSyncRef = useRef(false);
  const supportReadOnlyRef = useRef(false);
  const [adminCloudReady, setAdminCloudReady] = useState(false);

  useEffect(() => { writeStoredValue(`marhlab.tenant.${firmSettings.username}.trash`, trash); }, [trash, firmSettings.username]);
  useEffect(() => { writeStoredValue(`marhlab.tenant.${firmSettings.username}.finance`, financeEntries); }, [financeEntries, firmSettings.username]);
  useEffect(() => { writeStoredValue(`marhlab.tenant.${firmSettings.username}.deleted-finance`, deletedFinanceIds); }, [deletedFinanceIds, firmSettings.username]);
  useEffect(() => { writeStoredValue(`marhlab.tenant.${firmSettings.username}.finance-extras`, financeExtras); }, [financeExtras, firmSettings.username]);
  useEffect(() => { writeWorkshopSettings(firmSettings.username, workshopSettings); }, [workshopSettings, firmSettings.username]);
  useEffect(() => { writeLocalGlassBundle(firmSettings.username, { prices: glassPrices, orders: glassOrders, payments: glassPayments }); }, [glassPrices, glassOrders, glassPayments, firmSettings.username]);
  useEffect(() => { try { window.localStorage.setItem(`marhlab.tenant.${firmSettings.username}.finance-enabled`, financeEnabled ? "true" : "false"); } catch { /* storage kapalı */ } }, [financeEnabled, firmSettings.username]);
  useEffect(() => { try { if (planFeatures) window.localStorage.setItem(`marhlab.tenant.${firmSettings.username}.plan-features`, JSON.stringify(planFeatures)); else window.localStorage.removeItem(`marhlab.tenant.${firmSettings.username}.plan-features`); } catch { /* storage kapalı */ } }, [planFeatures, firmSettings.username]);

  useEffect(() => {
    const onStatus = (event) => {
      setSyncState(event.detail?.status || "synced");
      setSyncMessage(event.detail?.message || "");
    };
    window.addEventListener("marhlab:supabase-status", onStatus);
    const stopQueue = subscribeToCloudQueue();
    return () => { window.removeEventListener("marhlab:supabase-status", onStatus); stopQueue(); };
  }, []);

  useEffect(() => {
    if (viewMode !== "admin") { setAdminCloudReady(false); return; }
    if (!supabase) { setAdminCloudReady(true); publishSyncStatus("local"); return; }
    let cancelled = false;
    (async () => {
      try {
        const remote = await fetchAdminTenants();
        if (cancelled) return;
        const merged = new Map<string, any>(adminFirms.filter((firm) => typeof firm.username === "string").map((firm) => [firm.username.toLowerCase(), firm]));
        const removedIds = new Set(adminFirmTombstones.map((item) => item.firm.id));
        const removedUsers = new Set(adminFirmTombstones.map((item) => item.firm.username.toLowerCase()));
        (Array.isArray(remote) ? remote : []).map(tenantFromCloud).map(normalizeAdminFirm).filter((firm) => !removedIds.has(firm.id) && !removedUsers.has(firm.username.toLowerCase())).forEach((firm) => merged.set(firm.username.toLowerCase(), { ...merged.get(firm.username.toLowerCase()), ...firm }));
        setAdminFirms([...merged.values()]);
        setAdminCloudReady(true);
        publishSyncStatus("synced", "Firma kayıtları buluttan güncellendi.");
      } catch (error) {
        if (!cancelled) { reportAppDataIssue("Bulut firma kayıtları", error); setAdminCloudReady(true); publishSyncStatus("error", readableError(error, "Firma kayıtları buluttan alınamadı; yerel kayıtlar kullanılmaya devam ediyor.")); }
      }
    })();
    return () => { cancelled = true; };
  }, [viewMode, adminFirmTombstones]);

  useEffect(() => {
    if (viewMode !== "admin" || !adminCloudReady || !supabase) return;
    const timer = window.setTimeout(() => {
      void persistTenants(adminFirms).then((result) => {
        if (!result.passwordSetFor.length) return;
        // The password now lives only in Supabase Auth; drop the local copy.
        const done = new Set(result.passwordSetFor.map((name) => name.toLowerCase()));
        setAdminFirms((prev) => prev.map((firm) => done.has(String(firm.username || "").toLowerCase()) ? { ...firm, password: "" } : firm));
        showToast(result.passwordSetFor.join(", ") + " için giriş şifresi ayarlandı.");
      });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [adminFirms, adminCloudReady, viewMode]);

  useEffect(() => {
    if (viewMode !== "member") { setTenantCloudReady(false); setSyncBusy(false); return; }
    if (!supabase) { setTenantCloudReady(true); publishSyncStatus("local"); return; }
    let cancelled = false;
    const username = activeTenantUsername || firmSettings.username;
    (async () => {
      try {
        let tenant: any = null;
        let snapshot: Awaited<ReturnType<typeof fetchTenantSnapshot>> = null;
        let readOnlySupport = false;
        if (adminSupportFirm && hasAdminAuditSession()) {
          // Admin support: read through the edge function (service role); no writes from this session.
          try {
            const supportId = /^[0-9a-f-]{36}$/i.test(String(adminSupportFirm.id)) ? String(adminSupportFirm.id) : (await fetchAdminTenants()).find((row: any) => String(row.username || "").toLowerCase() === username)?.id;
            if (supportId) { snapshot = (await fetchTenantSnapshotAsAdmin(supportId)) as Awaited<ReturnType<typeof fetchTenantSnapshot>>; tenant = { id: supportId }; readOnlySupport = Boolean(snapshot); }
          } catch (error) { if (AUTH_MODE === "strict") throw error; }
        }
        supportReadOnlyRef.current = readOnlySupport;
        if (!tenant) tenant = await fetchTenant(username);
        // Başlık ve kurulum için buluttaki firma adı: yerel ayarlarda ad boşsa buluttaki adı kullan (buluta yazılmaz).
        if (!cancelled && tenant && typeof tenant.company_name === "string" && tenant.company_name.trim()) {
          const cloudName = tenant.company_name.trim();
          setFirmSettings((prev) => (prev.companyName && prev.companyName.trim() ? prev : { ...prev, companyName: cloudName }));
          setAdminFirms((prev) => prev.some((f) => String(f.username || "").toLowerCase() === username.toLowerCase()) ? prev.map((f) => String(f.username || "").toLowerCase() === username.toLowerCase() && !String(f.companyName || "").trim() ? { ...f, companyName: cloudName } : f) : [...prev, normalizeAdminFirm({ ...tenantFromCloud(tenant), password: "" })]);
          // Yeni cihazda kurulum penceresi açıldıysa ve bulutta profil doluysa kapat.
        }
        if (!tenant) { if (!cancelled) { setTenantCloudReady(true); setSyncBusy(false); publishSyncStatus("queued", "Bu firma bulutta bulunamadı; yerel kayıtlar korunuyor."); } return; }
        if (cancelled) return;
        if (!snapshot) snapshot = await fetchTenantSnapshot(tenant.id);
        if (cancelled || !snapshot) return;
        skipSnapshotSyncRef.current = true;
        setCloudTenantId(tenant.id);
        const prefix = `marhlab.tenant.${username}.`;
        const cloudCustomers = Array.isArray(snapshot.customers) ? snapshot.customers : [];
        const cloudQuotes = Array.isArray(snapshot.quotes) ? snapshot.quotes : [];
        const remoteCustomers = cloudCustomers.filter((row) => row && !row.is_deleted).map(customerFromCloud).map(normalizeCustomer);
        const remoteQuotes = cloudQuotes.filter((row) => row && !row.is_deleted).map(quoteFromCloud).map((row) => normalizeQuote(unpackQuoteDeliveryDate(row)));
        const deletedQuotes = cloudQuotes.filter((row) => row && row.is_deleted).map((row) => ({ type: "quote", deletedAt: row.deleted_at || new Date().toISOString(), data: normalizeQuote(quoteFromCloud(row)) }));
        const localTrash = readStoredArray(prefix + "trash", [], normalizeTrashEntry);
        const deletedCustomerNames = new Set(cloudCustomers.filter((row) => row && row.is_deleted).map((row) => String(row.name || "").toLocaleLowerCase("tr")));
        const deletedQuoteCodes = new Set([
          ...cloudQuotes.filter((row) => row && row.is_deleted).map((row) => String(row.order_code || "").toLocaleLowerCase("tr")),
        ]);
        // Başarılı bir bulut snapshot'ında bulut yetkili kaynaktır. Yerel
        // listeleri birleştirmek, buluttan silinmiş eski kayıtları normal
        // tarayıcı sekmesinde yeniden göstermeye neden oluyordu.
        const customersByName = new Map(remoteCustomers.filter((customer) => !deletedCustomerNames.has(String(customer.name).toLocaleLowerCase("tr"))).map((customer) => [String(customer.name).toLocaleLowerCase("tr"), customer]));
        const quotesByCode = new Map(remoteQuotes.filter((quote) => !deletedQuoteCodes.has(String(quote.orderCode || "").toLocaleLowerCase("tr"))).map((quote) => [quote.orderCode, quote]));
        const trashByCode = new Map(localTrash.map((entry, index) => [`${entry.type || "quote"}:${entry.data?.orderCode || entry.data?.id || index}`, entry]));
        deletedQuotes.forEach((entry) => trashByCode.set(entry.data.orderCode, entry));
        const loadedSettings = normalizeSettings(settingsFromCloud(snapshot.settings, firmSettings), firmSettings);
        setFirmSettings(loadedSettings);
        // Changes still waiting in the offline queue are not in the cloud yet: keep the
        // local version of those rows instead of letting the cloud copy replace them.
        const reconciledCustomers = readOnlySupport ? [...customersByName.values()] : overlayQueuedRecords([...customersByName.values()], readStoredArray(prefix + "customers", [], normalizeCustomer), readQueuedRows("customers", tenant.id), { recordKey: (item: any) => item.name, rowKey: "name", fromRow: (row) => normalizeCustomer(customerFromCloud(row)) });
        const reconciledQuotes = readOnlySupport ? [...quotesByCode.values()] : overlayQueuedRecords([...quotesByCode.values()], readStoredArray(prefix + "quotes", [], normalizeQuote), readQueuedRows("quotes", tenant.id), { recordKey: (item: any) => item.orderCode, rowKey: "order_code", fromRow: (row) => normalizeQuote(quoteFromCloud(row)), prependNew: true });
        const reconciledTrash = [...trashByCode.values()];
        setCustomers(reconciledCustomers);
        setQuotes(reconciledQuotes);
        setTrash(reconciledTrash);
        if (!readOnlySupport) rememberSyncedTenantRows(tenant.id, loadedSettings, reconciledCustomers, reconciledQuotes, reconciledTrash, cloudCustomers, cloudQuotes);
        writeStoredValue(prefix + "customers", reconciledCustomers);
        writeStoredValue(prefix + "quotes", reconciledQuotes);
        writeStoredValue(prefix + "trash", reconciledTrash);
        setFinanceCloudEnabled(snapshot.financeCloudEnabled);
        setFinanceEnabled((snapshot as any).financeEnabled !== false);
        setPlanFeatures((snapshot as any).planFeatures || null);
        if (snapshot.financeCloudEnabled) {
          const storedDeletedFinanceIds = readStoredArray(prefix + "deleted-finance", [], (value) => String(value));
          const remoteDeletedFinanceIds = Array.isArray(snapshot.deletedFinanceIds) ? snapshot.deletedFinanceIds.map((value) => String(value)) : [];
          const deletedFinanceIdSet = new Set([...deletedFinanceIds, ...storedDeletedFinanceIds, ...remoteDeletedFinanceIds]);
          const cloudFinanceEntries = (Array.isArray(snapshot.financeEntries) ? snapshot.financeEntries : []).flatMap((entry, index) => {
            if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
              reportAppDataIssue(`Bulut finans satırı ${index + 1}`, new Error("Kayıt nesne biçiminde değil; bu satır atlandı."));
              return [];
            }
            return [normalizeFinanceEntry(entryFromRow(entry))];
          });
          // Kuyruk koruması: henüz buluta ulaşmamış yerel kayıtlar ve kuyruktaki değişiklikler kaybolmaz.
          const localFinance = readStoredArray(prefix + "finance", [], normalizeFinanceEntry);
          const reconciledFinance = readOnlySupport ? cloudFinanceEntries.filter((entry) => !deletedFinanceIdSet.has(entry.id)) : mergeCloudWithLocal(cloudFinanceEntries, localFinance, { syncedIds: readSyncedFinanceIds(tenant.id), queuedIds: readQueuedIds("financial_transactions", tenant.id), deletedIds: deletedFinanceIdSet });
          setDeletedFinanceIds([...deletedFinanceIdSet]);
          if (!readOnlySupport) {
            markTombstonesSent(tenant.id, remoteDeletedFinanceIds);
            rememberSyncedFinanceRows(tenant.id, Array.isArray(snapshot.financeEntries) ? snapshot.financeEntries : []);
          }
          setFinanceEntries(reconciledFinance);
          writeStoredValue(prefix + "finance", reconciledFinance);
          writeStoredValue(prefix + "deleted-finance", [...deletedFinanceIdSet]);
          if ((snapshot as any).financeExtrasSupported) {
            const remoteExtras = extrasFromSnapshot(snapshot as any);
            const localExtras = readFinanceExtras(prefix);
            const mergeKey = (key: keyof FinanceExtras) => readOnlySupport ? (remoteExtras[key] as any[]) : mergeCloudWithLocal(remoteExtras[key] as any[], localExtras[key] as any[], { syncedIds: readSyncedExtraIds(tenant.id, key), queuedIds: readQueuedIds(EXTRA_TABLES[key], tenant.id) });
            const reconciledExtras = { accounts: mergeKey("accounts"), transfers: mergeKey("transfers"), installments: mergeKey("installments"), recurring: mergeKey("recurring"), parties: mergeKey("parties"), bills: mergeKey("bills"), cheques: mergeKey("cheques"), cashCounts: mergeKey("cashCounts") } as FinanceExtras;
            if (!readOnlySupport) rememberSyncedFinanceExtras(tenant.id, { accounts: (snapshot as any).financeAccounts, transfers: (snapshot as any).financeTransfers, installments: (snapshot as any).financeInstallments, recurring: (snapshot as any).financeRecurring, parties: (snapshot as any).financeParties, bills: (snapshot as any).financeBills, cheques: (snapshot as any).financeCheques, cashCounts: (snapshot as any).financeCashCounts });
            setFinanceExtras(reconciledExtras);
            writeStoredValue(prefix + "finance-extras", reconciledExtras);
          }
          markTenantStorageSynchronized(username, {
            customerIds: reconciledCustomers.map((item) => item.id),
            quoteIds: reconciledQuotes.map((item) => item.id),
            financeIds: reconciledFinance.map((item) => item.id),
            deletedFinanceIds: [...deletedFinanceIdSet],
          });
        }
        try {
          const remoteGlass = await fetchGlassCloud(tenant.id);
          if (!cancelled) {
            setGlassCloudSupported(remoteGlass.supported);
            const localGlass = readLocalGlassBundle(username);
            const mergedGlass = mergeGlassCloud(localGlass, remoteGlass, tenant.id);
            setGlassPrices(mergedGlass.prices);
            setGlassOrders(mergedGlass.orders.map(normalizeGlassOrder));
            setGlassPayments(mergedGlass.payments.map(normalizeGlassPayment));
            if (remoteGlass.workshop) setWorkshopSettings(normalizeWorkshopSettings(remoteGlass.workshop));
          }
        } catch { if (!cancelled) setGlassCloudSupported(false); }
        setTenantCloudReady(true);
        setSyncBusy(false);
        publishSyncStatus("synced", "Bu firmanın ayar, müşteri ve teklifleri bulutla eşitlendi.");
      } catch (error) {
        if (!cancelled && !supportReadOnlyRef.current) reportCloudAuthFailure(error);
        if (!cancelled) { reportAppDataIssue("Bulut firma verileri", error); setTenantCloudReady(true); setSyncBusy(false); publishSyncStatus("error", readableError(error, "Bulut verileri yüklenemedi; yerel kayıtlar kullanılmaya devam ediyor.")); }
      }
    })();
    return () => { cancelled = true; };
  }, [viewMode, activeTenantUsername, cloudRefreshToken]);

  useEffect(() => {
    if (viewMode !== "member" || !tenantCloudReady || !cloudTenantId || !supabase) return;
    if (supportReadOnlyRef.current) return;
    const skipOrdinarySnapshot = skipSnapshotSyncRef.current;
    const timer = window.setTimeout(() => {
      skipSnapshotSyncRef.current = false;
      if (!skipOrdinarySnapshot) void syncTenantSnapshot(cloudTenantId, firmSettings, customers, quotes, trash, financeEntries, financeCloudEnabled, deletedFinanceIds, readFinanceDeletionTimes(firmSettings.username), financeExtras);
      void syncGlassCloud(cloudTenantId, { prices: glassPrices, orders: glassOrders, payments: glassPayments, workshop: workshopSettings }).then((ok) => setGlassCloudSupported(ok)).catch(() => setGlassCloudSupported(false));
    }, 800);
    return () => window.clearTimeout(timer);
  }, [viewMode, tenantCloudReady, cloudTenantId, firmSettings, customers, quotes, trash, financeEntries, financeCloudEnabled, deletedFinanceIds, financeExtras, glassPrices, glassOrders, glassPayments, workshopSettings]);

  // A queued critical glass action changes local cash/debt only when the server
  // has acknowledged it; reconnect retrieves the actual settled rows.
  useEffect(() => {
    if (viewMode !== "member" || !supabase || !cloudTenantId || supportReadOnlyRef.current) return;
    const refresh = () => { void flushCloudQueue().finally(() => setCloudRefreshToken(value => value + 1)); };
    window.addEventListener("online", refresh);
    return () => window.removeEventListener("online", refresh);
  }, [viewMode, cloudTenantId]);

  const activeSeriesObj = useMemo(
    () => SYSTEM_SERIES.find((s) => s.id === selectedSeriesId) || SYSTEM_SERIES[0],
    [selectedSeriesId]
  );

  const handleSelectSeries = (newSeriesId) => {
    setSelectedSeriesId(newSeriesId);
    const found = SYSTEM_SERIES.find((s) => s.id === newSeriesId);
    if (found) {
      setCustomUnitPrice(found.defaultUnitPrice);
      if (found.category === "Giyotin") {
        setMotorized(true);
        setPanels(3);
      } else {
        setMotorized(false);
        setPanels(found.id==="slide-leon-surme"?3:found.id==="alya-katlanir"?5:7);
      }
      setOpeningDirection(found.id==="slide-leon-surme"?"Çift Yönlü Kayar":defaultOpeningDirection(found.mechType));
    }
  };

  const studioPricingPolicy:QuoteRoundingPolicy=editingQuoteId?resolveQuoteRoundingPolicy(quotes.find(q=>String(q.id)===String(editingQuoteId))?.pricingPolicy):"decimal-v1";
  const currentDraftItem = useMemo(() => {
    const areaM2 =
      ((Number(widthCm) || 0) * (Number(heightCm) || 0) * (Number(quantity) || 1)) / 10000;
    const total = calcQuoteLineTotal({widthCm:Number(widthCm)||0,heightCm:Number(heightCm)||0,quantity:Number(quantity)||1,unitPrice:Number(customUnitPrice)||0},studioPricingPolicy);
    const glassLabelObj = GLASS_OPTIONS.find((g) => g.id === glassType);
    const item = {
      id: "draft-current",
      facadeName: facadeName.trim() || "1. Salon Balkonu",
      seriesId: activeSeriesObj.id,
      seriesName: activeSeriesObj.shortName,
      seriesCode: activeSeriesObj.code,
      mechType: activeSeriesObj.mechType,
      widthCm: Number(widthCm) || 0,
      heightCm: Number(heightCm) || 0,
      panels: Number(panels) || 0,
      openingDirection: normalizeOpeningDirection(activeSeriesObj.mechType, openingDirection),
      angleDeg: Number(angleDeg) || 0,
      quantity: Number(quantity) || 0,
      glassType,
      glassShortLabel: glassLabelObj ? glassLabelObj.short : glassType,
      glassColor,
      aluminumColor,
      motorized,
      unitPrice: customUnitPrice == null || String(customUnitPrice).trim() === "" ? null : Number(customUnitPrice),
      areaM2,
      total,
    };
    const prior = editingItemId ? basketItems.find(row=>row.id===editingItemId) : undefined;
    return carryManualCutList(prior, { ...prior, ...item, glassReferenceId: glassReferenceId && glassReferenceId === matchingDocumentReference(item)?.id ? glassReferenceId : undefined });
  }, [
    facadeName,
    activeSeriesObj,
    widthCm,
    heightCm,
    panels,
    openingDirection,
    angleDeg,
    quantity,
    glassType,
    glassColor,
    aluminumColor,
    motorized,
    customUnitPrice,
    studioPricingPolicy,
    glassReferenceId,
    basketItems,
    editingItemId,
  ]);

  const referenceMatch = matchingDocumentReference(currentDraftItem);
  useEffect(() => { if (glassReferenceId && glassReferenceId !== referenceMatch?.id) setGlassReferenceId(""); }, [glassReferenceId, referenceMatch?.id]);

  // The same committed basket (or the active edited item) powers totals, CAD, PDF and saving.
  const effectiveItems = useMemo(() => quoteItemsForSave(
    (Array.isArray(basketItems) ? basketItems : []).filter(item => item && item.id),
    currentDraftItem, editingItemId,
  ).map(normalizeQuoteItem), [basketItems, currentDraftItem, editingItemId]);

  const draftValues = { editingQuoteId, editingItemId, orderCode, orderCodeAutomatic, projectTitle, customerName, customerPhone, customerAddress,
    selectedArchiveCustomerId: selectedArchiveCustomer?.id || "", selectedCategory, facadeName, selectedSeriesId, widthCm, heightCm,
    panels, openingDirection, angleDeg, quantity, glassType, glassColor, aluminumColor, motorized, customUnitPrice, glassReferenceId, basketItems,
    discountPercent, vatIncluded, showValidity, validityDays, quoteTerms, siteCity, travelCost, teamSize, workDays, profitTier,
    targetProfit, targetProfitPct, priceMode, siteMode, laborKind, procurement, materialCostOverride, materialOverrideGeometry, refreshCostEstimate, saleOnlyCostGeometry };
  const draftSignature = JSON.stringify(draftValues);
  if (draftBaselineRef.current === null) draftBaselineRef.current = draftSignature;
  const draftIsDirty = draftBaselineRef.current !== draftSignature;
  const draftUsername = viewMode === "member" && !adminSupportFirm && readAppSession()?.username === firmSettings.username
    ? firmSettings.username : "";

  const restoreDraftFields = (values: Record<string, any>) => {
    setStudioStep(0); setStudioPreview(false);
    setQuoteValidationMode(null);setSaleOnlyCostGeometry("");
    setGlassReferenceId(""); setTargetProfitPct(30); setProcurement(normalizeGioSafeProcurement(values.procurement)); setOrderCodeAutomatic(values.orderCodeAutomatic===true);
    const setters: Record<string, (value: any) => void> = { editingQuoteId: setEditingQuoteId, editingItemId: setEditingItemId, orderCode: setOrderCode,
      projectTitle: setProjectTitle, customerName: setCustomerName, customerPhone: setCustomerPhone, customerAddress: setCustomerAddress,
      selectedCategory: setSelectedCategory, facadeName: setFacadeName, selectedSeriesId: setSelectedSeriesId, widthCm: setWidthCm,
      heightCm: setHeightCm, panels: setPanels, openingDirection: setOpeningDirection, angleDeg: setAngleDeg, quantity: setQuantity,
      glassType: setGlassType, glassColor: setGlassColor, aluminumColor: setAluminumColor, motorized: setMotorized, customUnitPrice: setCustomUnitPrice, glassReferenceId: setGlassReferenceId,
      basketItems: setBasketItems, discountPercent: (value) => setDiscountPercent(clampQuoteDiscount(value)), vatIncluded: setVatIncluded, showValidity: setShowValidity,
      validityDays: setValidityDays, quoteTerms: setQuoteTerms, siteCity: setSiteCity, travelCost: setTravelCost, teamSize: setTeamSize,
      workDays: setWorkDays, profitTier: setProfitTier, targetProfit: setTargetProfit, targetProfitPct: setTargetProfitPct, priceMode: setPriceMode, siteMode: setSiteMode, laborKind: setLaborKind, materialCostOverride: setMaterialCostOverride, materialOverrideGeometry: setMaterialOverrideGeometry, refreshCostEstimate: setRefreshCostEstimate, saleOnlyCostGeometry:setSaleOnlyCostGeometry };
    Object.entries(setters).forEach(([k, setter]) => { if (Object.prototype.hasOwnProperty.call(values, k)) setter(values[k]); });
    const archived=customers.find(c => c.id === values.selectedArchiveCustomerId) || null;
    setSelectedArchiveCustomer(archived);
    setStudioCustomerMode(!archived && values.customerName && !values.editingQuoteId?"new":"select");
    setStudioCustomerQuery("");setStudioCustomerError("");
  };
  const clearDraftFields = (prefillCustomer?: any) => {
    const system = SYSTEM_SERIES.find(s => s.id === "giosafe-giyotin") || SYSTEM_SERIES[0];
    const nextCode = nextAvailableOrderCode();
    restoreDraftFields({ editingQuoteId: null, editingItemId: null, orderCode: nextCode, orderCodeAutomatic:true, projectTitle: "",
      customerName: prefillCustomer?.name || "", customerPhone: prefillCustomer?.phone || "", customerAddress: prefillCustomer?.address || prefillCustomer?.addresses?.[0] || "",
      selectedCategory: system.category, facadeName: "1. Salon Balkonu", selectedSeriesId: system.id, widthCm: 0, heightCm: 0,
      panels: 3, openingDirection: defaultOpeningDirection(system.mechType), angleDeg: 0, quantity: 1, glassType: "4+12+4",
      glassColor: "Şeffaf+Füme", aluminumColor: "Antrasit Gri", motorized: system.mechType === "giyotin", customUnitPrice: system.defaultUnitPrice,
      basketItems: [], discountPercent: 0, vatIncluded: workshopSettings.vatOnProjects, showValidity: true, validityDays: 7,
      quoteTerms: firmSettings.termsTemplate, siteCity: firmSettings.cityTariffs?.[0]?.city || "Merkez", travelCost: 0, teamSize: 2,
      workDays: 1, profitTier: "retail", targetProfit: 0, targetProfitPct: 30, priceMode: "unit", siteMode: false, laborKind: "install", procurement:DEFAULT_GIOSAFE_PROCUREMENT, materialCostOverride: null, materialOverrideGeometry: "", refreshCostEstimate: false, saleOnlyCostGeometry:"" });
    const archiveMatch=prefillCustomer?.id ? customers.find(c=>c.id===prefillCustomer.id) :
      prefillCustomer?.name ? customers.find(c=>customerNameKey(c.name)===customerNameKey(prefillCustomer.name)) : null;
    setSelectedArchiveCustomer(archiveMatch || null);
    setStudioCustomerMode(prefillCustomer&&!archiveMatch?"new":"select");
    draftBaselineRef.current = null;
  };
  // Bind draft handling to the signed-in company, and reset old form state on account changes.
  useEffect(() => {
    if (!draftUsername) {
      draftOwnerRef.current = ""; setDraftReadyFor(""); draftResumeRef.current = false; setDraftAvailable(null); setDraftStatus("idle");
      return;
    }
    if (draftOwnerRef.current === draftUsername) return;
    draftOwnerRef.current = draftUsername;
    setDraftReadyFor(draftUsername);
    draftResumeRef.current = false;
    clearDraftFields();
    const saved = readQuoteDraft(localStorage, draftUsername);
    const memory = memoryDraftsRef.current.get(draftUsername);
    const stored = memory && (!saved || memory.savedAt >= saved.savedAt) ? memory : saved;
    setDraftAvailable(stored);
    setDraftStatus(stored ? "saved" : "idle");
    // Direct links to the studio resume the local draft automatically.
    if (stored && memberTab === "studio") {
      restoreDraftFields(stored.values);
      draftResumeRef.current = true;
      draftBaselineRef.current = "restored";
    }
  }, [draftUsername]);
  const resumeSavedDraft = () => {
    if (!draftAvailable || draftAvailable.username !== draftUsername) return;
    restoreDraftFields(draftAvailable.values);
    draftResumeRef.current = true;
    draftBaselineRef.current = "restored";
    navigateRoute({ viewMode: "member", memberTab: "studio", overlay: null });
    showToast("Kaydedilmiş taslak geri yüklendi.");
  };
  useEffect(() => {
    if (memberTab === "studio" && draftReadyFor === draftUsername && draftAvailable && !draftResumeRef.current) resumeSavedDraft();
  }, [memberTab, draftReadyFor, draftAvailable]);
  const persistDraft = () => {
    if (!draftUsername || draftReadyFor !== draftUsername || draftOwnerRef.current !== draftUsername || (!draftResumeRef.current && draftAvailable) || !draftIsDirty) return true;
    const savedAt = new Date().toISOString();
    const ok = saveQuoteDraft(localStorage, draftUsername, draftValues, savedAt);
    // Lock even if disk storage is full. Keep the unsaved quote in this tab,
    // accessible only after the same firm's next authenticated login.
    if (ok) memoryDraftsRef.current.delete(draftUsername);
    else memoryDraftsRef.current.set(draftUsername, { version: 1, username: draftUsername, savedAt, values: draftValues });
    setDraftStatus(ok ? "saved" : "failed");
    return ok;
  };
  useEffect(() => {
    if (memberTab !== "studio" || !draftUsername || draftReadyFor !== draftUsername || draftOwnerRef.current !== draftUsername || !draftIsDirty || (!draftResumeRef.current && draftAvailable)) return;
    persistDraft();
  }, [draftSignature, memberTab, draftUsername, draftReadyFor, draftAvailable]);
  useEffect(() => {
    if (!draftUsername || !draftIsDirty || memberTab !== "studio" || draftStatus !== "failed") return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draftUsername, draftIsDirty, memberTab, draftStatus]);
  const discardStoredDraft = () => {
    if (draftUsername) { removeQuoteDraft(localStorage, draftUsername); memoryDraftsRef.current.delete(draftUsername); }
    setDraftAvailable(null); setDraftStatus("idle"); draftResumeRef.current = true;
    draftBaselineRef.current = null;
  };
  const requestMemberNavigation = (nextTab) => {
    if (nextTab === memberTab) return;
    const go = () => {
      if (nextTab === "pending") setQuoteStatusFilter("pending");
      if (nextTab === "approved") setQuoteStatusFilter("approved");
      navigateRoute({ viewMode: "member", memberTab: nextTab, overlay: null });
    };
    if (memberTab === "studio" && draftIsDirty && !persistDraft()) {
      setConfirmDialog({ title: "Taslak bu cihazda saklanamadı", message: "Tarayıcı depolaması dolu veya kapalı. Önce teklifinizi kaydetmeniz önerilir.", confirmLabel: "Yine de ayrıl", onConfirm: go });
      return;
    }
    if (nextTab === "studio" && draftAvailable && !draftResumeRef.current) { resumeSavedDraft(); return; }
    go();
  };
  const navigateFromMobileDock = (nextTab) => {
    if (nextTab === memberTab) { closeOverlay(); return; }
    requestMemberNavigation(nextTab);
  };
  const openLoginModal = () => {
    setLoginPasswordVisible(false); setLoginHelp(false);
    const remembered = readRememberedUsername();
    if (remembered) setLoginUser(remembered);
    setRememberLogin(Boolean(remembered));
    navigateRoute({ overlay: "login" });
  };
  const closeOverlay = () => navigateRoute({ overlay: null });
  const openFinanceCustomer = (customer) => {
    setFinanceCustomer(customer);
    navigateRoute({ viewMode: "member", overlay: "finance" }, { financeCustomer: customer });
  };
  const openCuttingQuote = (quote) => {
    setCuttingQuote(quote);
    navigateRoute({ viewMode: "member", overlay: "cutting" }, { cuttingQuote: quote });
  };
  const liveCuttingQuote = cuttingQuote ? quotes.find(q=>q.id===cuttingQuote.id && q.status==="approved") : null;
  const manufacturingFirm = {companyName:firmSettings.companyName,companyPhone:formatPhoneDisplay(firmSettings.phone)||firmSettings.phone,contactName:firmSettings.ownerName,companyEmail:firmSettings.email,companyAddress:firmSettings.address,logoUrl:brandLogo,brandColor:firmSettings.brandColor};
  const manufacturingInputKey = (q, linked) => JSON.stringify([q,manufacturingFirm,workshopSettings.cutAllowanceMm,linked,glassCommitContext.current]);
  const manufacturingContextRef=useRef("");
  manufacturingContextRef.current=liveCuttingQuote
    ? manufacturingInputKey({...liveCuttingQuote,deliveryDate:readQuoteDeliveryDate(liveCuttingQuote)},findLiveGlassOrderForQuote(glassOrders,liveCuttingQuote.id))
    : "";

  const saveManualManufacturing = (itemId:string,list:ManualCutList,expectedGeometry:string,expectedStored:string) => {
    if (adminSupportFirm || !liveCuttingQuote || !hasFeature("cut_list")) return false;
    const oldItem=liveCuttingQuote.items?.find(it=>it.id===itemId);
    if(!oldItem || manualFacadeFingerprint(oldItem)!==expectedGeometry || JSON.stringify(normalizeManualCutList(oldItem.manualCutList)??null)!==expectedStored) return false;
    const normalized=normalizeManualCutList(list);
    if(!normalized || normalized.verification && manualCutListStatus({...oldItem,manualCutList:normalized}).state!=="verified")return false;
    // Internal production notes do not change commercial quotation revision or cost.
    const updated={...liveCuttingQuote,items:liveCuttingQuote.items.map(it=>it.id===itemId?{...it,manualCutList:normalized}:it)};
    setQuotes(prev=>prev.map(q=>q.id===updated.id?updated:q));
    setCuttingQuote(updated);
    showToast(normalized.verification?"Profil doğrulaması kaydedildi.":"Profil taslağı kaydedildi.");
    return true;
  };
  const outputManufacturingForm = async (mode: "prepare" | "pdf" | "print") => {
    if (!liveCuttingQuote || manufacturingBusy || !liveCuttingQuote.items?.length || !hasFeature("cut_list")) return;
    const quote = {...liveCuttingQuote, deliveryDate: readQuoteDeliveryDate(liveCuttingQuote)};
    const linkedGlassOrder=findLiveGlassOrderForQuote(glassOrders,quote.id);
    const cacheKey=manufacturingInputKey(quote,linkedGlassOrder);
    if(mode!=="print" && preparedManufacturingPdf?.key===cacheKey) {
      if(mode==="prepare")return;
      try {downloadPdfFile(preparedManufacturingPdf.file);showToast("İmalat PDF indirme başlatıldı.");}
      catch {showToast("İndirme başlatılamadı. PDF hazır; tekrar deneyin.");}
      return;
    }
    const target = mode === "print" ? window.open("", "_blank") : null;
    if (mode === "print" && !target) { showToast("Yazdırma penceresi engellendi. İmalat PDF indir seçeneğini kullanın."); return; }
    if (target) { target.opener=null; target.document.title="İmalat formu hazırlanıyor"; target.document.body.textContent="İmalat formu hazırlanıyor…"; }
    setManufacturingBusy(true);
    try {
      const [{renderManufacturingJpegPages,generateManufacturingPdf},{showGlassOrderPrintPreview,downloadPdfFile}] = await Promise.all([import("./lib/manufacturing-form"),import("./lib/glass-order-pdf")]);
      if (target) {
        const pages=await renderManufacturingJpegPages(quote,firmSettings.companyName,workshopSettings.cutAllowanceMm,linkedGlassOrder,manufacturingFirm);
        if(manufacturingContextRef.current!==cacheKey){if(!target.closed)target.close();showToast("Proje veya cam ölçüleri değişti; belgeyi yeniden hazırlayın.");return;}
        if (!target.closed) await showGlassOrderPrintPreview(target,pages,quote.orderCode,"İmalat formu");
      } else {
        const file=await generateManufacturingPdf(quote,firmSettings.companyName,workshopSettings.cutAllowanceMm,linkedGlassOrder,manufacturingFirm);
        if(manufacturingContextRef.current!==cacheKey){showToast("Proje veya cam ölçüleri değişti; belgeyi yeniden hazırlayın.");return;}
        setPreparedManufacturingPdf({key:cacheKey,file});
        if(mode==="pdf")try {downloadPdfFile(file);showToast("İmalat PDF indirme başlatıldı.");}
        catch {showToast("İmalat PDF hazır. İndirmek için PDF İndir’e tekrar dokunun.");}
        else showToast("İmalat PDF hazır. WhatsApp veya indirme seçeneğini kullanın.");
      }
    } catch (error) { if (target && !target.closed) target.close(); showToast("İmalat formu hazırlanamadı. Ölçüleri kontrol edip tekrar deneyin."); }
    finally { setManufacturingBusy(false); }
  };
  const calcQuoteTotals = (items, discount = 0, vat = false) => calcQuoteTotalsPure(items, discount, vat, firmSettings.vatRate, studioPricingPolicy);

  const quoteTotalsOf = (q) => calcQuoteTotalsPure(Array.isArray(q?.items) ? q.items : [], q?.discountPercent, q?.vatIncluded, resolveQuoteVatRate(q?.vatRate, firmSettings.vatRate),resolveQuoteRoundingPolicy(q?.pricingPolicy));
  const quoteTotal = (q) => quoteTotalsOf(q).grandTotal;
  const openGlassOrderFromQuote = (quote) => {
    if (!quote?.id) return;
    const existing = findLiveGlassOrderForQuote(glassOrders, quote.id);
    if (existing) {
      setGlassFocusOrderId(existing.id);
      requestMemberNavigation("glass");
      showToast(`${existing.orderCode} cam siparişi açıldı.`);
      return;
    }
    const customer = customers.find((row) => String(row.name || "").toLocaleLowerCase("tr") === String(quote.customerName || "").toLocaleLowerCase("tr"));
    const order = buildGlassOrderFromQuote(quote, glassOrders.filter((row) => !row.isDeleted), workshopSettings, {
      customerId: customer?.id || "",
      salePrice: quoteTotal(quote),
      prices: glassPrices,
    });
    const catalogRate=glassOrderCatalogRate(order,glassPrices,currentGioSafeCatalog);
    const pricedOrder=catalogRate?{...order,unitPriceOverride:catalogRate.netUnitPrice}:order;
    setGlassOrders((prev) => [pricedOrder, ...prev]);
    setGlassFocusOrderId(order.id);
    requestMemberNavigation("glass");
    showToast(order.lines.some(line => line.widthMm > 0 && line.heightMm > 0) ? `${order.orderCode} tahmini ölçülerle oluşturuldu; üretim onayı gerekli.` : "Taslak açıldı; teklif ölçüleri geçersiz, elle kontrol edin.");
  };

  const studioVatRate = resolveQuoteVatRate(quotes.find(q => q.id === editingQuoteId)?.vatRate, firmSettings.vatRate);
  const financialSummary = useMemo(() => {
    return calcQuoteTotalsPure(effectiveItems, discountPercent, vatIncluded, studioVatRate,studioPricingPolicy);
  }, [effectiveItems, discountPercent, vatIncluded, studioVatRate,studioPricingPolicy]);

  const estimateSettings = {
    glassPricePerM2: Number(firmSettings.glassPricePerM2 ?? 850),
    aluminumKgPrice: Number(firmSettings.aluminumKgPrice || 0), workshop: workshopSettings,
    dailyAllowance: Number(firmSettings.dailyAllowance || 0),
  };
  const consumptionOptions={kerfMm:workshopSettings.sawKerfMm,trimTotalMm:workshopSettings.profileTrimTotalMm??20,maxScrapLengthMm:workshopSettings.maxScrapLengthMm};
  const hasGioSafe=effectiveItems.some(item=>item.seriesId==="giosafe-giyotin");
  const activeProcurement=hasGioSafe?procurement:undefined;
  const autoGioSafe=useMemo(()=>hasGioSafe&&currentGioSafeCatalog&&activeProcurement?automaticGioSafeCost(effectiveItems,consumptionOptions,currentGioSafeCatalog,currentGioSafeCatalog.accessoryMotorAllowance?.netPerSystem,activeProcurement):null,[effectiveItems,currentGioSafeCatalog,hasGioSafe,activeProcurement,consumptionOptions.kerfMm,consumptionOptions.trimTotalMm,consumptionOptions.maxScrapLengthMm]);
  const requiresGioSafeMaterial=hasGioSafe&&(isSupabaseConfigured||!!currentGioSafeCatalog||gioSafeRequiresExplicitMaterial(effectiveItems,consumptionOptions));
  const catalogMaterial=autoGioSafe?.cost&&autoGioSafe.plan?{...autoGioSafe.cost,extrapolated:autoGioSafe.plan.source==="giosafe-extrapolated",usedReverseGlassRate:"usedReverseGlassRate" in autoGioSafe&&!!autoGioSafe.usedReverseGlassRate,usedFinishProxy:"usedFinishProxy" in autoGioSafe&&!!autoGioSafe.usedFinishProxy,accessoryBasis:"accessoryBasis" in autoGioSafe?autoGioSafe.accessoryBasis:undefined}:null;
  const materialGeometry = (items,p:GioSafeProcurement|undefined) => costSignature(items, { travelCost: 0, teamSize: 0, workDays: 0, procurement:p });
  const setQuoteLaborKind = (kind: LaborKind) => {
    if (kind === laborKind) return;
    setLaborKind(kind);
    if (kind === "knockdown") { setTeamSize(0); setWorkDays(0); }
    else if (!teamSize || !workDays) { setTeamSize(2); setWorkDays(1); }
  };
  const applyStudioTier=(tier:ProfitTier)=>{
    const kind = tier === "knockdown" ? "knockdown" : "install";
    if(hasGioSafe&&(requiresGioSafeMaterial||materialCostOverride!==null||studioCostSummary.catalogMaterial)){
      if(invalidMaterialOverride||!studioCostSummary.costValid){showToast("Önce geçerli malzeme maliyetini belirleyin.","warning");return;}
      const nextTeam=kind==="knockdown"?0:teamSize||2,nextDays=kind==="knockdown"?0:workDays||1;
      const cost=studioProfit(effectiveItems,SYSTEM_SERIES,{...estimateSettings,travelCost,teamSize:nextTeam,workDays:nextDays,laborKind:kind,materialOverride:studioCostSummary.material,requiresExplicitMaterial:true,pricingPolicy:studioPricingPolicy},financialSummary);
      const plan=cost.costValid?planStudioTargetPrices(effectiveItems,cost.totalCost,cost.totalCost*profitPctForTier(workshopSettings,tier)/100,Number(discountPercent),studioPricingPolicy):null;
      if(!plan){showToast("Geçerli maliyet ve ölçüler gerekli.","warning");return;}
      setProfitTier(tier);setQuoteLaborKind(kind);for(const item of plan.items)setStudioItemPrice(item.id,item.unitPrice);return;
    }
    const priced = effectiveItems.map(item=>{
      const base=estimateItemCostPerM2(item,SYSTEM_SERIES,estimateSettings.aluminumKgPrice,estimateSettings.glassPricePerM2)*(1+workshopSettings.scrapRatePct/100);
      const area=Number(item.widthCm)*Number(item.heightCm)/10000;
      if(!Number.isFinite(base)||base<=0||!(area>0))return null;
      const legacyLabor=calcLaborCost(workshopSettings,kind,area,2*(Number(item.widthCm)+Number(item.heightCm))/100);
      const laborRate=kind==="knockdown"?workshopSettings.knockdownLaborPerM2:workshopSettings.installLaborPerM2;
      const meterRate=kind==="knockdown"?workshopSettings.knockdownLaborPerMtul:workshopSettings.installLaborPerMtul;
      const labor=(studioPricingPolicy==="decimal-v1"?calcQuoteLaborTotal([{...item,quantity:1}],laborRate,meterRate)??legacyLabor:legacyLabor)/area;
      const price=applyProfitMargin(base+labor,profitPctForTier(workshopSettings,tier));
      return Number.isFinite(price)&&price>=0?{id:item.id,price}:null;
    });
    if(!priced.length||priced.some(item=>!item)){showToast("Ölçüleri ve geçerli malzeme tarifelerini doğrulayın.","warning");return;}
    setProfitTier(tier);setQuoteLaborKind(kind);
    for(const item of priced)if(item)setStudioItemPrice(item.id,item.price);
  };
  const setStudioItemPrice=(id:string,value:number|null)=>{
    if(!basketItems.length||editingItemId===id){setCustomUnitPrice(value);return;}
    setBasketItems(prev=>prev.map(item=>item.id===id?{...item,unitPrice:value,total:calcQuoteLineTotal({...item,unitPrice:value},studioPricingPolicy)}:item));
  };
  const currentMaterialGeometry = materialGeometry(effectiveItems,activeProcurement);
  const invalidMaterialOverride = materialCostOverride !== null && (!Number.isFinite(materialCostOverride) || materialCostOverride <= 0 || materialOverrideGeometry !== currentMaterialGeometry);
  const savedQuoteCost = (q) => {
    const estimate = readCostEstimate(q?.costEstimate);
    return estimate && readCostEstimate(estimate, costSignature(q.items || [], {
      travelCost: Number(q.travelCost || 0), teamSize: Number(q.teamSize ?? 2), workDays: Number(q.workDays ?? 1), materialOverride: estimate.materialOverride, laborKind: estimate.laborKind ?? q.laborKind ?? "install", procurement:q.procurement,
    }));
  };
  const existingCostEstimate = savedQuoteCost(quotes.find(q => q.id === editingQuoteId));
  const studioCostSummary = studioProfit(effectiveItems, SYSTEM_SERIES, {
    ...estimateSettings, travelCost, teamSize, workDays, laborKind,
    materialOverride: invalidMaterialOverride ? null : materialCostOverride,
    requiresExplicitMaterial:requiresGioSafeMaterial,catalogMaterial,procurement:activeProcurement,pricingPolicy:studioPricingPolicy,
  }, financialSummary, refreshCostEstimate ? undefined : existingCostEstimate);

  const saleOnlyCostAllowed=studioCostSummary.materialMissing&&priceMode==="unit"&&saleOnlyCostGeometry===currentMaterialGeometry&&!invalidMaterialOverride;
  const profitTargetValue=priceMode==="percent"?Number(targetProfitPct)*studioCostSummary.totalCost/100:Number(targetProfit);
  const targetShortfall = (priceMode === "target"||priceMode==="percent") && (!Number.isFinite(profitTargetValue) || profitTargetValue < 0 || !studioCostSummary.costValid || studioCostSummary.profit + 0.01 < profitTargetValue);
  const applyTargetProfit = () => {
    if (invalidMaterialOverride) { showToast("Malzeme toplamını yeni ölçülere göre tekrar girin veya alanı temizleyin.", "warning"); return; }
    if (effectiveItems.some(item => quoteItemFieldErrors(item).some(error => error.field !== "unitPrice"))) {
      showToast("Hedef kârı uygulamak için teklif kalemlerinin ölçü ve adetlerini kontrol edin.", "warning");
      return;
    }
    if (!studioCostSummary.costValid || (laborKind === "install" && (Number(teamSize) < 1 || Number(workDays) < 1))) {
      showToast("Geçerli malzeme tarifeleri, ölçüler, işçilik ve saha giderleri gerekli. Doğrulanmış malzeme toplamı da girebilirsiniz.", "warning");
      return;
    }
    const plan = planStudioTargetPrices(effectiveItems, studioCostSummary.totalCost, profitTargetValue, Number(discountPercent),studioPricingPolicy);
    if (!plan) {
      showToast("Hedef kâr hesaplanamadı. Ölçüleri, maliyeti, hedefi ve %0–60 iskonto oranını kontrol edin.", "warning");
      return;
    }
    if (!basketItems.length) setCustomUnitPrice(Number(plan.items[0].unitPrice));
    else {
      const prices = new Map(plan.items.map(item => [item.id, Number(item.unitPrice)]));
      setBasketItems(prev => prev.map(item => {
        const unitPrice = prices.get(item.id);
        if (unitPrice === undefined) return item;
        const area = Number(item.widthCm) * Number(item.heightCm) * Number(item.quantity || 1) / 10000;
        return { ...item, unitPrice, total: calcQuoteLineTotal({...item,unitPrice},studioPricingPolicy) };
      }));
      if (editingItemId && prices.has(editingItemId)) setCustomUnitPrice(prices.get(editingItemId));
    }
    showToast("Hedef kâr uygulandı.", "success");
  };

  const matchingCustomers = useMemo(() => {
    const q=customerNameKey(studioCustomerQuery);
    const digits=q.replace(/\D/g,"");
    return customers.filter(c=>!q||customerNameKey(c.name).includes(q)||(digits.length>0&&String(c.phone||"").replace(/\D/g,"").includes(digits)))
      .sort((a,b)=>a.name.localeCompare(b.name,"tr"));
  }, [studioCustomerQuery,customers]);
  const studioSelectedCustomer=customers.find(c=>c.id===selectedArchiveCustomer?.id&&customerNameKey(c.name)===customerNameKey(customerName)) || null;
  const selectStudioCustomer = (c) => {
    setCustomerName(c.name);setCustomerPhone(c.phone||"");setCustomerAddress("");
    setSelectedArchiveCustomer(c);setStudioCustomerError("");setStudioCustomerQuery("");
    setQuoteValidationMode(null);
  };
  const changeStudioCustomer = () => {
    setSelectedArchiveCustomer(null);setCustomerName("");setCustomerPhone("");setCustomerAddress("");
    setStudioCustomerMode("select");setStudioCustomerQuery("");setStudioCustomerError("");
    setQuoteValidationMode(null);
  };
  const createStudioCustomer = () => {
    const name=cleanCustomerName(customerName);
    const checked=resolveQuoteCustomer(customers,{name,phone:customerPhone});
    const error=customerNameCollision(customers,name)?"Bu isim kayıtlı. Aynı müşteriyi listeden seçin veya ayırt edici isim ekleyin.":checked.error;
    if(error){
      setStudioCustomerError(error);showToast(error,"warning");
      document.getElementById(checked.field==="customerPhone"?"quote-field-customerPhone":"quote-field-customerName")?.focus();
      return;
    }
    const address=customerAddress.trim();
    const next={id:crypto.randomUUID?.()||`c-${Date.now()}-${Math.random()}`,name,phone:checked.phone||"",addresses:address?[address]:[],address};
    setCustomers(prev=>[next,...prev]);
    setCustomerName(name);setCustomerPhone(next.phone);setCustomerAddress(address);setSelectedArchiveCustomer(next);
    setStudioCustomerQuery("");setStudioCustomerError("");setQuoteValidationMode(null);
    showToast("Yeni müşteri kaydedildi ve seçildi.");
  };

  const sortedCustomers = useMemo(() => {
    return [...customers].sort((a, b) => a.name.localeCompare(b.name, "tr"));
  }, [customers]);

  const pendingQuotes = useMemo(() => quotes.filter((q) => q.status === "pending"), [quotes]);
  const quotesExportSpec = (list: any[], name: string, title: string) => {
    const rows = quoteExportRows(list, quoteTotal);
    return { name: name + "-" + todayTR(), title, subtitle: list.length + " teklif", sheets: [{ name: title.slice(0, 31), rows, moneyCols: [6] }], summary: [["Toplam", list.reduce((sum, q) => sum + (quoteTotal(q) || 0), 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺"]] as Array<[string, string]> };
  };
  const customersExportSpec = (list: any[]) => ({ name: "musteriler-" + todayTR(), title: "Müşteri listesi", subtitle: list.length + " müşteri", sheets: [{ name: "Müşteriler", rows: customerExportRows(list) }] });
  const approvedQuotes = useMemo(() => quotes.filter((q) => q.status === "approved"), [quotes]);
  // Ön muhasebe: tek kaynak. Onaylı teklifler "tahsilat bekleyen iş", giderler alacağı etkilemez.
  const projectedGlassEntries = useMemo(() => linkedGlassFinanceEntries(glassOrders, glassPayments, financeEntries as FinanceEntry[]), [glassOrders, glassPayments, financeEntries]);
  const effectiveLedger = useMemo(() => effectiveFinanceEntries(financeEntries as FinanceEntry[], financeExtras.cheques), [financeEntries,financeExtras.cheques]);
  const allFinanceEntries = useMemo(() => [...effectiveLedger, ...projectedGlassEntries], [effectiveLedger, projectedGlassEntries]);
  const isLinkedGlassEntry = (id: string) => glassPayments.some(p => p.id === id && !p.isDeleted && glassPaymentAccountId(p));
  const todayDate = todayTR();
  const financeJobs = useMemo(() => approvedQuotes.map((quote) => {
    const totals = quoteTotalsOf(quote);
    return { id: String(quote.id), orderCode: String(quote.orderCode || ""), customerName: String(quote.customerName || ""), total: totals.grandTotal, saleExVat: totals.grandTotal - totals.vatAmount, vatRate: !quote.vatIncluded ? null : isValidQuoteVatRate(quote.vatRate) ? Number(quote.vatRate) : undefined, date: quote.date, projectTitle: quote.projectTitle || "" };
  }), [approvedQuotes, firmSettings.vatRate]);
  const activeFinanceInstallments = useMemo(() => collectibleInstallments(financeExtras.installments, financeJobs), [financeExtras.installments, financeJobs]);
  const issuedGlassCosts = useMemo(() => recordedGlassJobCosts(glassOrders, glassPrices, glassPayments), [glassOrders, glassPrices, glassPayments]);
  const financeCustomers = useMemo(() => customers.map((customer) => ({ id: String(customer.id), name: String(customer.name || "") })), [customers]);
  const receivables = useMemo(() => computeReceivables(financeJobs, allFinanceEntries, financeCustomers, issuedGlassCosts), [financeJobs, allFinanceEntries, financeCustomers, issuedGlassCosts]);
  const financeDefaultAccountId = defaultFinanceAccountId(firmSettings.username);
  const financeChequeAccountId = chequePortfolioId(firmSettings.username);
  const financeLockedUntil = String(firmSettings.financeLockedUntil || "");
  const financeAccounts = useMemo(() => activeAccounts(financeExtras,allFinanceEntries), [financeExtras,allFinanceEntries]);
  const financeBalances = useMemo(() => accountBalances(financeAccounts, allFinanceEntries, financeExtras.transfers, financeDefaultAccountId), [financeAccounts, allFinanceEntries, financeExtras.transfers, financeDefaultAccountId]);
  const overallReceivables = receivables.totalRemaining;
  const netCash = financeBalances.total;
  const jobStatusById = useMemo(() => new Map(receivables.jobs.map((item) => [item.job.id, item])), [receivables]);
  // "Bugün / Bu ay" bakış kartı: yalnız cihazdaki teklif ve mali hareketlerden hesaplanır.
  const liveGlassOrders = useMemo(() => glassOrders.filter((row) => !row.isDeleted), [glassOrders]);
  const glassDebt = useMemo(() => supplierPayableTotal(liveGlassOrders, glassPrices, glassPayments), [liveGlassOrders, glassPrices, glassPayments]);
  const unknownGlassDebt = liveGlassOrders.filter(order => order.orderStatus !== "draft" && !hasRecordedGlassCost(order, glassPrices)).length;
  const homeGlance = useMemo(() => summarizeHome(
    quotes.map((q) => ({ ...q, total: quoteTotal(q) })),
    allFinanceEntries,
    new Date(),
    liveGlassOrders.filter(order => order.orderStatus !== "draft").map((order) => ({
      id: order.id,
      orderCode: order.orderCode,
      customerName: order.customerName,
      jobName: order.jobName,
      date: order.issuedAt || order.createdAt,
      amount: hasRecordedGlassCost(order, glassPrices) ? orderBalance(order, glassPrices, glassPayments).payable : 0,
      amountKnown: hasRecordedGlassCost(order, glassPrices),
      dateKnown: Boolean(order.issuedAt),
      isDeleted: order.isDeleted,
    })),
  ), [quotes, allFinanceEntries, liveGlassOrders, glassPrices, glassPayments]);
  const financeReceipts = useMemo(() => (financeCloudEnabled && cloudTenantId && !adminSupportFirm ? createReceiptApi(cloudTenantId) : null), [financeCloudEnabled, cloudTenantId, adminSupportFirm]);
  const visibleCustomers = sortedCustomers.filter((customer) =>
    `${customer.name} ${customer.phone || ""} ${customer.city || ""} ${customer.district || ""} ${customer.address || ""} ${(Array.isArray(customer.addresses) ? customer.addresses : []).join(" ")}`.toLocaleLowerCase("tr").includes(customerSearch.toLocaleLowerCase("tr"))
  );
  const nextAvailableOrderCode = (quotesToCheck = quotes, trashToCheck = trash, numberFloor = firmSettings.nextOrderNumber) => {
    const allQuotes = [...quotesToCheck, ...trashToCheck.map((entry) => entry.data).filter(Boolean)];
    const used = new Set(allQuotes.map((quote) => String(quote.orderCode || "").trim().toLocaleLowerCase("tr")));
    const generated = nextProjectCode({ ...workshopSettings, projectCodePrefix: workshopSettings.projectCodePrefix || firmSettings.orderPrefix || "PRJ", projectCodeNext: Math.max(workshopSettings.projectCodeNext || 1, Number(numberFloor || 1)) }, used);
    return generated.code;
  };
  // A fresh form may mount before remote tenant settings, quotes and trash arrive.
  // Only refresh an untouched, app-generated identifier; preserve manual/draft edits.
  useEffect(()=>{
    if(!draftUsername||draftReadyFor!==draftUsername||editingQuoteId||!orderCodeAutomatic||(draftAvailable&&!draftResumeRef.current))return;
    const next=nextAvailableOrderCode();
    if(next===orderCode)return;
    if(!draftIsDirty)draftBaselineRef.current=JSON.stringify({...draftValues,orderCode:next});
    setOrderCode(next);
  },[draftUsername,draftReadyFor,editingQuoteId,orderCodeAutomatic,orderCode,quotes,trash,firmSettings.nextOrderNumber,firmSettings.orderPrefix,workshopSettings.projectCodeNext,workshopSettings.projectCodePrefix,draftAvailable]);

  // Reload of a member page: restore the signed-in firm's local data (not the default firm).
  useEffect(() => {
    const session = readAppSession();
    if (!session || session.username === activeTenantUsername) return;
    const normalized = session.username;
    const firm = adminFirms.find((item) => String(item.username || "").toLowerCase() === normalized) || { username: normalized, companyName: normalized };
    const prefix = "marhlab.tenant." + normalized + ".";
    const storedSettings = mergeStoredSettings({}, readStoredObject(prefix + "settings"));
    setActiveTenantUsername(normalized);
    setCloudTenantId("");
    setTenantCloudReady(false);
    setFirmSettings(normalizeSettings({ ...DEFAULT_FIRM_SETTINGS, username: normalized, companyName: firm.companyName, ownerName: firm.ownerName || "", phone: firm.phone || "", address: firm.address || "", ...storedSettings }));
    setCustomers(readStoredArray(prefix + "customers", [], normalizeCustomer));
    setQuotes(readStoredArray(prefix + "quotes", [], normalizeQuote));
    setTrash(readStoredArray(prefix + "trash", [], normalizeTrashEntry));
    setFinanceEntries(readStoredArray(prefix + "finance", [], normalizeFinanceEntry));
    setDeletedFinanceIds(readStoredArray(prefix + "deleted-finance", [], (value) => String(value)));
    setFinanceExtras(readFinanceExtras(prefix)); setFinanceEnabled(readFinanceEnabled(prefix)); setPlanFeatures(readPlanFeatures(prefix));
    setFinanceCloudEnabled(false);
    const glassBundle = readLocalGlassBundle(normalized);
    setGlassPrices(glassBundle.prices); setGlassOrders(glassBundle.orders); setGlassPayments(glassBundle.payments);
    setWorkshopSettings(readWorkshopSettings(normalized, storedSettings));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Member page without a usable Supabase Auth session: back to the login screen.
  // Local records and the offline queue stay on the device and are sent after login.
  const requireRelogin = () => {
    const session = readAppSession();
    clearAppSession();
    if (session?.username) setLoginUser(session.username);
    setLoginPass("");
    setLoginError(SESSION_RENEW_MESSAGE);
    navigateRoute({ viewMode: "landing", adminDrawer: false, overlay: "login" });
  };

  // Firma oturumu: giriş geçmişi (oturum sürdürme), sözleşme onayı ve duyurular edge function üzerinden.
  const loginEventSentRef = useRef(false);
  const [memberGate, setMemberGate] = useState<{ status: "idle" | "loading" | "ok" | "needs_terms"; previous?: string | null; busy?: boolean; error?: string }>({ status: "idle" });
  const [memberNotices, setMemberNotices] = useState<MemberAnnouncement[]>([]);
  useEffect(() => {
    if (viewMode !== "member" || adminSupportFirm || !supabase || AUTH_MODE !== "strict" || readAppSession()?.via !== "auth") return;
    let cancelled = false;
    if (!loginEventSentRef.current) { loginEventSentRef.current = true; void Promise.resolve(recordMemberEvent("session_resume")).catch(() => undefined); }
    setMemberGate((prev) => (prev.status === "idle" ? { status: "loading" } : prev));
    void memberBootstrap().then((data) => {
      if (cancelled) return;
      setMemberNotices(data.announcements || []);
      setMemberGate(data.consent?.version === TERMS_VERSION ? { status: "ok" } : { status: "needs_terms", previous: data.consent?.version || null });
    }).catch(() => {
      // Çevrimdışı / geçici hata: çalışmayı engelleme, bir sonraki açılışta tekrar sorulur.
      if (!cancelled) setMemberGate({ status: "ok" });
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, adminSupportFirm, activeTenantUsername]);
  const acceptCurrentTerms = async () => {
    setMemberGate((prev) => ({ ...prev, busy: true, error: undefined }));
    try { await acceptTerms(TERMS_VERSION); setMemberGate({ status: "ok" }); }
    catch (error) { setMemberGate((prev) => ({ ...prev, busy: false, error: "Onay kaydedilemedi: " + (error instanceof Error ? error.message : String(error)) })); }
  };
  const dismissNotice = (id: string) => {
    setMemberNotices((prev) => prev.filter((item) => item.id !== id));
    void Promise.resolve(dismissAnnouncement(id)).catch(() => undefined);
  };

  // Route gate: member pages need a signed-in firm, admin pages an admin session.
  useEffect(() => {
    const marker = readAppSession();
    const wrongTabSession = viewMode === "member" && !adminSupportFirm && memberIdleIdentity(marker) !== memberIdleIdentityRef.current;
    if (wrongTabSession || !routeAllowed(viewMode, { tenantSession: marker, adminSession: hasAdminAuditSession(), supportSession: Boolean(adminSupportFirm) })) {
      navigateRoute({ viewMode: "landing", adminDrawer: false, overlay: "login" });
      return;
    }
    // Strict mode: the marker alone is not enough; the Supabase session must exist and
    // belong to the same firm. Offline ("unknown") never logs anyone out.
    if (viewMode !== "member" || AUTH_MODE !== "strict" || adminSupportFirm || !supabase) return;
    let cancelled = false;
    void readAuthSession().then((auth) => {
      if (cancelled || authSessionMatches(readAppSession(), auth)) return;
      if (auth.status === "present") void signOutTenant();
      requireRelogin();
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, adminSupportFirm]);

  // A firm read/write was refused as unauthenticated (401/403/42501): if the device has
  // no valid Supabase session for this firm, ask for the password again (any mode).
  useEffect(() => {
    if (viewMode !== "member" || adminSupportFirm || !supabase) return;
    let checking = false;
    const stop = subscribeToAuthRequired(() => {
      if (checking) return;
      checking = true;
      void readAuthSession().then(async (auth) => {
        if (auth.status === "unknown" || authSessionMatches(readAppSession(), auth)) return;
        if (auth.status === "present") await signOutTenant();
        requireRelogin();
      }).finally(() => { checking = false; });
    });
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, adminSupportFirm]);

  // New build live (version.json): reload right away when nobody is working in the
  // member pages, otherwise when the tab is next opened again (or via the banner).
  const viewModeRef = useRef(viewMode);
  viewModeRef.current = viewMode;
  const pendingBuildRef = useRef("");
  const [newBuildReady, setNewBuildReady] = useState(false);
  useEffect(() => {
    const stop = startVersionWatch((build) => {
      if (document.visibilityState === "hidden" || viewModeRef.current !== "member") { reloadForBuild(build); return; }
      pendingBuildRef.current = build;
      setNewBuildReady(true);
    });
    const onVisible = () => { if (document.visibilityState === "visible" && pendingBuildRef.current) reloadForBuild(pendingBuildRef.current); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { stop(); document.removeEventListener("visibilitychange", onVisible); };
  }, []);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (loginBusy) return;
    setLoginBusy(true);
    setLoginError("");
    try { await handleLoginSubmitInner(); } finally { setLoginBusy(false); }
  };
  const handleLoginSubmitInner = async () => {
    const u = loginUser.trim();
    const p = loginPass.trim();
    if (u === "marhlab-admin") {
      const adminSession = await createAdminAuditSession(u, p, loginOtp);
      setLoginOtp("");
      if (adminSession.token) {
        if ("mfaVerified" in adminSession && adminSession.mfaVerified) showToast("İki aşamalı doğrulama başarılı.", "success");
        startIdleActivity("admin", "admin");
        writeRememberedUsername(u, rememberLogin);
        setLoginError("");
        setAdminCloudReady(false);
        void recordAdminAudit({ actor: u, action: "login", module: "authentication", details: "Yönetici oturumu açıldı." });
        setAdminSupportFirm(null);
        navigateRoute({ viewMode: "admin", adminSection: "overview", adminDrawer: false, overlay: null });
        return;
      }
      if ("reason" in adminSession) {
        if (adminSession.reason === "mfa_required" || adminSession.reason === "mfa_invalid") {
          setLoginOtpRequired(true);
          setLoginError(adminSession.reason === "mfa_required" ? "Doğrulama uygulamanızdaki 6 haneli kodu girin." : "Kod geçersiz, kullanılmış veya süresi dolmuş; yeni kodla tekrar deneyin.");
        } else if (adminSession.reason === "rate_limited") setLoginError("Çok fazla deneme yapıldı; 15 dakika sonra tekrar deneyin.");
        else if (adminSession.reason === "invalid_credentials") setLoginError("Kullanıcı adı veya şifre hatalı.");
        else setLoginError("Admin doğrulaması yapılamadı; bulut güvenlik bağlantısını kontrol edin.");
      }
      return;
    }
    let firm: any = null;
    let via: "auth" | "legacy" = "legacy";
    if (supabase && u && p) {
      const auth = await signInTenant(u, p);
      if (auth.ok) {
        firm = normalizeAdminFirm(tenantFromCloud(auth.tenant));
        via = "auth";
        // The Supabase Auth session replaces any plaintext password cached on this device.
        setAdminFirms((prev) => [...prev.filter((item) => String(item.username || "").toLowerCase() !== u.toLowerCase()), { ...firm, password: "" }]);
      } else if ((auth as { reason?: string }).reason === "inactive") {
        setLoginError("Bu firma hesabı pasif durumda; yöneticinizle görüşün.");
        return;
      } else if ((auth as { reason?: string }).reason === "network" && AUTH_MODE === "strict" && (await currentAuthUsername()) === u.toLowerCase()) {
        // Offline: this device still holds the firm's Supabase session.
        firm = adminFirms.find((f) => typeof f.username === "string" && f.username.toLowerCase() === u.toLowerCase()) || normalizeAdminFirm({ id: u.toLowerCase(), username: u.toLowerCase(), companyName: u });
        via = "auth";
      }
    }
    // Transition (hybrid mode): the old username/password check keeps working until the lockdown.
    if (!firm && AUTH_MODE !== "strict") {
      firm = adminFirms.find((f) => typeof f.username === "string" && f.isActive !== false && f.username.toLowerCase() === u.toLowerCase() && Boolean(f.password) && f.password === p);
      if (!firm && supabase && u && p) {
        try {
          const cloudFirm = await fetchTenantForLegacyLogin(u.toLowerCase());
          if (cloudFirm?.password === p && cloudFirm.is_active !== false) {
            firm = normalizeAdminFirm(tenantFromCloud(cloudFirm));
            setAdminFirms((prev) => [...prev.filter((item) => item.username.toLowerCase() !== u.toLowerCase()), firm]);
          }
        } catch (error) {
          // After the lockdown the old check is not permitted (42501); that is expected, not a network problem.
          if ((error as { code?: string })?.code !== "42501") {
            reportAppDataIssue("Bulut giriş kontrolü", new Error("Bulut giriş kontrolü başarısız; internet bağlantınızı kontrol edin."));
            publishSyncStatus("error", "Bulut giriş kontrolü başarısız; internet bağlantınızı kontrol edin.");
          }
        }
      }
    }
    if (firm) {
      const normalized = u.toLowerCase();
      writeRememberedUsername(normalized, rememberLogin);
      const session = writeAppSession(normalized, via);
      memberIdleIdentityRef.current = memberIdleIdentity(session);
      startIdleActivity("member", memberIdleIdentityRef.current);
      setAdminSupportFirm(null);
      setActiveTenantUsername(normalized);
      setCloudTenantId("");
      setTenantCloudReady(false);
      const prefix = `marhlab.tenant.${normalized}.`;
      const storedSettings = mergeStoredSettings({}, readStoredObject(prefix + "settings"));
      setFirmSettings(normalizeSettings({ ...DEFAULT_FIRM_SETTINGS, username: normalized, companyName: firm.companyName, ownerName: firm.ownerName || "", phone: firm.phone || "", address: firm.address || "", ...storedSettings }));
      setCustomers(readStoredArray(prefix + "customers", [], normalizeCustomer));
      setQuotes(readStoredArray(prefix + "quotes", [], normalizeQuote));
      setTrash(readStoredArray(prefix + "trash", [], normalizeTrashEntry));
      setFinanceEntries(readStoredArray(prefix + "finance", [], normalizeFinanceEntry));
      setDeletedFinanceIds(readStoredArray(prefix + "deleted-finance", [], (value) => String(value)));
      setFinanceExtras(readFinanceExtras(prefix)); setFinanceEnabled(readFinanceEnabled(prefix)); setPlanFeatures(readPlanFeatures(prefix));
      setFinanceCloudEnabled(false);
      const glassBundle = readLocalGlassBundle(normalized);
      setGlassPrices(glassBundle.prices); setGlassOrders(glassBundle.orders); setGlassPayments(glassBundle.payments);
      setWorkshopSettings(readWorkshopSettings(normalized, storedSettings));
      setLoginError("");
      if (supabase && via === "auth") setBootLoading(true);
      navigateRoute({ viewMode: "member", memberTab: "home", adminDrawer: false, overlay: null });
      // Changes that were refused while this device had no Supabase session: send them now.
      if (via === "auth") void retryFailedCloudJobs().catch(() => undefined);
      if (via === "auth") { loginEventSentRef.current = true; void Promise.resolve(recordMemberEvent("login_success")).catch(() => undefined); }
      void recordAdminAudit({ actor: normalized, action: "login", module: "authentication", tenant_id: firm.id || null, record_id: firm.id, details: `${firm.companyName} firma oturumu açıldı.` });
      const onboarding = normalizeSettings({ ...DEFAULT_FIRM_SETTINGS, username: normalized, companyName: firm.companyName, ownerName: firm.ownerName || "", phone: firm.phone || "", address: firm.address || "", ...storedSettings });
      setOnboardingForm({ companyName: onboarding.companyName || "", logoUrl: onboarding.logoUrl || "", ownerName: onboarding.ownerName || "", phone: onboarding.phone || "", email: onboarding.email || "", cityDistrict: onboarding.cityDistrict || firm.city || "", address: onboarding.address || "" });
      if (!isOnboardingDone(onboarding, firm)) navigateRoute({ viewMode: "member", memberTab: "home", overlay: "onboarding" });
      return;
    }
    setLoginError("Kullanıcı adı veya şifre hatalı.");
    if (supabase && u) void Promise.resolve(reportLoginFailed(u)).catch(() => undefined);
  };

  // Close the same session on manual or inactivity logout. Do not auto-submit
  // financial or other partially completed forms. The quote draft is separate
  // from saved records and must be preserved before clearing a member marker.
  const idleRole: IdleRole | null = viewMode === "admin" || (viewMode === "member" && adminSupportFirm) ? "admin" : viewMode === "member" ? "member" : null;
  const idleIdentity = idleRole === "admin" ? "admin" : idleRole === "member" ? memberIdleIdentityRef.current : "";
  const idleSessionCurrent = () => idleRole === "admin" ? hasAdminAuditSession()
    : idleRole === "member" && Boolean(idleIdentity) && memberIdleIdentity(readAppSession()) === idleIdentity;

  const finishWorkspaceSession = (reason: IdleEndReason | "manual") => {
    if (!idleRole) return;
    const current = idleSessionCurrent();
    const automatic = reason !== "manual";
    const member = idleRole === "member";
    let draftSaveFailed = false;
    if (member) {
      if (current && (memberTab === "studio" || draftStatus === "saved" || draftStatus === "failed")) draftSaveFailed = !persistDraft();
      else if (draftStatus === "failed") draftSaveFailed = true;
      if (current) {
        // Start audit recording while credentials still exist, but never wait
        // indefinitely for audit delivery to end the local Auth session.
        void Promise.resolve(recordMemberEvent("logout")).catch(() => undefined);
        clearAppSession();
        clearIdleActivity(idleStorage("member"), "member", idleIdentity);
        setLoginBusy(true);
        void signOutTenant().finally(() => setLoginBusy(false));
      }
      memberIdleIdentityRef.current = "";
      loginEventSentRef.current = false; setMemberGate({ status: "idle" });
      setMemberNotices([]);
      clearDraftFields();
    } else if (current) {
      void recordAdminAudit({ actor: "marhlab-admin", action: "logout", module: "authentication", details: automatic ? "Yönetici oturumu hareketsizlik nedeniyle kapatıldı." : "Yönetici oturumu kapatıldı." });
      clearAdminAuditSession();
      clearIdleActivity(idleStorage("admin"), "admin", idleIdentity);
      setAdminAuditConfigured(false); setAdminCloudReady(false);
    }
    if (!member && viewMode === "member") clearDraftFields();
    setAdminSupportFirm(null); setTenantCloudReady(false); setBootLoading(false);
    setConfirmDialog(null); setRevisionDialog(null); setMoneyIntent(null);
    setEditingCustomerId(""); setCustomerEditForm({ name: "", phone: "", address: "" });
    setNewCustomerOpen(false); setNewCustomerForm({ name: "", phone: "", address: "" }); setNewCustomerError(""); setStudioCustomerMode("select");setStudioCustomerQuery("");setStudioCustomerError("");
    setStatementKey(""); setGlassFocusOrderId(null); setCustomerSearch(""); setQuoteSearch("");
    setFinanceAmount(""); setFinanceKind("income"); setFinanceDescription(""); setFinanceQuoteCode("");
    setLedgerAmount(""); setLedgerKind("expense"); setLedgerDescription(""); setLedgerCustomerName(""); setLedgerDueDate("");
    closeToast();
    setPreparedPdf(null); setLoginPasswordVisible(false); setLoginHelp(false);
    const remembered = readRememberedUsername();
    setLoginUser(remembered); setRememberLogin(Boolean(remembered)); setLoginPass("");
    const message = reason === "session-changed" ? "Oturum başka bir sekmede kapatıldı veya süresi doldu. Lütfen tekrar giriş yapın."
      : automatic ? "Güvenliğiniz için hareketsiz oturum kapatıldı. Lütfen tekrar giriş yapın." : "";
    const failure = draftSaveFailed ? " Taslak cihaz depolamasına yazılamadı; bu sekmeyi kapatmadan aynı hesapla tekrar giriş yapın." : "";
    setLoginError(message + failure);
    navigateRoute({ viewMode: "landing", memberTab: "home", adminSection: "overview", adminDrawer: false, overlay: automatic || draftSaveFailed ? "login" : null });
  };
  const idleSession = useIdleSession(idleRole, idleIdentity, idleSessionCurrent, finishWorkspaceSession);

  const resetForNewQuote = (prefillCustomer = null) => {
    const start = () => {
      discardStoredDraft();
      clearDraftFields(prefillCustomer);
      navigateRoute({ viewMode: "member", memberTab: "studio", overlay: null });
      showToast(prefillCustomer ? `${prefillCustomer.name} için yeni teklif başlatıldı.` : "Yeni teklif formu hazırlandı.");
    };
    if ((draftIsDirty && memberTab === "studio") || (draftIsDirty && draftStatus === "saved") || (draftAvailable && !draftResumeRef.current)) {
      setConfirmDialog({ title: "Yeni teklif oluşturulsun mu?", message: "Mevcut kaydedilmemiş taslağın yerine yeni teklif başlayacak. Taslağı saklamak için önce teklif olarak kaydedin.", confirmLabel: "Taslağı bırak, yeni teklif aç", onConfirm: start });
      return;
    }
    start();
  };

  const addCurrentFacadeToBasket = () => {
    if (!checkQuoteForm("current")) return;
    setQuoteValidationMode(null);
    const nextIndex = basketItems.length + 1;
    const item = { ...currentDraftItem, id: editingItemId || (crypto.randomUUID?.() || `item-${Date.now()}-${Math.random()}`),
      facadeName: facadeName.trim() || `${nextIndex}. Cephe / Balkon` };
    setBasketItems(prev => editingItemId ? prev.map(it => it.id === editingItemId ? item : it) : [...prev, item]);
    setEditingItemId(null);
    setGlassReferenceId("");
    setFacadeName(`${editingItemId ? basketItems.length + 1 : nextIndex + 1}. Cephe / Balkon`);
    setWidthCm(0);setHeightCm(0);
    showToast(editingItemId ? "Teklif kalemi güncellendi." : `"${item.facadeName}" teklif sepetine eklendi.`);
  };

  const upsertCustomerInArchive = (name, phone, address) => {
    const cleanName = cleanCustomerName(name);
    setCustomers(prev => {
      const existing = prev.find(c => customerNameKey(c.name) === customerNameKey(cleanName));
      if (existing) return prev.map(c => c.id === existing.id ? mergeContactAddress(c, phone, address) : c);
      return [{ id: crypto.randomUUID?.() || `c-${Date.now()}-${Math.random()}`, name: cleanName, phone: persistPhone(phone), addresses: address ? [address] : [], address: address || "" }, ...prev];
    });
  };
  const createStandaloneCustomer = () => {
    const name = cleanCustomerName(newCustomerForm.name);
    if (customerNameCollision(customers, name)) { setNewCustomerError("Bu isim kullanılıyor. Müşteriyi ayırt etmek için firma veya ilçe ekleyin."); return; }
    const checked = resolveQuoteCustomer(customers, { name, phone: newCustomerForm.phone });
    if (checked.error) { setNewCustomerError(checked.error); return; }
    upsertCustomerInArchive(name, checked.phone, newCustomerForm.address.trim());
    setNewCustomerForm({ name: "", phone: "", address: "" }); setNewCustomerOpen(false); setNewCustomerError("");
    showToast("Yeni müşteri kartı oluşturuldu.");
  };

  const buildQuoteObject = (targetStatus) => {
    const existing = quotes.find(q => q.id === editingQuoteId || (editingQuoteId && String(q.orderCode) === String(orderCode)));
    const itemsToSave = effectiveItems.map((item, idx) => {
      const next={...item,id:item.id==="draft-current"?existing?.items?.[idx]?.id || `item-${Date.now()}-${idx}`:item.id};
      // Prefer the latest persisted manufacturing review over older local Studio drafts.
      return carryManualCutList(existing?.items?.find(row=>row.id===next.id),next);
    });
    return preserveQuoteState(existing, {
      id: existing?.id || editingQuoteId || (crypto.randomUUID?.() || `q-${Date.now()}`),
      orderCode: orderCode.trim(),
      date: new Date().toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" }),
      projectTitle: String(projectTitle||"").trim(),
      customerName: cleanCustomerName(customerName) || "Sayın Müşteri",
      customerPhone: persistPhone(customerPhone),
      customerAddress: customerAddress.trim(), vatIncluded, vatRate: studioVatRate, pricingPolicy:studioPricingPolicy==="decimal-v1"?"decimal-v1":undefined,
      showValidity, validityDays, discountPercent: clampQuoteDiscount(discountPercent), terms: quoteTerms, items: itemsToSave,
      siteCity, travelCost, teamSize, workDays, laborKind, procurement:activeProcurement, costEstimate: studioCostSummary.costValid ? studioCostSummary.estimate : null,
    }, targetStatus);
  };

  type QuoteValidationIssue = { target: string; message: string; rowId?: string };
  const currentQuoteContact = () => {
    const existing = quotes.find(q => q.id === editingQuoteId || (editingQuoteId && String(q.orderCode) === String(orderCode)));
    const contact = resolveQuoteCustomer(customers, { name: customerName, phone: customerPhone, selectedId: selectedArchiveCustomer?.id, previousName: existing?.customerName, previousPhone: existing?.customerPhone });
    return { existing, contact };
  };
  const quoteIssuesFor = (mode: "save" | "items" | "current" | "customer" | "project" | null): QuoteValidationIssue[] => {
    if (!mode) return [];
    const issues: QuoteValidationIssue[] = [];
    const add = (field: string, message: string) => issues.push({ target: `quote-field-${field}`, message });
    if (mode === "save" || mode === "customer" || mode === "project") {
      const { existing, contact } = currentQuoteContact();
      if (editingQuoteId && !existing) add("form", "Düzenlenen teklif bulunamadı. Yeni teklif oluşturun.");
      if (!existing && !studioSelectedCustomer) add("customerName", "Önce kayıtlı bir müşteri seçin veya yeni müşteriyi kaydedin.");
      else if (contact.error) add(contact.field || "customerName", contact.error);
      else if (existing && customerNameKey(existing.customerName) !== customerNameKey(contact.name)) add("customerName", "Kayıtlı teklifin müşterisi değiştirilemez. Yeni müşteriye yeni teklif oluşturun.");
      if (mode==="customer") return issues;
      const code = String(orderCode ?? "").trim();
      if (!code) add("orderCode", "Sipariş kodu boş bırakılamaz.");
      else if ([...quotes, ...trash.map(entry => entry.data).filter(Boolean)].some(q => q.id !== existing?.id && String(q.orderCode || "").trim().toLocaleLowerCase("tr") === code.toLocaleLowerCase("tr"))) add("orderCode", "Bu sipariş kodu kullanılmış. Benzersiz bir kod girin.");
      else if (existing && existing.orderCode !== code) add("orderCode", "Kayıtlı teklifin sipariş kodu değiştirilemez.");
      if(!String(projectTitle||"").trim() && (!existing || String(existing.projectTitle||"").trim())) add("projectTitle","Proje adını girin.");
      if (mode==="project") return issues;
      if (!Number.isFinite(Number(discountPercent)) || Number(discountPercent) < 0 || Number(discountPercent) > 60) add("discountPercent", "İskonto %0 ile %60 arasında olmalıdır.");
    }
    const items = mode === "current" ? [currentDraftItem] : effectiveItems;
    if (!items.length) add("form", "En az bir cephe ekleyin.");
    items.forEach((item, index) => {
      const isCurrent = mode === "current" || !basketItems.length || item.id === editingItemId;
      quoteItemFieldErrors(item).forEach(error => {
        if (isCurrent) add(error.field, error.message);
        else issues.push({ target: error.field==="unitPrice"?`quote-price-${item.id}`:`quote-row-${item.id}`, rowId: item.id, message: `${index + 1}. cephe (${item.facadeName || "Adsız"}): ${error.message}` });
      });
    });
    return issues;
  };
  const quoteIssues = quoteIssuesFor(quoteValidationMode);
  const focusQuoteIssue = (target: string) => {
    const step = (["quote-field-discountPercent","quote-field-unitPrice"].includes(target)||target.startsWith("quote-price-")) ? 5 : ["quote-field-orderCode","quote-field-projectTitle"].includes(target) ? 1 : ["quote-field-customerName","quote-field-customerPhone","quote-field-form"].includes(target) ? 0 : 3;
    setStudioStep(step);
    requestAnimationFrame(() => {
      const original=document.getElementById(target);
      const element=original&&original.getClientRects().length?original:target==="quote-field-customerName"?document.getElementById("studio-customer-search")||document.getElementById("studio-customer-new"):original;
      if (!element) return;
      element.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      const field = element.querySelector<HTMLElement>("[data-quote-row-edit]") || element;
      field.focus({ preventScroll: true });
    });
  };
  const checkQuoteForm = (mode: "save" | "items" | "current" | "customer" | "project") => {
    const issues = quoteIssuesFor(mode);
    setQuoteValidationMode(issues.length ? mode : null);
    if (!issues.length) return true;
    showToast(issues.length === 1 ? issues[0].message : `${issues.length} alanı kontrol edin. İlk eksik alan işaretlendi.`, "warning");
    focusQuoteIssue(issues[0].target);
    return false;
  };
  const goToStudioStep=(step:number)=>{
    if(step>studioStep&&step>0&&!checkQuoteForm(step>1?"project":"customer"))return;
    if(step>=4 && step>studioStep){
      if(studioStep===3 && basketItems.length>0 && !editingItemId && (Number(widthCm)>0 || Number(heightCm)>0)){
        if(!checkQuoteForm("current"))return;
        addCurrentFacadeToBasket();
      }
      if(!checkQuoteForm("items"))return;
    }
    setQuoteValidationMode(null);setStudioStep(step);setStudioPreview(false);
    requestAnimationFrame(()=>{
      const panel=document.getElementById("studio-step-"+step);
      if(!panel)return;
      panel.scrollIntoView({block:"start",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
      panel.focus({preventScroll:true});
    });
  };
  const quoteError = (field: string) => quoteIssues.find(issue => issue.target === `quote-field-${field}`)?.message;
  const quoteFieldProps = (field: string, required = false) => ({
    id: `quote-field-${field}`, "aria-required": required || undefined, "aria-invalid": Boolean(quoteError(field)),
    "aria-describedby": quoteError(field) ? `quote-error-${field}` : undefined,
  });
  const quoteFieldError = (field: string) => quoteError(field) ? <p className="ml-field-error" id={`quote-error-${field}`}>{quoteError(field)}</p> : null;

  const validateQuotePricing = () => {
    let problem = "";
    if (activeProcurement!==undefined&&!normalizeGioSafeProcurement(activeProcurement)) problem="Motor, kumanda adedi ve alış vadesini kontrol edin.";
    else if (invalidMaterialOverride) problem = "Malzeme toplamını yeni ölçülere göre tekrar girin veya alanı temizleyin.";
    else if (studioCostSummary.materialMissing&&!saleOnlyCostAllowed) problem = "Malzeme maliyetini girin veya yalnız satış fiyatıyla ilerlemeyi seçin.";
    else if ((!studioCostSummary.costValid&&!saleOnlyCostAllowed) || (laborKind === "install" && (teamSize < 1 || workDays < 1))) problem = "Geçerli malzeme tarifeleri, ölçüler ve işçilik gerekli.";
    else if (!Number.isFinite(Number(discountPercent)) || Number(discountPercent)<0 || Number(discountPercent)>60) problem = "İskonto %0–60 aralığında olmalıdır.";
    else if (targetShortfall) problem = "Hedef kâr değişti. Yeniden uygulayın veya birim fiyat moduna geçin.";
    else if (vatIncluded && !isValidQuoteVatRate(firmSettings.vatRate) && !isValidQuoteVatRate(quotes.find(q => q.id === editingQuoteId)?.vatRate)) problem = "KDV oranını fiyatlandırma ayarlarında doğrulayın.";
    if (problem) { setStudioStep(5); if(invalidMaterialOverride)requestAnimationFrame(()=>{document.getElementById("studio-material-total")?.focus();});else if(!studioCostSummary.costValid)requestAnimationFrame(()=>{const details=document.getElementById("studio-cost-details") as HTMLDetailsElement|null;if(details){details.open=true;details.scrollIntoView({block:"center"});}}); showToast(problem, "warning"); return false; }
    return true;
  };
  const saveQuote = () => {
    if (!checkQuoteForm("save") || !validateQuotePricing()) return;
    const { existing, contact } = currentQuoteContact();
    if (contact.error) return;
    const targetStatus = quoteStatusOnSave(existing);
    const qObj = withQuoteRevision(existing, { ...buildQuoteObject(targetStatus), customerName: contact.name, customerPhone: contact.phone });
    upsertCustomerInArchive(qObj.customerName, qObj.customerPhone, qObj.customerAddress);
    setQuotes(prev => prev.some(q => q.id === qObj.id) ? prev.map(q => q.id === qObj.id ? qObj : q) : [qObj, ...prev]);
    if (!editingQuoteId) {
      const savedNumber = Number(String(qObj.orderCode).match(/(\d+)\s*$/)?.[1] || 0);
      setFirmSettings(prev => ({ ...prev, nextOrderNumber: Math.max(Number(prev.nextOrderNumber || 1), savedNumber + 1) }));
      setWorkshopSettings(prev => ({ ...prev, projectCodeNext: Math.max(Number(prev.projectCodeNext || 1), savedNumber + 1) }));
    }
    discardStoredDraft();
    setEditingQuoteId(qObj.id); setRefreshCostEstimate(false); setEditingItemId(null); setBasketItems(qObj.items); setCustomerName(qObj.customerName); setCustomerPhone(qObj.customerPhone);
    draftBaselineRef.current = null;
    setQuoteSearch(""); setQuoteSystemFilter("Tümü"); setApprovedStage("Tümü");
    setQuoteStatusFilter(targetStatus);
    navigateRoute({ viewMode: "member", memberTab: targetStatus === "approved" ? "approved" : "pending", overlay: null });
    showToast(`${qObj.orderCode} Formlar'a kaydedildi.`);
    setConfirmDialog({
      title: "Teklif kaydedildi. Müşteriye gönderelim mi?",
      message: `${qObj.orderCode} · ${qObj.customerName}. Müşteriye yalnızca teklif PDF'i hazırlanır. Cam ve imalat belgeleri gönderilmez. Onay durumu değişmez.`,
      confirmLabel: "Evet, müşteri formunu aç", cancelLabel: "Şimdi değil", positive: true,
      onConfirm: () => openCustomerQuotePdf(qObj),
    });
  };

  const openPdfPreview = (quote, mode: OutputMode = "customer") => {
    navigateRoute({ viewMode: "member", overlay: "pdf" }, { pdfQuote: quote, pdfOutputMode: mode });
  };
  const openCustomerQuotePdf = (quote) => openPdfPreview(quote, "customer");
  const openTechnicalQuotePdf = (quote) => openPdfPreview(quote, "site");
  const openCurrentInPdf = () => {
    if (!checkQuoteForm("customer") || !checkQuoteForm("items") || !validateQuotePricing()) return;
    const previewObj = buildQuoteObject("preview");
    // A previous technical/fiyat-free preview must not determine a new
    // customer's quote mode or hide their unit prices.
    openCustomerQuotePdf(previewObj);
  };

  const exportQuotePdfNow = async () => {
    if (pdfBusy) return;
    const generation = pdfGenerationRef.current;
    setPdfBusy(true);
    try {
      assertQuoteDocumentFits(document);
      if (!preparedPdf) {
        setPdfStatus("PDF hazırlanıyor…");
        const result = await generateQuotePdf(pdfDisplayQuote?.orderCode, document, pdfOutputMode);
        if (generation !== pdfGenerationRef.current) return;
        setPreparedPdf(result.file);
        setPdfStatus("PDF hazır. WhatsApp paylaşımını veya ayrı indirme seçeneğini kullanın.");
        return;
      }

    } catch (error) {
      if (generation !== pdfGenerationRef.current) return;
      setPdfStatus(quoteFlowOverflow(document).length
        ? "A4 içeriği sığmıyor; PDF hazırlanmadı. Uzun alanları kısaltın veya ayrı teklif hazırlayın."
        : "PDF oluşturulamadı. Yazdır seçeneğini kullanın.");
      reportAppDataIssue("Teklif PDF", error);
    } finally { setPdfBusy(false); }
  };
  const exportBackup = () => {
    const backup = buildBackup({ firmSettings, customers, quotes, trash, financeEntries, deletedFinanceIds, deletedFinanceAt: readFinanceDeletionTimes(firmSettings.username), financeExtras, glassOrders, glassPrices, glassPayments, workshopSettings });
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const stamp = new Date().toISOString().slice(0, 10);
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${firmSettings.username}-marhlab-yedek-${stamp}.json`; a.click(); URL.revokeObjectURL(a.href);
  };
  const importBackup = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = parseBackup(JSON.parse(String(reader.result)));
        data.warnings.forEach((warning) => reportAppDataIssue("Yedek içe aktarma", new Error(warning)));
        if (data.firmSettings) setFirmSettings((prev) => normalizeSettings({ ...data.firmSettings, username: prev.username }));
        if (data.customers) setCustomers(data.customers.map(normalizeCustomer));
        if (data.quotes) setQuotes(data.quotes.map(normalizeQuote));
        if (data.trash) setTrash(data.trash.map(normalizeTrashEntry));
        let skipped = 0;
        if (data.financeEntries || data.deletedFinanceIds) {
          const merged = mergeFinanceRestore(deletedFinanceIds, data);
          skipped = merged.skipped;
          if (data.deletedFinanceAt) Object.entries(data.deletedFinanceAt).forEach(([id, at]) => recordFinanceDeletion(firmSettings.username, id, at));
          setDeletedFinanceIds(merged.deletedFinanceIds);
          if (merged.financeEntries) setFinanceEntries(merged.financeEntries.map(normalizeFinanceEntry));
        }
        if (data.financeExtras) setFinanceExtras((prev) => mergeExtrasRestore(prev, data.financeExtras) as FinanceExtras);
        if (data.glassPrices) setGlassPrices(data.glassPrices.map(normalizeSupplierPrice));
        if (data.glassOrders) setGlassOrders(data.glassOrders.map(normalizeGlassOrder));
        if (data.glassPayments) setGlassPayments(data.glassPayments.map(normalizeGlassPayment));
        if (data.workshopSettings) setWorkshopSettings(normalizeWorkshopSettings(data.workshopSettings));
        showToast(data.version >= 2
          ? `Yedek içe aktarıldı (muhasebe dahil${skipped ? `; silinmiş ${skipped} hareket atlandı` : ""}).`
          : "Eski biçimli yedek içe aktarıldı; muhasebe kayıtları değiştirilmedi.");
      } catch (error) {
        reportAppDataIssue("Yedek içe aktarma", error);
        showToast("Geçersiz yedek dosyası; ayrıntı ekranda gösterildi.");
      }
    };
    reader.onerror = () => reportAppDataIssue("Yedek dosyası", reader.error || new Error("Dosya okunamadı."));
    reader.readAsText(file);
  };

  const loadQuoteIntoStudio = (q, confirmed = false, startStep = 0) => {
    if (!confirmed && (draftIsDirty || (draftAvailable && !draftResumeRef.current))) {
      setConfirmDialog({ title: "Başka teklif düzenlensin mi?", message: "Mevcut kaydedilmemiş taslağın yerine seçili teklif açılacak.", confirmLabel: "Seçili teklifi aç", onConfirm: () => loadQuoteIntoStudio(q, true, startStep) });
      return;
    }
    discardStoredDraft();
    setStudioStep(startStep); setStudioPreview(false);
    setQuoteValidationMode(null);
    setEditingQuoteId(q.id);
    setSelectedArchiveCustomer(customers.find(c => customerNameKey(c.name) === customerNameKey(q.customerName)) || null);
    setStudioCustomerMode("select");setStudioCustomerQuery("");setStudioCustomerError("");
    setSiteMode(false); setPriceMode("unit"); setProfitTier("retail"); setTargetProfit(0); setTargetProfitPct(30);
    setSiteCity(q.siteCity || firmSettings.cityTariffs?.[0]?.city || "Merkez");
    setTravelCost(Number(q.travelCost) || 0); setTeamSize(Number(q.teamSize ?? 2)); setWorkDays(Number(q.workDays ?? 1));
    setRefreshCostEstimate(false); setSaleOnlyCostGeometry(""); setLaborKind(q.laborKind === "knockdown" || savedQuoteCost(q)?.laborKind === "knockdown" ? "knockdown" : "install"); setMaterialCostOverride(savedQuoteCost(q)?.materialOverride ?? null); setProcurement(normalizeGioSafeProcurement(q.procurement)); setMaterialOverrideGeometry(materialGeometry(q.items || [],normalizeGioSafeProcurement(q.procurement)));
    setOrderCode(q.orderCode); setOrderCodeAutomatic(false);
    setProjectTitle(q.projectTitle || "");
    setCustomerName(q.customerName);
    setCustomerPhone(persistPhone(q.customerPhone) || q.customerPhone || "");
    setCustomerAddress(q.customerAddress || "");
    setVatIncluded(Boolean(q.vatIncluded));
    setShowValidity(q.showValidity !== false);
    setValidityDays(q.validityDays || 7);
    setDiscountPercent(clampQuoteDiscount(q.discountPercent));
    setQuoteTerms(q.terms || firmSettings.termsTemplate);
    setBasketItems(q.items || []);
    setEditingItemId(q.items?.[0]?.id || null);
    setGlassReferenceId(q.items?.[0]?.glassReferenceId || "");
    if (q.items?.[0]) {
      const first = q.items[0];
      setFacadeName(first.facadeName);
      setSelectedCategory(SYSTEM_SERIES.find(series => series.id === first.seriesId)?.category || "Giyotin");
      setSelectedSeriesId(first.seriesId || "alya-katlanir");
      setWidthCm(first.widthCm);
      setHeightCm(first.heightCm);
      setPanels(first.panels);
      setAngleDeg(first.angleDeg || 0);
      setQuantity(first.quantity);
      setGlassType(first.glassType);
      setGlassColor(first.glassColor);
      setAluminumColor(first.aluminumColor);
      setMotorized(Boolean(first.motorized));
      setCustomUnitPrice(first.unitPrice);
      setOpeningDirection(normalizeOpeningDirection(first.mechType, first.openingDirection));
    }
    draftBaselineRef.current = null;
    navigateRoute({ viewMode: "member", memberTab: "studio", overlay: null });
    showToast(`${q.orderCode} düzenleme için stüdyoya yüklendi.`);
  };

  const approvePendingQuote = (quoteId) => {
    setQuotes((prev) =>
      prev.map((q) => (q.id === quoteId ? { ...q, status: "approved", productionStage: q.productionStage || "Üretimde" } : q))
    );
    showToast("Teklif onaylandı. Formlar → Onaylananlar bölümünde.");
  };

  const updateProductionStage = (quoteId, stage) => {
    setQuotes((prev) =>
      prev.map((q) => (q.id === quoteId ? { ...q, productionStage: stage } : q))
    );
    showToast(`İş durumu "${stage}" olarak güncellendi.`);
  };

  const cancelQuotePlan = (quote) => {
    if (!quote) return;
    setFinanceExtras(prev=>({...prev,installments:cancelJobInstallments(prev.installments, {id:String(quote.id),orderCode:String(quote.orderCode || "")},new Date().toISOString())}));
  };
  const unapproveQuote = (quoteId) => {
    cancelQuotePlan(quotes.find(q=>q.id===quoteId));
    setQuotes((prev) => prev.map((quote) => quote.id === quoteId ? { ...quote, status: "pending" } : quote));
    showToast("Teklif bekleyenlere alındı; müşteri alacağı güncellendi.");
  };

  const moveQuoteToTrash = (quote) => {
    setConfirmDialog({
      title: "Teklifi Çöp Kutusuna Taşı",
      message: `${quote.orderCode} (${quote.customerName}) silinsin mi?${quote.status === "approved" ? " İş tutarı ve alacak bakiyeden düşecektir. Açık tahsilat taksitleri iptal edilir, önceki mali hareketler korunur." : ""}`,
      onConfirm: () => {
        cancelQuotePlan(quote);
        setQuotes((prev) => prev.filter((item) => item.id !== quote.id));
        setTrash((prev) => [...prev, { type: "quote", deletedAt: new Date().toISOString(), data: quote }]);
        showToast(`${quote.orderCode} çöp kutusuna taşındı; bakiye yenilendi.`);
      },
    });
  };

  const deleteCustomer = (customer) => {
    setConfirmDialog({
      title: "Müşteriyi Sil",
      message: `${customer.name} rehberden silinsin mi? Teklifler ve mali hareketler korunur.`,
      onConfirm: () => {
        setCustomers((prev) => prev.filter((item) => item.id !== customer.id));
        setTrash((prev) => [...prev, { type: "customer", deletedAt: new Date().toISOString(), data: customer }]);
        closeOverlay();
        showToast(`${customer.name} müşteri rehberinden silindi.`);
      },
    });
  };

  const addFinanceEntry = (entry) => {
    if (isLocked(entry.date || todayDate, financeLockedUntil)) { showToast("Bu tarih kapanmış döneme ait; kayıt kaydedilmedi."); return false; }
    const amount = Number(entry.amount);
    if (!Number.isFinite(amount) || amount <= 0) { showToast("Tutar sıfırdan büyük olmalıdır."); return false; }
    setFinanceEntries((prev) => [{
      id: crypto.randomUUID(), customerId: entry.customer?.id || "", customerName: entry.customer?.name || entry.customerName || "",
      quoteCode: entry.quoteCode || "", kind: entry.kind, amount, date: entry.date || new Date().toISOString().slice(0, 10),
      description: entry.description?.trim() || "Açıklama eklenmedi", paymentMethod: entry.paymentMethod || "Nakit", dueDate: entry.dueDate || "", isClosed: false, updatedAt: new Date().toISOString(),
    }, ...prev]);
    return true;
  };

  const saveCustomerFinance = () => {
    if (!financeCustomer || !addFinanceEntry({
      customer: financeCustomer, kind: financeKind, amount: financeAmount, date: financeDate,
      description: financeDescription, quoteCode: financeQuoteCode,
    })) return;
    showToast(financeKind === "income" ? "Tahsilat müşteri bakiyesine ve muhasebeye işlendi." : "İade / düzeltme mali hareketlere işlendi.");
    setFinanceAmount(""); setFinanceDescription(""); setFinanceQuoteCode("");
  };

  const saveGeneralLedgerEntry = () => {
    const selectedCustomer = customers.find((customer) => customer.name === ledgerCustomerName) || null;
    if (!addFinanceEntry({ kind: ledgerKind, amount: ledgerAmount, date: ledgerDate, dueDate: ledgerDueDate, paymentMethod: ledgerPaymentMethod, description: ledgerDescription, customer: selectedCustomer })) return;
    showToast("Muhasebe hareketi kaydedildi; kasa ve müşteri bakiyesi güncellendi.");
    setLedgerAmount(""); setLedgerDescription(""); setLedgerDueDate(""); setLedgerPaymentMethod("Nakit");
  };
  const closeFinanceEntry = (entry) => {
    if (isLocked(entry.date, financeLockedUntil)) { showToast("Bu kayıt kapanmış döneme ait; dönem kilidini açın."); return; }
    setFinanceEntries((prev) => prev.map((item) => item.id === entry.id ? { ...item, isClosed: true, updatedAt: new Date().toISOString() } : item));
    showToast("Vadeli hareket tahsil edildi / kapatıldı olarak işaretlendi.");
  };

  const deleteFinanceEntry = (entry) => {
    if (isLinkedGlassEntry(entry.id)) { showToast("Bu ödeme Cam Siparişi → Camcı Borç bölümünden yönetilir.", "warning"); return; }
    if (isLocked(entry.date, financeLockedUntil)) { showToast("Bu kayıt kapanmış döneme ait; silmek için Ön Muhasebe › Ayarlar'dan dönem kilidini açın."); return; }
    if (entry.chequeId && financeExtras.cheques.some(c=>c.id===entry.chequeId&&!c.isDeleted&&c.status!=="portfolio")) { showToast("İşlem görmüş çek/senet hareketi tek başına silinemez; önce çek/senet işlemini düzeltin."); return; }
    const amountSummary = `₺${Number(entry.amount || 0).toLocaleString("tr-TR")}`;
    const dateSummary = entry.date || "Tarihsiz";
    const customerSummary = entry.customerName || "Genel hareket";
    setConfirmDialog({
      title: "Muhasebe Hareketini Sil",
      message: `${dateSummary} • ${customerSummary} • ${amountSummary} tutarındaki ${entry.description || "mali hareket"} silinsin mi? Kasa ve alacak bakiyesi yeniden hesaplanacaktır.`,
      confirmLabel: "Evet, Hareketi Sil",
      onConfirm: () => {
        setFinanceEntries((prev) => prev.filter((item) => item.id !== entry.id));
        setDeletedFinanceIds((prev) => prev.includes(entry.id) ? prev : [...prev, entry.id]);
        recordFinanceDeletion(firmSettings.username, String(entry.id));
        // Recompute the affected plan from all surviving allocations (partial payments included).
        const planIds = [entry.installmentId, ...financeExtras.installments.filter(item=>item.paidEntryId===entry.id).map(item=>item.id)];
        if (planIds.some(Boolean)) setFinanceExtras(prev=>({...prev,installments:reconcileInstallmentPayments(prev.installments,effectiveLedger.filter(item=>item.id!==entry.id),planIds,new Date().toISOString())}));
        if (entry.attachmentPath && financeReceipts) void financeReceipts.remove(entry.attachmentPath).catch(() => undefined);
        // Portföydeki bir çekin giriş kaydı silinirse çek de listeden kalkar.
        if (entry.chequeId) setFinanceExtras((prev) => ({ ...prev, cheques: prev.cheques.map((item) => item.id === entry.chequeId && item.entryId === entry.id ? { ...item, isDeleted: true, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() } : item) }));
        showToast("Mali hareket silindi; kasa ve alacak yeniden hesaplandı.");
      },
    });
  };

  // Ön muhasebe: kayıt ekle/düzenle (Para Geldi / Para Çıktı formundan).
  const saveFinanceRecord = (entry: FinanceEntry, extra?: MoneyExtra) => {
    if (isLinkedGlassEntry(entry.id)) { showToast("Bu ödeme Cam Siparişi → Camcı Borç bölümünden yönetilir.", "warning"); return false; }
    let settledOriginalId="";
    // Settling an issued cheque creates a dated realization without rewriting its historical issue.
    if(extra?.cheque?.direction==="out"&&extra.cheque.status==="paid"){
      const current=financeExtras.cheques.find(c=>c.id===extra.cheque!.id&&!c.isDeleted);
      const original=current&&financeEntries.find(e=>e.id===current.entryId);
      const prepared=current&&original&&buildOutgoingChequeSettlement(current,original,entry.date,entry.accountId||"",entry.updatedAt||new Date().toISOString());
      if(!prepared || prepared.entry.id!==entry.id || !financeAccounts.some(a=>a.id===entry.accountId&&!a.isArchived&&!a.isDeleted&&a.id!==financeChequeAccountId)){
        showToast("Çek/senet ödeme kaydı geçersiz veya daha önce kapatılmış.");return false;
      }
      settledOriginalId=original.id;
      entry=prepared.entry; extra={cheque:prepared.cheque};
    }
    const previous = financeEntries.find(item => item.id === entry.id);
    // A legacy payment may be linked only by the plan's paidEntryId.
    const legacyPlan=financeExtras.installments.find(i=>!i.isDeleted&&i.paidEntryId===(settledOriginalId||entry.id));
    if(!entry.installmentId&&legacyPlan) entry={...entry,installmentId:legacyPlan.id};
    const isNew = !previous;
    if (isLocked(entry.date, financeLockedUntil) || (previous && isLocked(previous.date, financeLockedUntil))) { showToast("Bu tarih kapanmış döneme ait; kayıt kaydedilmedi."); return false; }
    if (entry.installmentId) {
      const installment = financeExtras.installments.find(item=>item.id===entry.installmentId);
      const reversal = entry.kind==="refund" && entry.category==="Karşılıksız çek/senet" && entry.chequeId;
      if (!installment || installment.isDeleted || ((installment.status==="cancelled" || !activeFinanceInstallments.some(item=>item.id===installment.id)) && !reversal && !settledOriginalId)) { showToast("Bu taksit kapatılmış veya iptal edilmiş; kayıt kaydedilmedi."); return false; }
      const directedAmount = (installment.direction==="in"?1:-1)*signedAmount(entry);
      const limit = installmentRemaining(installment,effectiveLedger,settledOriginalId||entry.id);
      // A genuine returned cheque is an explicit reversal, not an additional payment.
      if ((!reversal && directedAmount<=0) || (!settledOriginalId&&directedAmount>limit)) { showToast("Taksit ödemesi doğru yönde ve kalan tutarı aşmadan yapılmalıdır."); return false; }
      if (previous?.installmentId && previous.installmentId!==entry.installmentId) { showToast("Bağlı taksit değiştirilemez."); return false; }
      entry = {...entry,quoteId:installment.quoteId || "",quoteCode:installment.quoteCode || "",customerName:installment.customerName,customerId:installment.customerId || entry.customerId || ""};
    }
    if (previous?.chequeId) {
      const cheque = financeExtras.cheques.find(c=>c.id===previous.chequeId&&!c.isDeleted);
      if (cheque && (cheque.status !== "portfolio" || chequeEntryFieldsChanged(previous,entry))) { showToast("Çek/senet bağlı mali bilgiler burada değiştirilemez. Çek/senet kaydını kontrol edin."); return false; }
    }
    if (extra?.cheque) {
      const cheque = extra.cheque;
      setFinanceExtras((prev) => {
        const accounts = cheque.direction === "in" && !prev.accounts.some((a) => a.id === financeChequeAccountId && !a.isDeleted)
          ? [...prev.accounts.filter((a) => a.id !== financeChequeAccountId), { id: financeChequeAccountId, name: "Çek/Senet Portföyü", type: "other" as const, openingBalance: 0, sortOrder: 90, isArchived: false, isDeleted: false, updatedAt: new Date().toISOString() }]
          : prev.accounts;
        return { ...prev, accounts, cheques: prev.cheques.some((c) => c.id === cheque.id) ? prev.cheques.map((c) => (c.id === cheque.id ? cheque : c)) : [...prev.cheques, cheque] };
      });
    }
    setFinanceEntries((prev) => {
      const normalized = normalizeFinanceEntry(entry);
      return prev.some((item) => item.id === entry.id) ? prev.map((item) => item.id === entry.id ? normalized : item) : [normalized, ...prev];
    });
    const planIds = [entry.installmentId, previous?.installmentId, legacyPlan?.id, ...financeExtras.installments.filter(item=>item.paidEntryId===entry.id).map(item=>item.id)];
    if (planIds.some(Boolean)) {
      const nextEntries = [...effectiveLedger.filter(item=>item.id!==entry.id&&item.id!==settledOriginalId),normalizeFinanceEntry(entry)];
      setFinanceExtras(prev=>({...prev,installments:reconcileInstallmentPayments(prev.installments,nextEntries,planIds,new Date().toISOString())}));
    }
    setMoneyIntent(null);
    const job = entry.quoteId ? jobStatusById.get(entry.quoteId) : undefined;
    const incoming = entry.kind === "income" || entry.kind === "adjustment_in";
    showToast(isNew ? (incoming ? (job ? "Tahsilat kaydedildi; " + job.job.customerName + " alacağı güncellendi." : "Gelen para kaydedildi.") : "Çıkan para kaydedildi.") : "Kayıt güncellendi.");
    return true;
  };
  const updateFinanceExtras = (fn: (prev: FinanceExtras) => FinanceExtras) => setFinanceExtras((prev) => fn(prev));
  const updateFinanceSettings = (patch: { financeVatEnabled?: boolean; financeDefaultVatRate?: number; financeLockedUntil?: string; financeReceiptPrefix?: string }) => setFirmSettings((prev) => ({ ...prev, ...patch }));
  const importFinanceEntries = (list: FinanceEntry[]) => {
    const existing = new Set(allFinanceEntries.map((item) => String(item.id)));
    const fresh = list.filter((item) => !existing.has(String(item.id)) && !isLocked(item.date,financeLockedUntil)).map((item) => normalizeFinanceEntry({ ...item, accountId: item.accountId || financeDefaultAccountId }));
    setFinanceEntries((prev) => [...fresh, ...prev]);
    showToast(fresh.length + " kayıt içe aktarıldı.");
  };
  const exportAllData = async () => {
    setExportBusy(true);
    try {
      const backup = buildBackup({ firmSettings, customers, quotes, trash, financeEntries, deletedFinanceIds, deletedFinanceAt: readFinanceDeletionTimes(firmSettings.username), financeExtras, glassOrders, glassPrices, glassPayments, workshopSettings });
      buildFullExport({ username: firmSettings.username, companyName: firmSettings.companyName || firmSettings.username, customers, quotes, quoteTotal, entries: allFinanceEntries, extras: financeExtras, receivables, customersList: financeCustomers, defaultAccountId: financeDefaultAccountId, today: todayDate, backup, includeFinance: financeEnabled });
      showToast("Tüm verileriniz indirildi: Excel çalışma kitabı ve JSON yedeği.");
    } catch (error) {
      showToast("Dışa aktarma hazırlanamadı: " + (error instanceof Error ? error.message : "bilinmeyen hata"));
    } finally { setExportBusy(false); }
  };
  const openFinanceStatement = (key: string) => setStatementKey(key);

  // Varsayılan "Nakit Kasa" hesabı (deterministik kimlik: her cihazda aynı, çift oluşmaz).
  useEffect(() => {
    if (viewMode !== "member" || !financeEnabled || supportReadOnlyRef.current) return;
    if (supabase && !tenantCloudReady) return;
    if (financeExtras.accounts.some((account) => account.id === financeDefaultAccountId)) return;
    setFinanceExtras((prev) => prev.accounts.some((account) => account.id === financeDefaultAccountId) ? prev : { ...prev, accounts: [{ id: financeDefaultAccountId, name: "Nakit Kasa", type: "cash", openingBalance: 0, sortOrder: 0, isArchived: false, isDeleted: false, updatedAt: new Date().toISOString() }, ...prev.accounts] });
  }, [viewMode, financeEnabled, tenantCloudReady, financeExtras.accounts, financeDefaultAccountId]);

  // Tekrarlayan giderler ve eski cihaz-içi kapora alanları: idempotent (deterministik kimlik + silme kaydı).
  useEffect(() => {
    if (viewMode !== "member" || !financeEnabled || supportReadOnlyRef.current) return;
    if (supabase && !tenantCloudReady) return;
    const existing = new Set(financeEntries.map((entry) => String(entry.id)));
    const deleted = new Set(deletedFinanceIds.map(String));
    const deposits = quotes.filter((quote) => Number(quote.deposit || 0) > 0 && !isLocked(quote.date || todayDate,financeLockedUntil));
    const created = [
      ...recurringToGenerate(financeExtras.recurring, todayDate, existing, deleted),
      ...depositEntriesToCreate(deposits, existing, deleted, todayDate),
    ].filter(entry=>!isLocked(entry.date,financeLockedUntil));
    if (created.length) setFinanceEntries((prev) => [...created.filter((entry) => !prev.some((item) => item.id === entry.id)).map(normalizeFinanceEntry), ...prev]);
    if (deposits.length) setQuotes((prev) => prev.map((quote) => deposits.some(item=>item.id===quote.id) ? { ...quote, deposit: 0 } : quote));
  }, [viewMode, financeEnabled, tenantCloudReady, financeExtras.recurring, quotes, financeEntries, deletedFinanceIds, todayDate, financeLockedUntil]);

  const handleLogoUpload = ({ file, dataUrl }: LogoChoice) => {
    if (supportReadOnlyRef.current) return;
    const username = firmSettings.username;
    setFirmSettings((prev) => ({ ...prev, logoUrl: dataUrl }));
    if (supabase) {
      void (async () => {
        try {
          const tenant = cloudTenantId ? { id: cloudTenantId } : await fetchTenant(activeTenantUsername);
          if (!tenant?.id) throw new Error("Firma bulunamadı.");
          const publicUrl = await uploadFirmLogo(tenant.id, file);
          if (!publicUrl) throw new Error("Logo yüklenemedi.");
          // A late upload must not overwrite a newer choice, removal or another firm.
          setFirmSettings((prev) => prev.username === username && prev.logoUrl === dataUrl ? { ...prev, logoUrl: publicUrl } : prev);
          showToast("Firma logosu buluta yüklendi; PDF çıktılarında aktif.");
        } catch {
          showToast("Logo yerel olarak kaydedildi; Storage erişilemediği için cihazdaki sürüm kullanılacak.");
        }
      })();
    } else showToast("Firma logosu güncellendi! PDF çıktılarında aktif.");
  };

  const syncLocalDataToCloud = async () => {
    if (syncBusy) return;
    if (!supabase) {
      publishSyncStatus("local", "Supabase ortam değişkenleri tanımlı değil; veriler bu cihazda tutuluyor.");
      showToast("Supabase bağlantısı ayarlı değil. Veriler bu cihazda korunuyor; .env ayarlarını tamamlayın.");
      return;
    }
    setSyncBusy(true);
    setSyncState("syncing");
    setSyncMessage("Bekleyen değişiklikler işleniyor…");
    publishSyncStatus("syncing", "Bekleyen değişiklikler işleniyor…");
    try {
      const fullyFlushed = await flushCloudQueue();
      if (!fullyFlushed) publishSyncStatus("queued", "Bekleyen değişiklikler yeniden denenecek; güncel bulut verisi çekiliyor.");
      setSyncMessage("Güncel bulut verisi çekiliyor…");
      setCloudRefreshToken((value) => value + 1);
    } catch (error) {
      setSyncBusy(false);
      publishSyncStatus("error", readableError(error, "Bekleyen senkronizasyon kuyruğu işlenemedi."));
      showToast(`Senkronizasyon kuyruğu işlenemedi. ${readableError(error, "Bağlantı veya yetki ayarlarını kontrol edin.")}`);
    }
  };

  const preparedPdfGeneration = pdfGenerationRef.current;
  const pdfEffectiveVatRate = resolveQuoteVatRate(pdfQuote?.vatRate, firmSettings.vatRate);
  const pdfTotals = useMemo(() => {
    if (!pdfQuote) return null;
    return calcQuoteTotalsPure(Array.isArray(pdfQuote.items) ? pdfQuote.items : [], pdfQuote.discountPercent, pdfQuote.vatIncluded, pdfEffectiveVatRate,resolveQuoteRoundingPolicy(pdfQuote.pricingPolicy));
  }, [pdfQuote, pdfEffectiveVatRate]);
  const pdfIsSite = pdfOutputMode === "site";
  const pdfDisplayQuote = useMemo(() => !pdfQuote ? null : pdfIsSite
    ? projectSiteQuote({ ...pdfQuote, deliveryDate: readQuoteDeliveryDate(pdfQuote) }, SITE_OUTPUT_CATALOG)
    : pdfQuote, [pdfQuote, pdfIsSite]);
  const pdfCompany = useMemo(() => pdfIsSite ? {
    companyName: siteIdentity(firmSettings.companyName, "Cametrik"),
    ownerName: siteIdentity(firmSettings.ownerName),
    phone: siteIdentity(formatPhoneDisplay(firmSettings.phone) || firmSettings.phone),
    address: siteIdentity(firmSettings.address),
    watermarkText: siteIdentity(firmSettings.companyName, "Cametrik"),
  } : {
    companyName: firmSettings.companyName, ownerName: firmSettings.ownerName,
    phone: formatPhoneDisplay(firmSettings.phone) || firmSettings.phone, address: firmSettings.address,
    watermarkText: firmSettings.watermarkText || firmSettings.companyName,
  }, [pdfIsSite, firmSettings.companyName, firmSettings.ownerName, firmSettings.phone, firmSettings.address, firmSettings.watermarkText]);
  const pdfPages = useMemo(() => !pdfDisplayQuote ? [] : planQuoteDocument<ReturnType<typeof normalizeQuoteItem>>(
    Array.isArray(pdfDisplayQuote.items) ? pdfDisplayQuote.items : [],
    pdfIsSite ? "" : normalizeQuoteTerms(pdfQuote?.terms), pdfIncludePage2, pdfIsSite,
  ), [pdfDisplayQuote, pdfQuote, pdfIncludePage2, pdfIsSite]);
  const [pdfOverflowPages, setPdfOverflowPages] = useState<number[]>([]);
  useEffect(() => {
    if (!pdfQuote) { setPdfOverflowPages([]); return; }
    const update = () => {
      const bad = quoteFlowOverflow(document);
      setPdfOverflowPages(previous => previous.join(",") === bad.join(",") ? previous : bad);
    };
    update();
    const observer = new ResizeObserver(update);
    document.querySelectorAll("#a4-print-root .a4-sheet, #a4-print-root [data-quote-flow]").forEach(node => observer.observe(node));
    window.addEventListener("resize", update);
    let active = true;
    void document.fonts?.ready.then(() => { if (active) update(); });
    // Native Ctrl+P must not silently produce a clipped quote either.
    const before = () => {
      const modal = document.querySelector(".print-modal-shell");
      if (quoteFlowOverflow(document).length) modal?.setAttribute("data-quote-print-invalid", "true");
    };
    const after = () => document.querySelector(".print-modal-shell")?.removeAttribute("data-quote-print-invalid");
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      active = false; observer.disconnect(); window.removeEventListener("resize", update);
      window.removeEventListener("beforeprint", before); window.removeEventListener("afterprint", after); after();
    };
  }, [pdfQuote, pdfPages, pdfCompany, pdfShowWatermark, pdfShowUnitPrices, workshopSettings.pdfShowProjectFeatures, workshopSettings.pdfGlassWhite, firmSettings.showClassicSignatures, brandLogo]);

  const activeShowcase = SHOWCASE_SYSTEMS[showcaseIndex] || SHOWCASE_SYSTEMS[0];
  const quoteProfitOf = (q) => studioProfit(Array.isArray(q?.items) ? q.items : [], SYSTEM_SERIES, {
    ...estimateSettings, travelCost: Number(q.travelCost || 0), teamSize: Number(q.teamSize ?? 2), workDays: Number(q.workDays ?? 1), laborKind: q.laborKind === "knockdown" || savedQuoteCost(q)?.laborKind === "knockdown" ? "knockdown" : "install",
    materialOverride: savedQuoteCost(q)?.materialOverride ?? null, procurement:q.procurement,pricingPolicy:resolveQuoteRoundingPolicy(q?.pricingPolicy),
    requiresExplicitMaterial:(q?.items||[]).some(item=>item.seriesId==="giosafe-giyotin"),
  }, quoteTotalsOf(q), savedQuoteCost(q));
  const visibleQuoteList = (fallbackStatus: "pending" | "approved") => {
    const status = quoteStatusFilter === "all" ? "all" : fallbackStatus;
    return quotes.filter((q) => quoteInFormsFilter(q, status) && quoteMatchesSearch(q, quoteSearch) && quoteMatchesSystem(q, quoteSystemFilter) && (status !== "approved" || approvedStage === "Tümü" || (q.productionStage || "Üretimde") === approvedStage));
  };
  const formatMoney = (value) => `₺${Number(value || 0).toLocaleString("tr-TR")}`;

  // Theme layer: a signed-in firm sees its own accent; landing/admin use the product brand.
  const uiTheme = viewMode === "member" ? normalizeMemberTheme(firmSettings.memberTheme) : viewMode === "admin" ? (adminUiSettings.mode === "light" ? "light" : "dark") : landingTheme;
  const activeAccent = viewMode === "member" ? resolveFirmAccent(firmSettings) : PRODUCT_BRAND.accent;
  // iPhone Safari tints its toolbar with theme-color; keep it in step with the selected theme.
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", uiTheme === "light" ? "#f7f8fa" : "#09090b");
  }, [uiTheme]);

  return (
    <div data-lg-view={viewMode} data-design-accent={activeAccent.toLowerCase() === PRODUCT_BRAND.accent.toLowerCase() ? "default" : "custom"} className={`lg-root ${uiTheme === "light" ? "lg-light" : "lg-dark"} app-ui-shell app-ui-mode-${adminUiSettings.mode} app-ui-density-${adminUiSettings.density} app-ui-contrast-${adminUiSettings.contrast} min-h-screen text-slate-100 font-sans selection:bg-amber-500/30 selection:text-amber-200 flex flex-col`} style={{ "--app-radius": adminUiSettings.radius === "compact" ? "10px" : adminUiSettings.radius === "soft" ? "22px" : "15px", ...brandCssVars(activeAccent) } as React.CSSProperties}>
      {idleRole && idleSession.warningSeconds !== null && <IdleSessionWarning seconds={idleSession.warningSeconds} member={idleRole === "member"} onResume={idleSession.resume} onSignOut={idleSession.signOut} />}
      {runtimeNotice && <div className="no-print mx-auto mt-3 w-[min(96%,1000px)] rounded-xl border border-amber-500/60 bg-amber-950/80 p-4 text-amber-100 shadow-xl" role="alert" aria-live="assertive"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="font-bold">Bir sorun oluştu</div><p className="mt-1 text-sm">{friendlyErrorMessage(runtimeNotice)}</p><details className="mt-2 text-xs text-amber-200/80"><summary className="cursor-pointer select-none">Ayrıntı</summary><p className="mt-1 whitespace-pre-wrap break-words font-mono">{runtimeNotice}</p></details></div><button type="button" className="rounded-lg px-2 py-1 text-amber-100 hover:bg-amber-900" aria-label="Uyarıyı kapat" onClick={() => setRuntimeNotice("")}>Kapat</button></div></div>}
      {newBuildReady && <div className="no-print mx-auto mt-3 w-[min(96%,1000px)] rounded-xl border border-sky-500/50 bg-sky-950/80 p-3 text-sky-100 shadow-xl" role="status"><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs">Uygulamanın yeni sürümü yayında. Kayıtlarınız korunur; sekmeye geri döndüğünüzde sayfa otomatik yenilenir.</p><button type="button" onClick={() => reloadForBuild(pendingBuildRef.current)} className="rounded-lg bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950">Şimdi yenile</button></div></div>}
      {(viewMode === "member" || viewMode === "admin") && (queueStatus.failed > 0 || queueStatus.failing > 0) && <div className="no-print mx-auto mt-3 w-[min(96%,1000px)] rounded-xl border border-rose-500/50 bg-rose-950/80 p-4 text-rose-100 shadow-xl" role="alert"><div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><div className="font-bold">{queueStatus.failed + queueStatus.failing} değişiklik kaydedilemedi</div><p className="mt-1 text-xs text-rose-200/90">Kayıtlarınız bu cihazda güvende. Bağlantı gelince otomatik yeniden denenir; isterseniz şimdi tekrar deneyin.</p>{queueStatus.lastError && <details className="mt-1 text-xs text-rose-200/70"><summary className="cursor-pointer select-none">Ayrıntı</summary><p className="mt-1 break-words font-mono">{queueStatus.lastError}</p></details>}</div><button type="button" disabled={queueRetrying} onClick={async () => { setQueueRetrying(true); try { const ok = await retryFailedCloudJobs(); showToast(ok ? "Bekleyen değişiklikler buluta kaydedildi." : "Bazı değişiklikler hâlâ kaydedilemedi; daha sonra yeniden denenecek."); } finally { setQueueRetrying(false); } }} className="rounded-lg bg-rose-500 px-3 py-2 text-xs font-bold text-white disabled:opacity-60">{queueRetrying ? "Deneniyor…" : "Tekrar dene"}</button></div></div>}
      {/* KESİN TEK SAYFA DİKEY A4 YAZDIRMA (@media print) STİL KİLİDİ */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 0 !important;
          }
          html, body {
            width: 210mm !important;
            height: ${pdfPages.length > 1 ? "auto" : "297mm"} !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: ${pdfPages.length > 1 ? "visible" : "hidden"} !important;
            background: #ffffff !important;
          }
          .no-print {
            display: none !important;
          }
          .print-modal-shell {
            position: static !important;
            inset: auto !important;
            display: block !important;
            width: 210mm !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
          }
          .print-scroll-body {
            display: block !important;
            width: 210mm !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
          }
          #a4-print-root {
            display: block !important;
            width: 210mm !important;
            margin: 0 !important;
            padding: 0 !important;
            gap: 0 !important;
          }
          .a4-sheet {
            width: 210mm !important;
            height: 288mm !important;
            max-height: 288mm !important;
            margin: 0 !important;
            padding: 9mm 11mm !important;
            box-sizing: border-box !important;
            box-shadow: none !important;
            border-radius: 0 !important;
            overflow: hidden !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-after: ${pdfPages.length > 1 ? "auto" : "avoid"} !important;
            break-after: ${pdfPages.length > 1 ? "auto" : "avoid"} !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .a4-sheet * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .a4-page-break {
            page-break-before: always !important;
            break-before: page !important;
          }
        }
      `}</style>

      {/* BİLDİRİM TOAST */}
      {toastMsg && (
        <div role={toastTone === "warning" ? "alert" : "status"} aria-live={toastTone === "warning" ? "assertive" : "polite"} className="no-print ml-global-notice" data-tone={toastTone}>
          <span className="ml-notice-icon" aria-hidden="true">{toastTone === "warning" ? <AlertTriangle /> : toastTone === "success" ? <CheckCircle2 /> : <AlertTriangle />}</span>
          <div className="ml-notice-copy"><strong>{toastTone === "warning" ? "Dikkat" : toastTone === "success" ? "İşlem başarılı" : "Bilgilendirme"}</strong><span>{toastMsg.replace(/^✅\s*/, "")}</span></div>
          <button type="button" className="ml-notice-close" onClick={closeToast} aria-label="Bildirimi kapat">×</button>
        </div>
      )}

      {/* ÖZEL ONAY MODALI */}
      {confirmDialog && (
        <div className="no-print fixed inset-0 z-[170] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="lg-glass lg-sheet lg-refract bg-slate-900 border border-slate-700 rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4" role="dialog" aria-modal="true" aria-label={confirmDialog.title} onKeyDown={e => { if (e.key === "Escape") setConfirmDialog(null); }}>
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${confirmDialog.positive ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"}`}>
                {confirmDialog.positive ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">{confirmDialog.title}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{confirmDialog.message}</p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                autoFocus onClick={() => setConfirmDialog(null)}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300"
              >
                {confirmDialog.cancelLabel || "Vazgeç"}
              </button>
              <button
                type="button"
                onClick={() => {
                  confirmDialog.onConfirm();
                  setConfirmDialog(null);
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${confirmDialog.positive ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950" : "bg-rose-600 hover:bg-rose-500 text-white"}`}
              >
                {confirmDialog.confirmLabel || "Evet, Sil"}
              </button>
            </div>
          </div>
        </div>
      )}

      {viewMode === "member" && !adminSupportFirm && memberGate.status === "needs_terms" && <TermsGate busy={Boolean(memberGate.busy)} error={memberGate.error} previousVersion={memberGate.previous} onAccept={() => { void acceptCurrentTerms(); }} onLogout={() => navigateRoute({ overlay: "logout" })} />}
      {revisionDialog && viewMode === "member" && <div className="cf-modal-backdrop" onClick={() => setRevisionDialog(null)}><section className="cf-panel cf-modal" role="dialog" aria-modal="true" aria-label="Teklif revizyon geçmişi" onClick={e => e.stopPropagation()}>
        <div className="cf-modal-head"><div><h2>{revisionDialog.orderCode} · Revizyon geçmişi</h2><p>Güncel revizyon: {revisionDialog.revision || 1}. Önceki sürümler yalnız görüntülenir; güncel kayıtlarınızı değiştirmez.</p></div><button type="button" className="cf-ghost" aria-label="Kapat" onClick={() => setRevisionDialog(null)}><X size={18}/></button></div>
        {!(revisionDialog.revisions || []).length && <p>Henüz önceki sürüm yok.</p>}
        {(revisionDialog.revisions || []).map((r, i) => <div className="cf-revision" key={i}><div><strong>Revizyon {r.number}</strong><small>{new Date(r.at).toLocaleString("tr-TR")}</small></div><b>{formatMoney(quoteTotal(r.snapshot))}</b><button type="button" className="cf-ghost" onClick={() => { setRevisionDialog(null); openPdfPreview({ ...revisionDialog, ...r.snapshot, pricingPolicy:r.snapshot.pricingPolicy, orderCode: (r.snapshot.orderCode || revisionDialog.orderCode) + "-R" + r.number }); }}>PDF önizle</button></div>)}
      </section></div>}
      {demoDialogOpen && <DemoRequestDialog onClose={() => setDemoDialogOpen(false)} />}
      {legalDoc && <LegalPage doc={legalDoc} onClose={closeLegal} />}
      {viewMode !== "admin" && <CookieBanner />}
      {logoutDialogOpen && <div className="no-print fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"><div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4"><div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center"><LogOut className="w-5 h-5" /></div><div><h3 className="text-sm font-bold text-white">Çıkış yapmak istiyor musunuz?</h3><p className="text-xs text-slate-400 mt-1">Oturumunuz güvenli şekilde kapatılacak.</p></div></div><div className="flex justify-end gap-2"><button type="button" onClick={closeOverlay} className="px-3.5 py-2 rounded-lg bg-slate-800 text-xs text-slate-300">Vazgeç</button><button type="button" onClick={() => finishWorkspaceSession("manual")} className="px-3.5 py-2 rounded-lg bg-amber-500 text-xs font-bold text-slate-950">Çıkış Yap</button></div></div></div>}
      {onboardingOpen && viewMode === "member" && <div className="no-print fixed inset-0 z-[75] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"><div className="bg-slate-900 border border-amber-500/40 rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-4"><div><div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">İLK GİRİŞ KURULUMU</div><h2 className="text-xl font-black text-white">Kurum Profilini Tamamla</h2><p className="text-xs text-slate-400 mt-1">Bu bilgiler teklif ve A4 PDF antetinde kullanılacaktır.</p></div><div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{[["companyName","Kurum / Firma Adı"],["ownerName","Yetkili Adı"],["phone","Telefon"],["email","E-posta"],["cityDistrict","Şehir / İlçe"],["address","Açık Adres"]].map(([key,label]) => <div key={key}><label className="block text-[11px] text-slate-400 mb-1">{label}</label><input value={onboardingForm[key]} onChange={(e) => setOnboardingForm((v) => ({ ...v, [key]: e.target.value }))} className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" /></div>)}</div><div className="space-y-2"><label className="block text-[11px] text-slate-400">Firma Logosu (görsel yükleme, URL veya kısa monogram)</label><input value={onboardingForm.logoUrl.startsWith("data:") ? "" : onboardingForm.logoUrl} onChange={(e) => setOnboardingForm((v) => ({ ...v, logoUrl: e.target.value }))} placeholder={onboardingForm.logoUrl.startsWith("data:") ? "Logo dosyası seçildi" : "https://... veya ML"} className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" /><FirmLogoUpload label="Görsel yükle" onChoose={({ dataUrl }) => setOnboardingForm((v) => ({ ...v, logoUrl: dataUrl }))} />{onboardingForm.logoUrl.startsWith("data:") && <img className="ml-onboarding-logo" src={onboardingForm.logoUrl} alt="Seçilen firma logosu" />}</div><div className="flex justify-end gap-2"><button type="button" onClick={() => { setFirmSettings((v) => ({ ...v, onboardingCompleted: true })); closeOverlay(); }} className="px-3.5 py-2 rounded-lg bg-slate-800 text-xs text-slate-300">Daha sonra</button><button type="button" onClick={() => { const completed = { ...onboardingForm, companyName: onboardingForm.companyName.trim() || firmSettings.companyName, phone: persistPhone(onboardingForm.phone) || onboardingForm.phone, address: onboardingForm.address.trim(), onboardingCompleted: true }; setFirmSettings((v) => normalizeSettings({ ...v, ...completed, watermarkText: completed.companyName })); setSiteCity(onboardingForm.cityDistrict || siteCity); closeOverlay(); showToast("Kurum profili kaydedildi; teklif ve PDF anteti güncellendi."); }} className="px-4 py-2 rounded-lg bg-amber-500 text-xs font-extrabold text-slate-950">Profili Kaydet</button></div></div></div>}
      {/* ==================================================================== */}
      {/* VIEW 1: MARH-LAB PAZARLAMA & SAAS VİTRİN ANA EKRANI                  */}
      {/* ==================================================================== */}
      {viewMode === "landing" && (
        <Landing theme={landingTheme} onThemeToggle={() => setLandingTheme(t => t === "dark" ? "light" : "dark")} onLogin={openLoginModal} logoUrl={adminBrandSettings.logoUrl} showcase={(
            <div className="lg:col-span-6">
              <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-4 sm:p-5 shadow-2xl space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
                  </div>
                  <span className="text-[11px] font-bold tracking-widest text-slate-400 uppercase">
                    CANLI SİSTEM VİTRİNİ
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    CANLI ÖNİZLEME
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-1.5">
                  {SHOWCASE_SYSTEMS.map((sys, idx) => {
                    const isActive = idx === showcaseIndex;
                    return (
                      <button
                        key={sys.id}
                        type="button"
                        onClick={() => {
                          setShowcaseIndex(idx);
                          setShowcaseOpenness(52);
                        }}
                        className={`p-2 rounded-xl border text-left transition ${
                          isActive
                            ? "bg-slate-800 border-amber-400 text-white shadow-md"
                            : "bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-700"
                        }`}
                      >
                        <div className="text-[11px] font-bold truncate">{sys.tabTitle.replace(/\S+™\s*/g, "")}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-2xl bg-[#070d19] border border-slate-800/90 p-3">
                  <ShowcaseSystemAnimation
                    systemId={activeShowcase.id}
                    openness={showcaseOpenness}
                  />
                  <div className="mt-2 pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-amber-400 tracking-wide">
                      {activeShowcase.mechanismLabel}
                    </span>
                    <span className="text-slate-400">{activeShowcase.mechanismNote}</span>
                  </div>
                </div>

                <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">
                      Aktif Sistem: <strong className="text-white">{activeShowcase.tabTitle.replace(/\S+™\s*/g, "")}</strong>
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-amber-400">
                        Mekanik Açılım: %{Math.round(showcaseOpenness)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowcasePlaying(!showcasePlaying)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold"
                      >
                        {showcasePlaying ? (
                          <>
                            <Pause className="w-3 h-3 text-amber-400" /> Durdur
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3 text-emerald-400" /> Oynat
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  <input
                    type="range" aria-label="Mekanik açılım yüzdesi"
                    min="0"
                    max="100"
                    value={showcaseOpenness}
                    onChange={(e) => {
                      setShowcasePlaying(false);
                      setShowcaseOpenness(Number(e.target.value));
                    }}
                    className="w-full accent-amber-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                  />
                </div>
              </div>
            </div>
        )} />
      )}

      {/* ==================================================================== */}
      {/* VIEW 2: ÜYE ÇALIŞMA ALANI (TEKLİF & 3D CAD STÜDYOSU)                 */}
      {/* ==================================================================== */}
      {viewMode === "member" && (
        <div data-member-tab={memberTab} className={`no-print flex-1 flex flex-col justify-between member-mobile-shell ${memberDesktopNav.collapsed ? "desktop-icon-rail" : ""} desktop-rail-${memberDesktopNav.phase} member-theme-${normalizeMemberTheme(firmSettings.memberTheme)} member-accent-${firmSettings.memberAccentTheme || DEFAULT_ACCENT_ID}`}>
          <div>
            {adminSupportFirm && <div className="admin-support-banner"><strong>Admin Teknik Destek Modu — {adminSupportFirm.companyName}</strong><span>Bu oturum yönetici desteği için açıldı.</span><button type="button" onClick={() => { setAdminSupportFirm(null); setTenantCloudReady(false); navigateRoute({ viewMode: "admin", overlay: null }); }}>Kontrol Kulesine Dön</button></div>}
            <a className="ml-skip" href="#member-content" onClick={e => { e.preventDefault(); document.getElementById("member-content")?.focus(); }}>İçeriğe geç</a>
            <header className="member-header max-w-[1440px] mx-auto px-3 sm:px-6 pt-4">
              <div className="member-header-card lg-glass lg-nav lg-refract bg-slate-900/90 backdrop-blur-md border border-slate-800 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xl">
                <div className="member-brand flex items-center gap-3 min-w-0">
                  <FirmLogo src={firmSettings.logoUrl} companyName={firmSettings.companyName} variant="header" decorative />
                  <div>
                    <div className="font-extrabold text-sm text-white leading-tight">
                      {headerCompanyName(firmSettings, adminFirms.find((f) => String(f.username || "").toLowerCase() === String(firmSettings.username || "").toLowerCase()))}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Teklif, ISO CAD &amp; Müşteri Yönetimi
                    </div>
                  </div>
                </div>



                <div className="member-desktop-actions ml-auto flex flex-wrap items-center justify-end gap-2">


                  <button
                    type="button"
                    onClick={syncLocalDataToCloud}
                    title={syncMessage || (isSupabaseConfigured ? "Firma ayarları, müşteriler, teklifler ve mali hareketleri Supabase ile eşitler. Bağlantı yoksa değişiklikler cihazda sıraya alınır." : "Supabase bağlantısı ayarlı değil. Veriler yerelde kalır; .env içinde VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY tanımlayın.")}
                    aria-label={"Senkronize Et · " + (syncBusy || syncState === "syncing" ? "Eşitleniyor" : syncState === "synced" ? "Eşitlendi" : syncState === "queued" ? "Kuyrukta" : syncState === "error" ? "Hata" : "Yerel mod")} disabled={syncBusy}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                      syncState === "error" ? "bg-rose-500/10 border-rose-500/30 text-rose-300" :
                      syncState === "queued" ? "bg-amber-500/10 border-amber-500/30 text-amber-300" :
                      syncState === "synced" ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300" :
                      "bg-slate-800 border-slate-700 text-slate-300"
                    }`}
                  >
                    <DatabaseBackup className="w-3.5 h-3.5" />
                    <span className="sr-only">Senkronize Et</span>
                    <span className="border-l border-current/30 pl-1.5 text-[10px] opacity-80">
                      {syncBusy || syncState === "syncing" ? "Eşitleniyor…" : syncState === "synced" ? "Eşitlendi" : syncState === "queued" ? "Kuyrukta" : syncState === "error" ? "Hata" : "Yerel mod"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => requestMemberNavigation("settings")}
                    title="Hesap ve ayarlar"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition"
                  >
                    <Settings className="w-4 h-4" /> Hesap
                  </button>
                </div>
                <button type="button" className="design-icon-btn shrink-0" aria-label={uiTheme === "dark" ? "Açık temaya geç" : "Koyu temaya geç"} title={uiTheme === "dark" ? "Açık temaya geç" : "Koyu temaya geç"} onClick={() => setFirmSettings(prev => ({ ...prev, memberTheme: normalizeMemberTheme(prev.memberTheme) === "dark" ? "light" : "dark" }))}>
                  {uiTheme === "dark" ? <Sun size={19} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}
                </button>
                <button type="button" className="member-mobile-sync-trigger" onClick={syncLocalDataToCloud} disabled={syncBusy} title={syncMessage || "Bulutla senkronize et"} aria-label={syncBusy || syncState === "syncing" ? "Eşitleniyor…" : syncState === "synced" ? "Eşitlendi · Senkronize et" : "Eşitle"}>
                  <DatabaseBackup className="w-4 h-4" />
                  <span className="lg-sync-label">{syncBusy || syncState === "syncing" ? "Eşitleniyor…" : syncState === "synced" ? "Eşitlendi" : "Eşitle"}</span>
                  <span className={"lg-sync-dot is-" + (syncBusy ? "syncing" : syncState)} aria-hidden="true" />
                </button>
                <button type="button" className="member-mobile-menu-trigger" onClick={() => mobileMemberMenuOpen ? closeOverlay() : navigateRoute({ viewMode: "member", overlay: "member-menu" })} aria-label={mobileMemberMenuOpen ? "Modül menüsünü kapat" : "Modül menüsünü aç"} aria-controls="member-workspace-nav" aria-expanded={mobileMemberMenuOpen}>
                  <Menu className="w-5 h-5" />
                </button>
              </div>
            </header>

            {/* Telefon ve tablet için yüzen alt sekme çubuğu */}
            <nav className="lg-tabbar lg-glass lg-refract no-print" aria-label="Alt sekme çubuğu">
              {[
                { tab: "home", label: "Özet", icon: Layers },
                { tab: "pending", label: "Formlar", icon: FileText, count: pendingQuotes.length },
                { tab: "new", label: "Yeni Teklif", icon: Plus },
                { tab: "archive", label: "Müşteriler", icon: Users },
                { tab: "more", label: "Diğer", icon: Menu },
              ].filter((item) => financeEnabled || item.tab !== "accounting").map(({ tab, label, icon: TabIcon, count }) => {
                if (tab === "new") return (
                  <button key={tab} type="button" className="lg-tab-fab" aria-label="Yeni teklif oluştur" onClick={() => resetForNewQuote()}>
                    <span className="lg-tab-fab-orb lg-refract"><TabIcon className="w-6 h-6" aria-hidden="true" /></span>
                  </button>
                );
                const active = tab === "pending" ? ["pending", "approved"].includes(memberTab) : memberTab === tab;
                return (
                  <button key={tab} type="button" className={"lg-tab" + (active ? " is-active" : "")} aria-current={active ? "page" : undefined} aria-expanded={tab === "more" ? mobileMemberMenuOpen : undefined} aria-controls={tab === "more" ? "member-workspace-nav" : undefined} onClick={() => tab === "more" ? (mobileMemberMenuOpen ? closeOverlay() : navigateRoute({ viewMode: "member", overlay: "member-menu" })) : requestMemberNavigation(tab)}>
                    <span className="lg-tab-ic"><TabIcon className="w-5 h-5" aria-hidden="true" />{typeof count === "number" && count > 0 && <b className="lg-tab-badge" aria-label={`${count} bekleyen teklif`}>{formatTabBadge(count)}</b>}</span>
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>

            <div className={`member-mobile-dock ${mobileMemberMenuOpen ? "is-open" : ""}`}>
              <button type="button" className="member-mobile-dock-handle" onClick={() => mobileMemberMenuOpen ? closeOverlay() : navigateRoute({ viewMode: "member", overlay: "member-menu" })} aria-label={mobileMemberMenuOpen ? "Modül menüsünü kapat" : "Modül menüsünü aç"}>
                <Menu className="w-5 h-5" />
              </button>
              <nav ref={memberRailRef} className="member-mobile-dock-panel lg-refract" aria-label="Üye çalışma alanı modülleri" id="member-workspace-nav" inert={!memberDesktopNav.isDesktop && !mobileMemberMenuOpen}>
                <div className="member-sidebar-heading">
                  <div className="member-sidebar-brand"><span className="member-sidebar-mark" aria-hidden="true">{PRODUCT_BRAND.mark}</span><div className="member-sidebar-copy"><span>{PRODUCT_BRAND.name}</span><strong>Çalışma Alanı</strong></div></div>
                  <button type="button" className="member-sidebar-close" onClick={() => memberDesktopNav.isDesktop ? memberDesktopNav.toggle() : closeOverlay()} aria-label={memberDesktopNav.isDesktop ? (memberDesktopNav.collapsed ? "Menüyü genişlet" : "İkon rayına dön") : "Menüyü kapat"} title={memberDesktopNav.collapsed ? undefined : memberDesktopNav.isDesktop ? "İkon rayına dön" : "Menüyü kapat"} data-rail-tooltip={memberDesktopNav.collapsed ? "Menüyü genişlet" : undefined} aria-expanded={memberDesktopNav.isDesktop ? !memberDesktopNav.collapsed : undefined} aria-controls="member-workspace-nav">{memberDesktopNav.isDesktop ? (memberDesktopNav.collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />) : <X className="w-5 h-5" />}</button>
                </div>

                {[
                  { tab: "home", label: "Özet", icon: LayoutDashboard, group: "Çalışma" },
                  { tab: "studio", label: "Teklif Stüdyosu", icon: Compass },
                  { tab: "pending", label: "Formlar", icon: FileText, count: pendingQuotes.length },
                  { tab: "archive", label: "Müşteriler", icon: Users },
                  { tab: "accounting", label: "Ön Muhasebe", icon: WalletCards, group: "İşletme" },
                  { tab: "glass", label: "Cam Siparişi", icon: Layers },
                  { tab: "stats", label: "Raporlar", icon: BarChart3 },
                  { tab: "calendar", label: "Planlama", icon: CalendarDays },
                  { tab: "settings", label: "Ayarlar", icon: Settings, group: "Hesap" },
                 ].map(({ tab, label, icon: Icon, count, group }) => (
                  <React.Fragment key={tab}>
                    {group && <div className="member-sidebar-group">{group}</div>}
                    <button type="button" className={`member-mobile-dock-item ${(memberTab === tab || (tab === "pending" && memberTab === "approved")) ? "is-active" : ""}`} title={memberDesktopNav.collapsed ? undefined : typeof count === "number" && count > 0 ? label + " · " + count + " bekleyen teklif" : label} data-rail-tooltip={typeof count === "number" && count > 0 ? label + " · " + count + " bekleyen teklif" : label} aria-label={typeof count === "number" && count > 0 ? label + ", " + count + " bekleyen teklif" : label} aria-current={(memberTab === tab || (tab === "pending" && memberTab === "approved")) ? "page" : undefined} onClick={() => navigateFromMobileDock(tab)}>
                      <Icon className="w-4 h-4" aria-hidden="true" />
                      <span className="member-nav-label">{label}</span>
                      {typeof count === "number" && <b className={count > 0 ? "member-rail-count" : "member-rail-zero"} aria-hidden="true">{count > 0 ? formatTabBadge(count) : count}</b>}
                    </button>
                  </React.Fragment>
                ))}
                {!adminSupportFirm && <button type="button" className="member-mobile-dock-item" title={memberDesktopNav.collapsed ? undefined : "Hata Bildir"} data-rail-tooltip="Hata Bildir" aria-label="Hata Bildir" onClick={() => { if (mobileMemberMenuOpen) closeOverlay(); setBugReportScreen(memberTab); }}>
                  <Bug className="w-4 h-4" aria-hidden="true" /><span className="member-nav-label">Hata Bildir</span>
                </button>}
                <button type="button" className="member-mobile-dock-back" onClick={() => navigateFromMobileDock("home")}>
                  <ArrowLeft className="w-4 h-4" />
                  <span>Geri</span>
                </button>
                <div className="member-sidebar-footer">
                  <button type="button" className="member-mobile-dock-logout" onClick={() => navigateRoute({ overlay: "logout" })} title={memberDesktopNav.collapsed ? undefined : "Çıkış Yap"} data-rail-tooltip="Çıkış Yap" aria-label="Çıkış Yap">
                    <LogOut className="w-4 h-4" aria-hidden="true" /><span>Çıkış Yap</span>
                  </button>
                  <div className="member-footer-firm" role="group" aria-label={headerCompanyName(firmSettings, adminFirms.find(f => String(f.username || "").toLowerCase() === String(firmSettings.username || "").toLowerCase()))} data-rail-tooltip={headerCompanyName(firmSettings, adminFirms.find(f => String(f.username || "").toLowerCase() === String(firmSettings.username || "").toLowerCase()))}>
                    <FirmLogo src={firmSettings.logoUrl} companyName={firmSettings.companyName} variant="sidebar" className="member-footer-logo" decorative />
                    <span className="member-footer-copy">{headerCompanyName(firmSettings, adminFirms.find(f => String(f.username || "").toLowerCase() === String(firmSettings.username || "").toLowerCase()))}</span>
                  </div>
                </div>
              </nav>
              <RailTooltip railRef={memberRailRef} enabled={memberDesktopNav.collapsed && memberDesktopNav.phase === "idle"} />
            </div>
            {mobileMemberMenuOpen && <button type="button" className="member-mobile-dock-scrim" aria-label="Menüyü kapat" onClick={closeOverlay} />}

            {bugReportScreen && !adminSupportFirm && <BugReportDialog screen={bugReportScreen} onClose={()=>setBugReportScreen(null)} onSuccess={()=>{setBugReportScreen(null);showToast("Hata bildirimi yöneticiye gönderildi.","success");}} />}
            <main id="member-content" tabIndex={-1}>
            {memberTab === "home" && (
              <section className="member-home" aria-label="Çalışma alanı ana ekranı">
                {!adminSupportFirm && memberNotices.length > 0 && <MemberAnnouncements items={memberNotices} onDismiss={dismissNotice} />}
                <div className="member-home-head lg-glass lg-refract">
                  <div>
                    <div className="member-home-kicker">Üye çalışma alanı</div>
                    <h1>Genel bakış</h1>
                  </div>
                  <div className="member-home-meta">
                    <b>{quotes.length} teklif</b>
                    <span>{customers.length} müşteri</span>
                  </div>
                </div>

                {((draftAvailable && !draftResumeRef.current) || (draftIsDirty && draftStatus === "saved")) && <div className="cf-draft-card">
                  <div><strong>Tamamlanmamış teklifiniz var</strong><p>{draftAvailable?.values.customerName || customerName || "Yeni teklif"} · Bu cihazda saklanıyor</p></div>
                  <button type="button" className="cf-primary" onClick={() => draftAvailable && !draftResumeRef.current ? resumeSavedDraft() : requestMemberNavigation("studio")}>Taslağa devam et <ArrowRight size={16} /></button>
                </div>}
                <section className="member-home-section" aria-labelledby="member-home-kpi-label">
                  <div id="member-home-kpi-label" className="member-home-section-label">Özet</div>
                  {syncState === "syncing" && quotes.length === 0 && customers.length === 0 ? (
                    <div className="member-home-kpis" role="group" aria-busy="true" aria-label="Veriler yükleniyor">
                      {HOME_KPIS.map((item) => <div key={item.id} className="lg-stat lg-skeleton"><i /><i /><i /></div>)}
                    </div>
                  ) : (
                    <div className="member-home-kpis" role="group" aria-label="Özet göstergeler">
                      <button type="button" className="lg-stat" onClick={() => requestMemberNavigation("pending")}><span>{HOME_KPIS[0].label}</span><b>{homeGlance.pendingCount}</b><em>{formatMoney(homeGlance.pendingTotal)}</em></button>
                      {financeEnabled && <button type="button" className="lg-stat" onClick={() => requestMemberNavigation("accounting")}><span>{HOME_KPIS[1].label}</span><b>{formatMoney(homeGlance.monthIncome)}</b><em>Bugün {formatMoney(homeGlance.todayIncome)}</em></button>}
                      {financeEnabled && <button type="button" className="lg-stat" onClick={() => requestMemberNavigation("accounting")}><span>{HOME_KPIS[2].label}</span><b>{formatMoney(overallReceivables)}</b><em>{receivables.open.length} işte tahsilat bekliyor{receivables.totalRemaining > receivables.totalJobRemaining ? " • diğer cari alacaklar dahil" : ""}</em></button>}
                      <button type="button" className="lg-stat" onClick={() => requestMemberNavigation("glass")}><span>{HOME_KPIS[3].label}</span><b>{formatMoney(glassDebt)}</b><em>{unknownGlassDebt ? unknownGlassDebt + " sipariş fiyatı doğrulanmadı" : liveGlassOrders.length + " cam siparişi"}</em></button>
                    </div>
                  )}
                </section>

                <WorkOverview quotes={quotes} today={todayDate} onOpen={(tab, stage) => { if (stage) setApprovedStage(stage); requestMemberNavigation(tab); }} />
                <section className="member-home-activity lg-glass lg-refract" aria-labelledby="member-home-activity-label">
                  <h2 id="member-home-activity-label">Son Hareketler</h2>
                  {homeGlance.recent.length === 0 ? (
                    <p className="member-home-empty">Henüz hareket yok. İlk teklif veya tahsilat burada görünür.</p>
                  ) : (
                    <ul>
                      {homeGlance.recent.slice(0, 5).map((item) => (
                        <li key={item.id} className="member-home-activity-row">
                          <span className="member-home-activity-ic" aria-hidden="true">{item.kind === "income" ? <WalletCards className="w-3.5 h-3.5" /> : item.kind === "expense" ? <ArrowLeft className="w-3.5 h-3.5 rotate-[-45deg]" /> : item.kind === "quote-approved" ? <CheckCircle2 className="w-3.5 h-3.5" /> : item.kind === "glass-order" ? <Layers className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}</span>
                          <span className="member-home-activity-main"><strong>{item.title}</strong><small>{item.detail} • {relativeDayLabel(item.date)}</small></span>
                          <span className="member-home-activity-amt">{item.kind === "expense" ? "−" : item.kind === "income" ? "+" : ""}{item.amountKnown === false ? "Fiyat doğrulanmalı" : formatMoney(item.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

              </section>
            )}

            {/* SEKME 1: TEKLİF & ISO CAD STÜDYOSU */}
            {memberTab === "studio" && (
              <div className={"ml-studio-wizard max-w-[1440px] mx-auto px-3 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start" + (studioPreview ? " has-preview" : "")}>
                {/* SOL PANEL */}
                <div id="quote-field-form" tabIndex={-1} className="ml-studio-form lg:col-span-6 bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                        {editingQuoteId
                          ? `DÜZENLENİYOR (${orderCode})`
                          : `YENİ TEKLİF FORMU (${orderCode})`}
                      </span>
                      <h2 className="text-base font-bold text-white">
                        Teklif stüdyosu
                      </h2>
                    </div>
                    <div className="ml-studio-header-actions">
                      <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold">
                        {studioStep+1} / 6
                      </span>
                      {!(draftAvailable && !draftResumeRef.current) && <button type="button" className="cf-ghost ml-new-quote" onClick={() => resetForNewQuote()}><Plus size={16} aria-hidden="true" /> Yeni teklif</button>}
                    </div>
                  </div>

                  {draftAvailable && !draftResumeRef.current ? <div className="cf-draft-card"><div><strong>Bu cihazda eski taslak var</strong><p>Devam etmek için taslağı geri yükleyin veya yeni teklif açın.</p></div><button type="button" className="cf-primary" onClick={resumeSavedDraft}>Geri yükle</button><button type="button" className="cf-ghost" onClick={() => resetForNewQuote()}>Yeni teklif</button></div> : <div className="cf-draft-status" role="status">{draftStatus === "failed" ? "⚠ Taslak cihazda saklanamadı; teklifinizi kaydedin." : draftStatus === "saved" ? "✓ Taslak kaydedildi" : ""}
                    {editingQuoteId && <button type="button" className="cf-text-link" onClick={() => setRevisionDialog(quotes.find(q => q.id === editingQuoteId))}>Revizyon geçmişi</button>}</div>}
                  <nav className="ml-steps ml-wizard-steps" aria-label="Teklif adımları">{["Müşteri","Proje","Özellikler","Ölçüler","Çizim","Fiyat ve teklif"].map((label, step) => <button type="button" key={label} aria-current={studioStep === step ? "step" : undefined} disabled={step > studioStep + 1} onClick={() => goToStudioStep(step)}><span>{step + 1}</span>{label}</button>)}</nav>
                  <section id="studio-step-0" tabIndex={-1} className="ml-studio-step" aria-label="Müşteri" hidden={studioStep !== 0}>
                  <section className="ml-studio-choice" aria-label="Müşteri seçimi">
                    <h3>Müşteri seç veya kaydet</h3>
                    {studioSelectedCustomer || editingQuoteId ? <div className="ml-studio-selected">
                      <div><span>{studioSelectedCustomer?"✓ Seçilen müşteri":"Kayıtlı teklif müşterisi"}</span><strong>{customerName}</strong>{customerPhone&&<small>{formatPhoneDisplay(customerPhone)||customerPhone}</small>}</div>
                      {!editingQuoteId&&<button type="button" className="cf-ghost" onClick={changeStudioCustomer}>Müşteriyi değiştir</button>}
                    </div> : <>
                      <div className="ml-studio-options">
                        <button type="button" aria-pressed={studioCustomerMode==="select"&&customers.length>0} onClick={()=>{setStudioCustomerMode("select");setStudioCustomerError("");}}>Kayıtlı müşteri seç</button>
                        <button id="studio-customer-new" type="button" aria-pressed={studioCustomerMode==="new"||!customers.length} onClick={()=>{setStudioCustomerMode("new");setStudioCustomerError("");}}>+ Yeni müşteri</button>
                      </div>
                      {studioCustomerMode==="select"&&customers.length>0&&<>
                        <label htmlFor="studio-customer-search">Müşteri ara</label>
                        <input id="studio-customer-search" aria-invalid={Boolean(quoteError("customerName"))} value={studioCustomerQuery} onChange={e=>setStudioCustomerQuery(e.target.value)} placeholder="Ad veya telefon" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"/>
                        <div className="ml-studio-customer-results" aria-label="Kayıtlı müşteriler">
                          {matchingCustomers.slice(0,30).map(c=><button type="button" key={c.id} onClick={()=>selectStudioCustomer(c)}><strong>{c.name}</strong><small>{formatPhoneDisplay(c.phone)||c.phone||"Telefon yok"}</small></button>)}
                          {!matchingCustomers.length&&<p>Sonuç yok. Yeni müşteri ekleyebilirsiniz.</p>}
                          {matchingCustomers.length>30&&<p>Daha fazla kayıt için arama yapın.</p>}
                        </div>
                        {quoteFieldError("customerName")}
                      </>}
                    </>}
                    {(studioSelectedCustomer||editingQuoteId||studioCustomerMode==="new"||!customers.length) && <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div><label htmlFor="quote-field-customerName" className="block text-xs mb-1">Müşteri / firma adı *</label>
                        <input type="text" {...quoteFieldProps("customerName",true)} value={customerName} readOnly={!!studioSelectedCustomer||!!editingQuoteId} onChange={e=>{setCustomerName(e.target.value);setSelectedArchiveCustomer(null);setStudioCustomerError("");}} placeholder="Müşteri adı" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"/>
                        {quoteFieldError("customerName")}
                      </div>
                      <div><label htmlFor="quote-field-customerPhone" className="block text-xs mb-1">Telefon (isteğe bağlı)</label>
                        <input type="text" {...quoteFieldProps("customerPhone")} value={customerPhone} onChange={e=>{setCustomerPhone(e.target.value);setStudioCustomerError("");}} onBlur={()=>setCustomerPhone(prev=>persistPhone(prev)||prev)} placeholder="+90 500 000 00 00" inputMode="tel" autoComplete="tel" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"/>
                        {quoteFieldError("customerPhone")}
                      </div>
                      <div><label className="block text-xs mb-1">Şantiye / teslimat adresi (isteğe bağlı)</label>
                        <input type="text" aria-label="Şantiye / Teslimat Adresi" value={customerAddress} onChange={e=>setCustomerAddress(e.target.value)} placeholder="İlçe / İl / Şantiye" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"/>
                        {studioSelectedCustomer?.addresses?.length>0&&!customerAddress&&<div className="flex flex-wrap gap-1 mt-1">{studioSelectedCustomer.addresses.map((addr,i)=><button key={i} type="button" className="cf-ghost" onClick={()=>setCustomerAddress(addr)}>Eski adres: {addr}</button>)}</div>}
                      </div>
                      {!studioSelectedCustomer&&!editingQuoteId&&<div className="sm:col-span-3">{studioCustomerError&&<p role="alert" className="ml-field-error">{studioCustomerError}</p>}<button className="cf-primary w-full" type="button" onClick={createStudioCustomer}>Müşteriyi kaydet ve seç</button></div>}
                    </div>}
                  </section>
                  </section>
                  <section id="studio-step-1" tabIndex={-1} className="ml-studio-step" aria-label="Proje" hidden={studioStep !== 1}>
                  <h3 className="ml-wizard-title">{editingQuoteId?"Proje bilgileri":"Yeni proje"}</h3>
                  {!editingQuoteId && studioSelectedCustomer && (() => {
                    const projects = quotes.filter(q => customerNameKey(q.customerName) === customerNameKey(studioSelectedCustomer.name) && (!q.customerPhone || !studioSelectedCustomer.phone || persistPhone(q.customerPhone) === persistPhone(studioSelectedCustomer.phone)));
                    return projects.length>0 && <details className="ml-disclosure"><summary>Kayıtlı proje seç ({projects.length})</summary><div className="ml-studio-customer-results">{projects.map(q=><button type="button" key={q.id} onClick={()=>loadQuoteIntoStudio(q,false,1)}><strong>{q.projectTitle || q.orderCode}</strong><small>{q.orderCode} · {QUOTE_STATUS_LABELS[q.status] || q.status}</small></button>)}</div></details>;
                  })()}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="quote-field-orderCode" className="block text-[11px] text-slate-400 mb-1">Sipariş Kodu *</label>
                      <input
                        type="text"
                        {...quoteFieldProps("orderCode", true)}
                          value={orderCode}
                        readOnly={Boolean(editingQuoteId)}
                        onChange={(e) => {setOrderCodeAutomatic(false);setOrderCode(e.target.value);}}
                        className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs font-bold text-white focus:border-amber-500 focus:outline-none"
                      />
                        {quoteFieldError("orderCode")}
                    </div>
                    <div>
                      <label htmlFor="quote-field-projectTitle" className="block text-[11px] text-slate-400 mb-1">Proje Adı</label>
                      <input
                        type="text" {...quoteFieldProps("projectTitle",!editingQuoteId)} placeholder="Proje adı"
                        value={projectTitle}
                        onChange={(e) => setProjectTitle(e.target.value)}
                        className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                      />
                      {quoteFieldError("projectTitle")}
                    </div>
                  </div>


                  <IOSSwitch checked={vatIncluded} onChange={setVatIncluded} label={`Proje tutarına KDV ekle (%${studioVatRate})`} />
                  </section>
                  <section id="studio-step-2" tabIndex={-1} className="ml-studio-step" aria-label="Özellikler" hidden={studioStep !== 2}>
                    <h3 className="ml-wizard-title">Sistem özellikleri</h3>
                  {/* Cam Balkon Kategori Hapları */}
                  <div className="flex flex-wrap gap-1.5">
                    {SYSTEM_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setSelectedCategory(cat);
                          const firstInCat = SYSTEM_SERIES.find((s) => s.category === cat);
                          if (firstInCat) handleSelectSeries(firstInCat.id);
                        }}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                          selectedCategory === cat
                            ? "bg-amber-500/15 border-amber-400 text-amber-300"
                            : "bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                    <div className="grid grid-cols-1 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Sistem / Profil Serisi
                        </label>
                        <select
                          aria-label="Sistem / Profil Serisi" value={selectedSeriesId}
                          onChange={(e) => handleSelectSeries(e.target.value)}
                          className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
                        >
                          {SYSTEM_SERIES.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Cam Tipi</label>
                        <select
                          aria-label="Cam Tipi" value={glassType}
                          onChange={(e) => setGlassType(e.target.value)}
                          className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
                        >
                          {GLASS_OPTIONS.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Cam Rengi</label>
                        <select
                          aria-label="Cam Rengi" value={glassColor}
                          onChange={(e) => setGlassColor(e.target.value)}
                          className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
                        >
                          {GLASS_COLORS.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                        {glassType.includes("+") && ["Şeffaf","Füme","Şeffaf+Füme","Füme+Şeffaf","Füme+Füme"].includes(glassColor) && <div className="grid grid-cols-2 gap-2 mt-2">{[0,1].map(index=>{
                          const layers=glassColor.includes("+")?glassColor.split("+"):[glassColor,glassColor];
                          return <label key={index} className="text-[11px] text-slate-400">{index+1}. cam rengi<select aria-label={`${index+1}. cam rengi`} className="block w-full min-h-[44px] rounded-lg bg-slate-900 border border-slate-800 px-2 text-xs text-white" value={layers[index]} onChange={e=>{const next=[...layers];next[index]=e.target.value;setGlassColor(next[0]==="Şeffaf"&&next[1]==="Şeffaf"?"Şeffaf":next.join("+"));}}><option>Şeffaf</option><option>Füme</option></select></label>;
                        })}</div>}
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Alüminyum Profil Rengi
                        </label>
                        <select
                          aria-label="Alüminyum Rengi" value={aluminumColor}
                          onChange={(e) => setAluminumColor(e.target.value)}
                          className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
                        >
                          {ALUMINUM_COLORS.map((col) => (
                            <option key={col.id} value={col.id}>
                              {col.id}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <IOSSwitch checked={motorized} onChange={setMotorized} label="Motorlu / Kumandalı Sistem" />

                  </section>
                  <section id="studio-step-3" tabIndex={-1} className="ml-studio-step" aria-label="Ölçüler" hidden={studioStep !== 3}>
                  <h3 className="ml-wizard-title">Cephe ölçüleri</h3>
                  <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Cephe / Bölüm Adı
                        </label>
                        <input
                          type="text"
                          aria-label="Cephe / Bölüm Adı" value={facadeName}
                          onChange={(e) => setFacadeName(e.target.value)}
                          className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
                        />
                      </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
                      <div>
                        <label htmlFor="quote-field-widthCm" className="block text-[11px] text-slate-400 mb-1">Genişlik (mm) *</label>
                        <NumericInput
                          live
                          {...quoteFieldProps("widthCm", true)}
                          value={Number(widthCm) * 10}
                          onChange={(value) => setWidthCm(value / 10)}
                          className="w-full rounded-xl bg-slate-900 border border-slate-800 px-2.5 py-2 text-xs font-bold text-white"
                        />
                        {quoteFieldError("widthCm")}
                      </div>
                      <div>
                        <label htmlFor="quote-field-heightCm" className="block text-[11px] text-slate-400 mb-1">
                          Yükseklik (mm) *
                        </label>
                        <NumericInput
                          live
                          {...quoteFieldProps("heightCm", true)}
                          value={Number(heightCm) * 10}
                          onChange={(value) => setHeightCm(value / 10)}
                          className="w-full rounded-xl bg-slate-900 border border-slate-800 px-2.5 py-2 text-xs font-bold text-white"
                        />
                        {quoteFieldError("heightCm")}
                      </div>
                      <div>
                        <label htmlFor="quote-field-panels" className="block text-[11px] text-slate-400 mb-1">
                          {panelFieldLabel(activeSeriesObj.mechType)} *
                        </label>
                        <NumericInput
                          min="1"
                          max="14"
                          live
                          {...quoteFieldProps("panels", true)}
                          value={panels}
                          onChange={setPanels}
                          className="w-full rounded-xl bg-slate-900 border border-slate-800 px-2.5 py-2 text-xs font-bold text-white"
                        />
                        {quoteFieldError("panels")}
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Köşe Dönüş Açısı
                        </label>
                        <select
                          aria-label="Köşe Dönüş Açısı" value={angleDeg}
                          onChange={(e) => setAngleDeg(Number(e.target.value))}
                          className="w-full rounded-xl bg-slate-900 border border-slate-800 px-2 py-2 text-xs text-white"
                        >
                          {ANGLE_OPTIONS.map((a) => (
                            <option key={a.value} value={a.value}>
                              {a.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div><label className="block text-[11px] text-slate-400 mb-1">{openingFieldLabel(activeSeriesObj.mechType)}</label><select aria-label={openingFieldLabel(activeSeriesObj.mechType)} value={normalizeOpeningDirection(activeSeriesObj.mechType, openingDirection)} onChange={e=>setOpeningDirection(e.target.value)} className="w-full rounded-xl bg-slate-900 border border-slate-800 px-2 py-2 text-xs text-white">{openingOptions(activeSeriesObj.mechType).map((option) => <option key={option}>{option}</option>)}</select></div>
                      <div>
                        <label htmlFor="quote-field-quantity" className="block text-[11px] text-slate-400 mb-1">Adet *</label>
                        <NumericInput
                          min="1"
                          live
                          {...quoteFieldProps("quantity", true)}
                          value={quantity}
                          onChange={setQuantity}
                          className="w-full rounded-xl bg-slate-900 border border-slate-800 px-2.5 py-2 text-xs font-bold text-amber-300"
                        />
                        {quoteFieldError("quantity")}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                      <span className="text-xs text-slate-300">
                        Bu ölçü: <strong>{currentDraftItem.areaM2.toFixed(2)} m²</strong>
                      </span>
                      <button
                        type="button"
                        onClick={addCurrentFacadeToBasket}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-amber-300 transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {editingItemId ? "Ölçüyü güncelle" : "Ölçü ekle"}
                      </button>
                    </div>
                  </div>

                  {/* SEPETTEKİ ÇOKLU CEPHE KALEMLERİ */}
                  {basketItems.length > 0 && (
                    <div className="bg-slate-950/80 border border-amber-500/30 rounded-2xl p-3.5 space-y-2">
                      <div className="text-[11px] font-bold text-amber-400 uppercase">
                        Ölçü listesi ({basketItems.length})
                      </div>
                      {effectiveItems.map((it, idx) => {
                        const rowM2 = (it.widthCm * it.heightCm * it.quantity) / 10000;
                        return (
                          <div
                            key={it.id}
                            id={`quote-row-${it.id}`} tabIndex={-1}
                            aria-invalid={quoteIssues.some(issue => issue.rowId === it.id)}
                            className="ml-quote-row flex flex-wrap items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs"
                          >
                            <div>
                              <div className="font-bold text-white">
                                {idx + 1}. {it.facadeName} — {it.seriesName}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {Number(it.widthCm) * 10}×{Number(it.heightCm) * 10} mm ({it.panels} Cam) • {it.aluminumColor} •{" "}
                                {rowM2.toFixed(2)} m²
                              </div>
                            </div>
                            <div className="flex items-center gap-3">

                              <button type="button" data-quote-row-edit onClick={() => { if (editingItemId && editingItemId !== it.id) setBasketItems(prev => prev.map(row => row.id === editingItemId ? { ...currentDraftItem, id: row.id } : row)); setEditingItemId(it.id); setFacadeName(it.facadeName); setSelectedCategory(SYSTEM_SERIES.find(series => series.id === it.seriesId)?.category || selectedCategory); setSelectedSeriesId(it.seriesId); setWidthCm(it.widthCm); setHeightCm(it.heightCm); setPanels(it.panels); setAngleDeg(it.angleDeg||0); setQuantity(it.quantity); setGlassType(it.glassType); setGlassColor(it.glassColor); setAluminumColor(it.aluminumColor); setMotorized(!!it.motorized); setCustomUnitPrice(it.unitPrice); setGlassReferenceId(it.glassReferenceId || ""); setOpeningDirection(normalizeOpeningDirection(it.mechType, it.openingDirection)); }} className="text-sky-300 hover:text-white p-1">Düzenle</button>
                              <button
                                type="button"
                                onClick={() => setConfirmDialog({
                                  title: "Teklif Kalemini Sil",
                                  message: `${it.facadeName} (${Number(it.widthCm) * 10}×${Number(it.heightCm) * 10} mm) kalemi teklif sepetinden silinsin mi?`,
                                  confirmLabel: "Evet, Kalemi Sil",
                                  onConfirm: () => { setBasketItems(prev => prev.filter(x => x.id !== it.id)); if (editingItemId === it.id) setEditingItemId(null); if (basketItems.length === 1) { setWidthCm(0); setHeightCm(0); } },
                                })}
                                className="text-rose-400 hover:text-rose-300 p-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {quoteIssues.filter(issue => issue.rowId === it.id).map((issue, index) => <p className="ml-field-error w-full" key={index}>{issue.message}</p>)}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  </section>

                  <section id="studio-step-4" tabIndex={-1} className="ml-studio-step" aria-label="Çizim" hidden={studioStep !== 4}>
                    <h3 className="ml-wizard-title">Çizim ve düzenle</h3>
                    <GlassMeasurementGuide compact items={effectiveItems} allowanceMm={workshopSettings.cutAllowanceMm} />
                    {(!basketItems.length||editingItemId) && ["giosafe-giyotin","alya-katlanir","slide-leon-surme"].includes(activeSeriesObj.id) && <details className="ml-disclosure ml-measure-review" aria-label="Belge ölçü referansı">
                      <summary>Belge referansı (isteğe bağlı)</summary>
                      <details className="ml-measure-profiles"><summary>ⓘ Örnek ölçüler ve referans bilgisi</summary><p>3000 × 2500, 3250 × 2200, 2800 × 2300 mm; {activeSeriesObj.id==="alya-katlanir"?"5 cam, 4+22+4, sola toplanır":activeSeriesObj.id==="slide-leon-surme"?"3 cam, 4+12+4, çift yönlü kayar":"3 cam, 4+12+4, yukarı açılır; ayrıca 3250 × 2500, 3500 × 2800, 2800 × 2301 (Füme+Şeffaf) ve 3127 × 2537 mm"}; Şeffaf+Füme, Antrasit Gri, düz cephe. Gio-Safe için yedi Winnice örneğine göre ön hesap vardır; farklı ebatlarda gerçek kesim teyidi gerekir. Slide Leon fiyat ve maliyet başlangıç değerleri test örneğinden türetilmiş tahmindir.</p><p>Seçilmediğinde tahmin gösterilir; Gio-Safe uygun yapılandırmada Winnice örneklerine dayalıdır. Üretim onayı ayrıca gerekir.</p></details>
                      {referenceMatch ? <label><input type="checkbox" checked={glassReferenceId === referenceMatch.id} onChange={e => setGlassReferenceId(e.target.checked ? referenceMatch.id : "")} /> {documentReferenceNote(currentDraftItem)} Aynı yapılandırmayı kontrol ettim; belge ölçülerini kullan.</label> : <small>Belge eşleşmesi yok.</small>}

                    </details>}


                  </section>
                  <section id="studio-step-5" tabIndex={-1} className="ml-studio-step" aria-label="Fiyat ve teklif" hidden={studioStep !== 5}>
                  <section className="ml-studio-choice" aria-label="Satış fiyatı ve kâr seçimi">
                    <h3>Satış fiyatı ve kâr</h3>
                    <div className="ml-studio-options ml-studio-price-modes">
                      <button type="button" aria-pressed={priceMode==="unit"} onClick={()=>setPriceMode("unit")}>Birim fiyat</button>
                      <button type="button" aria-pressed={priceMode==="percent"} disabled={studioCostSummary.materialMissing} onClick={()=>setPriceMode("percent")}>Kâr oranı (%)</button>
                      <button type="button" aria-pressed={priceMode==="target"} disabled={studioCostSummary.materialMissing} onClick={()=>setPriceMode("target")}>Hedef kâr (₺)</button>
                    </div>
                    {priceMode==="unit"?<>
                      {effectiveItems.map(item=><label key={item.id} className="block text-xs">{effectiveItems.length>1?`${item.facadeName} · `:""}m² satış fiyatı (₺)
                        <NumericInput {...(item.id===editingItemId||!basketItems.length?quoteFieldProps("unitPrice",true):{id:`quote-price-${item.id}`})} aria-label={effectiveItems.length>1?`${item.facadeName} m² satış fiyatı (₺)`:"m² satış fiyatı (₺)"} min="0" step="0.01" value={item.id===editingItemId||!basketItems.length?customUnitPrice:item.unitPrice} aria-invalid={quoteItemFieldErrors(item).some(err=>err.field==="unitPrice")} live fallback={null} onChange={v=>setStudioItemPrice(item.id,v)} className="block w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs font-bold text-white"/>
                        {(item.id===editingItemId||!basketItems.length)&&quoteFieldError("unitPrice")}
                      </label>)}
                      <div><small>Satış tarifesi</small><div className="ml-studio-options ml-studio-tiers">{(["dealer","knockdown","retail"] as ProfitTier[]).map(tier=><button type="button" key={tier} onClick={()=>applyStudioTier(tier)} disabled={studioCostSummary.materialMissing} aria-pressed={profitTier===tier}>{tier==="dealer"?"Bayi":tier==="knockdown"?"Demonte":"Perakende"} %{profitPctForTier(workshopSettings,tier)}</button>)}</div></div>
                    </>:<>
                      {priceMode==="percent"?<label className="block text-xs">Hedef kâr oranı (%) <NumericInput min="0" value={targetProfitPct} onChange={setTargetProfitPct} live className="block w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white"/></label>:<label className="block text-xs">Hedef tahmini kâr ₺ <NumericInput min="0" value={targetProfit} onChange={setTargetProfit} live className="block w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-white"/></label>}
                      <button type="button" onClick={applyTargetProfit} disabled={studioCostSummary.materialMissing} className="cf-primary w-full">Hedefi Fiyata Uygula</button>
                      {targetShortfall&&<p role="alert" className="ml-field-error">Hedefe ulaşılmadı; fiyatı yeniden uygulayın veya birim fiyat moduna geçin.</p>}
                      <details className="ml-disclosure"><summary>ⓘ Hedef kâr nasıl hesaplanır?</summary><p>Hedef oran maliyet üzerinden hesaplanır; iskonto sonrası ve KDV hariç hedefe uygulanır. Gerçek kâr ancak gerçekleşen tüm giderlerle belirlenebilir. Birim fiyatlar kuruşa yuvarlanır.</p></details>
                    </>}
                    <div className="ml-studio-material-entry">
                      {hasGioSafe&&<GioSafeProcurementFields items={effectiveItems} catalog={currentGioSafeCatalog} value={procurement} onChange={value=>{setProcurement(value);setSaleOnlyCostGeometry("");}}/>}
                      <label className="block text-xs">Malzeme maliyeti (₺) <span className="ml-cost-source">{studioCostSummary.materialOverride!==null&&!invalidMaterialOverride?"Girilen / aktarılan":studioCostSummary.catalogMaterial?"Katalog · tahmini":studioCostSummary.materialMissing?"Maliyet eksik":"Eski tahmini tarife"}</span>
                        <NumericInput id="studio-material-total" aria-label="Doğrulanmış malzeme toplamı, fire dahil (₺)" value={materialCostOverride} onChange={value => {setMaterialCostOverride(value); setMaterialOverrideGeometry(currentMaterialGeometry);}} fallback={null} live min="0.01" step="0.01" placeholder={studioCostSummary.costValid?formatMoney(studioCostSummary.material):"Gerçek malzeme toplamı"} aria-invalid={invalidMaterialOverride || undefined} className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white" />
                      </label>
                      <small>KDV hariç; seçilen motor/kumanda, aksesuar, fire ve varsa alış vadesi dahil gerçek toplamı biliyorsanız girin.</small>
                      {studioCostSummary.fromSavedEstimate&&studioCostSummary.materialOverride===null&&<div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs">Kayıtlı maliyet korunuyor.</span>
                        <button type="button" className="cf-ghost" onClick={()=>{setRefreshCostEstimate(true);if(!activeProcurement&&hasGioSafe)setProcurement(DEFAULT_GIOSAFE_PROCUREMENT);setMaterialCostOverride(null);setMaterialOverrideGeometry("");}}>Güncel katalogla hesapla</button>
                      </div>}
                      {materialCostOverride!==null&&<button type="button" className="cf-ghost" onClick={()=>{setMaterialCostOverride(null);setMaterialOverrideGeometry("");}}>Otomatik maliyete dön</button>}
                      {invalidMaterialOverride && <div><p role="alert" className="text-xs text-rose-300">Ölçü veya ürün değişti; malzeme toplamını tekrar teyit edin ya da alanı boşaltın.</p>{Number.isFinite(materialCostOverride) && Number(materialCostOverride)>0 && <button type="button" className="cf-ghost" onClick={()=>setMaterialOverrideGeometry(currentMaterialGeometry)}>Yeni ölçüler için aynı tutarı açıkça onayla</button>}</div>}
                    </div>
                    {studioCostSummary.catalogMaterial&&<div className="rounded-xl border border-slate-700 p-3 text-xs space-y-1" role="status">
                      <strong>Katalogdan otomatik malzeme tahmini (KDV hariç)</strong>
                      <p>Cam {formatMoney(studioCostSummary.catalogMaterial.glass)} · Profil {formatMoney(studioCostSummary.catalogMaterial.aluminum)} · Fire {formatMoney(studioCostSummary.catalogMaterial.scrap)} · Aksesuar {formatMoney(studioCostSummary.catalogMaterial.accessories)}{studioCostSummary.catalogMaterial.motor!==undefined&&<> · Motor {formatMoney(studioCostSummary.catalogMaterial.motor)} · Kumanda {formatMoney(studioCostSummary.catalogMaterial.remote)}</>}</p>
                      {studioCostSummary.catalogMaterial.fullStockTotal!==undefined&&<details className="ml-disclosure"><summary>Tam boy alım maliyeti (alternatif)</summary><p>Net malzeme alım ihtiyacı: {formatMoney(studioCostSummary.catalogMaterial.fullStockTotal)} · Alüminyum yaklaşık {Number(studioCostSummary.catalogMaterial.purchasedKg).toLocaleString("tr-TR",{maximumFractionDigits:2})} kg. Kalan kullanılabilir profiller kâr maliyetine ikinci kez eklenmez.</p></details>}
                      <p>{studioCostSummary.catalogMaterial.accessoryBasis==="catalog-rows"?"Aksesuar: örnek takım ve fitil-contaların katalog fiyatları, proje ölçüsü ve adedine göre tahmin edildi. ":"Aksesuar: eksik katalog kalemlerinde geçmiş tek sistem bütçesi × sistem adedi. "}{studioCostSummary.catalogMaterial.accessoryBasis!=="catalog-rows"&&!studioCostSummary.fromSavedEstimate&&currentGioSafeCatalog?.accessoryMotorAllowance&&autoGioSafe?.plan?formatMoney(currentGioSafeCatalog.accessoryMotorAllowance.netPerSystem)+" / sistem × "+autoGioSafe.plan.systems+" · "+currentGioSafeCatalog.accessoryMotorAllowance.sourceDate+". ":""}{studioCostSummary.catalogMaterial.extrapolated?"Örnek ölçü aralığı dışında: yalnız maliyet tahmini. ":""}{studioCostSummary.catalogMaterial.usedReverseGlassRate?"Aynı iki cam katmanının ters sıra fiyatı maliyet için yaklaşık kullanıldı. ":""}{studioCostSummary.catalogMaterial.usedFinishProxy?"Seçilen yüzeyin kg tarifesi yaklaşık kullanıldı; profil kodu eşdeğeri değildir. ":""}{studioCostSummary.catalogMaterial.procurementTermMonths===12?"12 ay vadeli alış, profil/fire/aksesuar +%21. ":""}Üretim ölçüsü veya sipariş değildir.</p>
                    </div>}
                    {studioCostSummary.materialMissing&&<div className="rounded-xl border border-amber-500/40 p-3 text-xs space-y-2" role="status">
                      <strong>Malzeme maliyeti hesaplanamadı.</strong>
                      <p>{autoGioSafe?.reason==="glass"?"Cam katmanı için katalogda uygun fiyat yok.":autoGioSafe?.reason==="aluminum"?"Uygun profil kg tarifesi yok.":autoGioSafe?.reason==="accessories"?"Aksesuar bütçesi eksik.":autoGioSafe?.reason==="equipment"||currentGioSafeCatalog&&!activeProcurement?"Motor/kumanda seçimini ve katalog fiyatını doğrulayın.":(!currentGioSafeCatalog&&isSupabaseConfigured)||autoGioSafe?.reason==="catalog"?"Fiyat kataloğu yükleniyor veya erişilemiyor.":"Geometri veya sistem bileşimi maliyet tahminine uygun değil."} Gerçek toplamı girin; kâr tahmini bilinmeyen maliyetten hesaplanmaz.</p>
                      <label className="flex gap-2 items-center min-h-[44px]"><input type="checkbox" checked={saleOnlyCostAllowed} disabled={priceMode!=="unit"||invalidMaterialOverride} onChange={e=>setSaleOnlyCostGeometry(e.target.checked?currentMaterialGeometry:"")}/>Yalnız satış fiyatıyla ilerle (maliyet ve kâr kaydedilmez)</label>
                    </div>}
                    {studioStep===5&&<GioSafeCostCalculator key={catalogKey||"no-catalog-session"} items={effectiveItems} workshop={workshopSettings} catalog={currentGioSafeCatalog} procurement={activeProcurement} onUseMaterialCost={total=>{setMaterialCostOverride(total);setMaterialOverrideGeometry(currentMaterialGeometry);showToast("Malzeme tahmini aktarıldı.");}}/>}
                    <div className="ml-studio-price-metrics" aria-label="Teklif kâr tahmini">
                      <div><small>Satış (KDV hariç)</small><strong>{formatMoney(studioCostSummary.netSales)}</strong></div>
                      <div><small>Toplam maliyet (tahmini)</small><strong>{studioCostSummary.costValid?formatMoney(studioCostSummary.totalCost):"Hesaplanamadı"}</strong></div>
                      <div><small>Tahmini kâr</small><strong>{studioCostSummary.costValid?formatMoney(studioCostSummary.profit):"Hesaplanamadı"}</strong></div>
                      <div><small>Kâr oranı (maliyete göre)</small><strong>{studioCostSummary.costValid&&studioCostSummary.totalCost>0?`%${(studioCostSummary.profit/studioCostSummary.totalCost*100).toLocaleString("tr-TR",{maximumFractionDigits:1,minimumFractionDigits:1})}`:"—"}</strong></div>
                      <div><small>Kâr marjı (satışa göre)</small><strong>{Number.isFinite(studioCostSummary.marginPct)?`%${studioCostSummary.marginPct.toLocaleString("tr-TR",{maximumFractionDigits:1,minimumFractionDigits:1})}`:"—"}</strong></div>
                      <div><small>Toplam alan</small><strong>{financialSummary.totalArea.toLocaleString("tr-TR",{maximumFractionDigits:2})} m²</strong></div>
                    </div><small>Kâr ve maliyet · KDV hariç</small>
                  </section>
                  <details id="studio-cost-details" className="ml-disclosure"><summary>İç maliyet, ekip ve kâr analizi</summary>
                  <div className="bg-slate-900 border border-amber-500/25 rounded-2xl p-4 space-y-3"><div className="flex items-center justify-between"><h3 className="text-sm font-extrabold text-amber-400">Şantiye ve işçilik</h3><button onClick={()=>setSiteMode(!siteMode)} aria-pressed={siteMode} type="button" className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-sky-300">{siteMode?"Şantiye Hızlı Mod: Açık":"Standart Görünüm / Şantiye Hızlı Mod"}</button></div><label className="block text-xs text-slate-300">İşçilik türü<select className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2" value={laborKind} onChange={e=>setQuoteLaborKind(e.target.value as LaborKind)}><option value="install">Montajlı</option><option value="knockdown">Demonte / montajsız</option></select></label><div className="grid grid-cols-2 md:grid-cols-5 gap-2"><label className="text-[11px] text-slate-400">Montaj Şehri<select value={siteCity} onChange={e=>{setSiteCity(e.target.value);const c=(firmSettings.cityTariffs||[]).find(x=>x.city===e.target.value);if(c){setTravelCost(Number(c.travel)||0);if(c.unitPrice>0)setCustomUnitPrice(Number(c.unitPrice));}}} className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-800 px-2 py-2 text-xs text-white">{(firmSettings.cityTariffs||[]).map(c=><option key={c.city}>{c.city}</option>)}</select></label><label className="text-[11px] text-slate-400">Yol / Nakliye ₺<NumericInput min="0" value={travelCost} onChange={setTravelCost} className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-800 px-2 py-2 text-xs text-white"/></label><label className="text-[11px] text-slate-400">Eleman Sayısı<NumericInput min={laborKind==="knockdown"?0:1} step="1" value={teamSize} onChange={setTeamSize} className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-800 px-2 py-2 text-xs text-white"/></label><label className="text-[11px] text-slate-400">Saha Süresi (Gün)<NumericInput min={laborKind==="knockdown"?0:1} value={workDays} onChange={setWorkDays} className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-800 px-2 py-2 text-xs text-white"/></label><div className="text-[11px] text-slate-400">Hesaplanan işçilik <div className="mt-2 text-sm font-bold text-sky-300">{studioCostSummary.costValid ? "₺"+studioCostSummary.team.toLocaleString("tr-TR") : "Hesaplanamadı"}</div></div></div></div>
                  <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-2" aria-label="Maliyet varsayımı">
                    <h3 className="text-sm font-bold text-white">Malzeme maliyeti (KDV hariç)</h3>
                    {!siteMode && <p className="text-xs text-slate-400">Varsayılan model; seri, cam, motor, profil farkı ve fire için yaklaşık tarife kullanır. Gerçek alış fiyatı değildir. Seri baz tutarınız zaten bu kalemleri içeriyorsa, toplam malzeme tutarını elle girin.</p>}
                    {laborKind === "knockdown" && workshopSettings.knockdownLaborPerM2 === 0 && workshopSettings.knockdownLaborPerMtul === 0 && <p className="text-xs text-amber-300" role="status">Demonte işçilik tarifesi sıfır. Atölye ayarlarından gerçek maliyeti doğrulayın.</p>}
                    <p className="text-xs text-slate-400">{laborKind === "knockdown" ? "Demonte atölye işçiliği ve varsa saha ekip gideri ayrı toplanır. Yol ayrıca eklenir." : "İşçilik: girilen ekip tutarı ile montaj tarifesinden yüksek olanı kullanılır; ikisi tekrar toplanmaz. Yol ayrıca eklenir."}</p>
                    {studioCostSummary.fromSavedEstimate ? <p className="text-xs text-slate-400">Kayıtlı maliyet tahmini korunuyor.</p> : <p className="text-xs text-slate-400">{studioCostSummary.materialMissing?"Maliyet ve kâr tahmini kaydedilmez.":editingQuoteId ? "Bu maliyet güncel girdilerden tahmin edilmektedir. Kaydettiğinizde teklif revizyonuna işlenir." : "Maliyet tahmini teklif kaydına işlenir; sonraki tarife değişiklikleri eski teklifi değiştirmez."}</p>}
                  </section>
                  {(() => {
                    const { travel: yol, team: ekip, field: sahaToplam, material: malzeme, totalCost: toplamIcMaliyet, netSales: satisTutari, profit: netKar, vat: hesaplananKdv, customerTotal: musteriTutari } = studioCostSummary;
                    const referencePlan=referenceMaterialPlan(effectiveItems,{kerfMm:workshopSettings.sawKerfMm,trimTotalMm:workshopSettings.profileTrimTotalMm??20,maxScrapLengthMm:workshopSettings.maxScrapLengthMm});
                    const glassFeatures=new Set(effectiveItems.map(documentReferenceGlassFeature)); const glassColors=new Set(effectiveItems.map(item=>item.glassColor)); const glassRate=glassFeatures.size===1&&glassColors.size===1?matchSupplierPrice(glassPrices, String([...glassColors][0]), [...glassFeatures][0])?.pricePerM2:undefined;
                    const tl = (value) => Number(value).toLocaleString("tr-TR", { maximumFractionDigits: 0 });
                    return <section className="bg-slate-900/80 border border-sky-500/20 rounded-2xl px-4 py-3 space-y-1.5" aria-label="Mali Özet">
                      <h3 className="text-xs font-extrabold text-sky-300">Mali Özet · Genel tahmin (KDV hariç)</h3>
                      <p className="text-[11px] text-slate-300">İşçilik ve yol toplamı: {studioCostSummary.costValid ? `₺${tl(yol)} + ₺${tl(ekip)} = ₺${tl(sahaToplam)}` : "Hesaplanamadı"}</p>
                      <p className="text-[11px] text-slate-300">Toplam iç maliyet: {studioCostSummary.costValid ? `₺${tl(malzeme)} (malzeme${studioCostSummary.materialOverride === null ? " + fire" : ", girilen/aktarılan toplam"}) + ₺${tl(sahaToplam)} (işçilik/yol) = ₺${tl(toplamIcMaliyet)}` : "Geçerli maliyet gerekli"}</p>
                      <p className="text-[11px] text-slate-300">İskonto sonrası satış (KDV hariç): ₺{tl(satisTutari)}</p>
                      <p className="text-[11px] text-slate-300">Hesaplanan KDV: ₺{tl(hesaplananKdv)} • Müşteriye çıkan tutar: ₺{tl(musteriTutari)}</p>
                      <p className="text-[11px] font-bold text-slate-200">Tahmini kâr (KDV hariç): {studioCostSummary.costValid ? "₺"+tl(netKar) : "Hesaplanamadı"}</p>
                      {!siteMode && referencePlan && <ReferenceMaterialPanel key={`${orderCode}:${JSON.stringify(effectiveItems.map(i=>[i.widthCm,i.heightCm,i.quantity,i.glassReferenceId]))}`} plan={referencePlan} firm={{companyName:firmSettings.companyName,companyPhone:firmSettings.phone,contactName:firmSettings.ownerName,companyAddress:firmSettings.address,logoUrl:firmSettings.logoUrl,brandColor:firmSettings.brandColor}} code={orderCode} workshop={workshopSettings} netSales={satisTutari} suggestedGlass={glassRate} suggestedAluminum={firmSettings.aluminumKgPrice} onUseMaterialCost={total=>{setMaterialCostOverride(total);setMaterialOverrideGeometry(currentMaterialGeometry);showToast("Malzeme maliyeti teklife aktarıldı.");}} />}
                    </section>;
                  })()}
                  </details>
                  {/* GEÇERLİLİK SÜRESİ & KDV */}
                  <div className="space-y-3 bg-slate-950/60 border border-slate-800 rounded-2xl p-3.5">
                    <details className="ml-disclosure"><summary>Teklif şartları ve geçerlilik</summary>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <IOSSwitch
                        checked={showValidity}
                        onChange={setShowValidity}
                        label="Teklif Geçerlilik Süresi Yazsın"
                      />

                    </div>

                    {showValidity && (
                      <div className="flex flex-wrap gap-1.5">
                        {VALIDITY_PILLS.map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setValidityDays(d)}
                            className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                              validityDays === d
                                ? "bg-amber-500/20 border-amber-400 text-amber-300"
                                : "bg-slate-900 border-slate-800 text-slate-400"
                            }`}
                          >
                            {d} Gün
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 items-start">
                      <div className="min-w-0">
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Teklif Şartları
                        </label>
                        <textarea
                          rows={3}
                          aria-label="Teklif Şartları" value={quoteTerms}
                          onChange={(e) => setQuoteTerms(e.target.value)}
                          className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
                        />

                        {/(?:KDV\s*(?:DAH[İI]L|HAR[İI]Ç))/iu.test(normalizeQuoteTerms(quoteTerms)) && <p role="status" className="text-xs text-amber-300">Şart metninde ayrıca KDV ifadesi bulunuyor. Satış toplamıyla çelişmediğini kontrol edin.</p>}
                      </div>
                    </div>
                    </details>
                      <div>
                        <label htmlFor="quote-field-discountPercent" className="block text-[11px] text-slate-400 mb-1">İskonto (%)</label>
                        <input
                          type="number"
                          min="0"
                          max="60"
                          step="any"
                          {...quoteFieldProps("discountPercent")}
                          value={discountPercent}
                          onChange={(e) => setDiscountPercent(clampQuoteDiscount(e.target.value))}
                          className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs font-bold text-white"
                        />
                        {quoteFieldError("discountPercent")}
                      </div>
                  </div>

                  </section>
                  {/* FİNANSAL ÖZET & KAYDET / ONAYLA BUTONLARI */}
                  {studioStep===5 && <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 grid grid-cols-3 gap-3">
                    <div>
                      <div className="text-[10px] text-slate-400">Toplam Alan</div>
                      <div className="text-sm font-extrabold text-white">
                        {financialSummary.totalArea.toFixed(2)} m²
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Ara Toplam</div>
                      <div className="text-sm font-extrabold text-white">
                        ₺{financialSummary.subtotal.toLocaleString("tr-TR")}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Genel Toplam</div>
                      <div className="text-base font-black text-amber-400">
                        ₺{financialSummary.grandTotal.toLocaleString("tr-TR")}
                      </div>
                    </div>
                  </div>}

                  {quoteIssues.length > 0 && <div className="ml-validation-summary" role="alert">
                    <strong>{quoteIssues.length} alanı kontrol edin</strong>
                    <p>Kaydetmek veya devam etmek için işaretli alanları düzeltin.</p>
                    <ul>{quoteIssues.map((issue, index) => <li key={index}><button type="button" onClick={() => focusQuoteIssue(issue.target)}>{issue.message}</button></li>)}</ul>
                  </div>}

                  <div className="ml-step-actions ml-wizard-actions">
                    {studioStep > 0 && <button type="button" className="cf-ghost" onClick={() => goToStudioStep(studioStep-1)}>Geri</button>}
                    {studioStep===5&&<><button type="button" className="cf-ghost" aria-expanded={studioPreview} aria-controls="studio-live-preview" onClick={() => setStudioPreview(v => !v)}>{studioPreview?"Önizlemeyi gizle":"Teklifi gör"}</button><button type="button" className="cf-ghost" onClick={openCurrentInPdf}>PDF oluştur</button></>}
                    {studioStep < 5 ? <button type="button" className="cf-primary ml-step-next" onClick={() => goToStudioStep(studioStep+1)}>İleri</button> : <button type="button" className="cf-primary ml-step-next" onClick={saveQuote}><CheckCircle2 className="w-4 h-4" /> Teklifi Kaydet</button>}
                  </div>
                </div>

                {/* SAĞ PANEL: CANLI RENKLİ TEKLİF FORMU & ISO 128 CAD ÇİZİM ÖNİZLEMESİ */}
                <div id="studio-live-preview" className={"lg:col-span-6 space-y-4 sticky top-4 ml-studio-preview" + (studioPreview ? " is-open" : "")}>
                  <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-400">
                        Canlı Teklif Formu &amp; ISO 128 CAD Önizleme
                      </span>
                      <button
                        type="button"
                        onClick={openCurrentInPdf}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold transition shadow-lg shadow-amber-500/20"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        A4 PDF Aç / Yazdır
                      </button>
                    </div>

                    {/* Görsel 2 Formatında Renkli Kurumsal Önizleme Kartı */}
                    <div className="bg-white text-slate-900 rounded-xl p-4 shadow-inner space-y-3 text-xs relative overflow-hidden">
                      <FirmWatermark
                        logoUrl={brandLogo}
                        watermarkText={firmSettings.watermarkText || firmSettings.companyName}
                      />

                      {/* Üst Antet */}
                      <div className="relative z-10 flex justify-between items-start">
                        <div className="text-[10.5px] leading-snug">
                          <div className="font-black text-sm text-slate-900 uppercase">
                            {firmSettings.companyName}
                          </div>
                          <div className="text-slate-700 font-semibold">{formatPhoneDisplay(firmSettings.phone) || firmSettings.phone}</div>
                          <div className="text-slate-700 font-semibold uppercase">
                            {firmSettings.ownerName}
                          </div>
                        </div>

                        <div className="text-center">
                          <div className="font-black text-sm tracking-wide text-slate-900">
                            TEKLİF FORMU
                          </div>
                          <div className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded mt-0.5">
                            {orderCode}
                          </div>
                        </div>

                        <FirmLogo src={brandLogo} companyName={firmSettings.companyName} variant="preview" decorative />
                      </div>

                      {/* Renkli Proje Detay Tablosu */}
                      <div className="relative z-10 border border-slate-300 rounded overflow-hidden">
                        <div className="bg-slate-800 text-amber-300 text-center font-extrabold text-[10px] py-1 tracking-wider">
                          PROJE DETAY
                        </div>
                        <table className="w-full text-[10px] border-collapse">
                          <thead>
                            <tr className="bg-slate-100 border-b border-slate-300 text-slate-800">
                              <th className="py-1 px-2 text-left border-r border-slate-300">
                                SİSTEM ADI
                              </th>
                              <th className="py-1 px-2 text-center border-r border-slate-300 w-12">
                                ADET
                              </th>
                              <th className="py-1 px-2 text-right border-r border-slate-300 w-16">
                                ALAN
                              </th>
                              <th className="py-1 px-2 text-right w-24">TOPLAM</th>
                            </tr>
                          </thead>
                          <tbody>
                            {effectiveItems.map((it, idx) => {
                              const m2 = (it.widthCm * it.heightCm * it.quantity) / 10000;
                              const rowT = calcQuoteLineTotal(it,studioPricingPolicy);
                              return (
                                <tr
                                  key={it.id || idx}
                                  className="bg-amber-50/80 border-b border-slate-300"
                                >
                                  <td className="py-1.5 px-2 border-r border-slate-300">
                                    <div className="font-bold text-slate-900">
                                      {idx + 1}. {it.seriesName}
                                    </div>
                                    <div className="text-[9px] text-slate-600">
                                      * {it.glassColor} {it.glassShortLabel || it.glassType} • *{" "}
                                      {it.aluminumColor}
                                    </div>
                                  </td>
                                  <td className="py-1.5 px-2 text-center border-r border-slate-300 font-bold">
                                    {it.quantity}
                                  </td>
                                  <td className="py-1.5 px-2 text-right border-r border-slate-300 font-bold">
                                    {m2.toFixed(2)} m²
                                  </td>
                                  <td className="py-1.5 px-2 text-right font-extrabold text-slate-900">
                                    ₺{rowT.toLocaleString("tr-TR")}
                                  </td>
                                </tr>
                              );
                            })}
                            <tr className="bg-slate-900 text-white font-extrabold">
                              <td colSpan={2} className="py-1 px-2 text-right text-amber-300">
                                TOPLAM ALAN: {financialSummary.totalArea.toFixed(2)} m²
                              </td>
                              <td className="py-1 px-2 text-right text-[9.5px]">TOPLAM TUTAR</td>
                              <td className="py-1 px-2 text-right text-amber-400">
                                ₺{financialSummary.grandTotal.toLocaleString("tr-TR")}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      {/* ISO 128 & TS EN 12519 Canlı CAD Çizimi */}
                      <div className="relative z-10">
                        <ISOTechnicalCADDrawing items={effectiveItems} />
                      </div>
                    </div>
                  </div>

                </div>
              </div>
            )}

            {/* SEKME 2: PROVİZYONDA BEKLEYENLER */}
            {memberTab === "stats" && (
              <Suspense fallback={<div className="max-w-[720px] mx-auto px-3 py-10 text-sm">İstatistikler yükleniyor…</div>}>
                <StatsModule
                  quotes={quotes}
                  entries={allFinanceEntries}
                  glassOrders={glassOrders}
                  glassPrices={glassPrices}
                  glassPayments={glassPayments}
                  vatRate={Number(firmSettings.vatRate ?? 20)}
                  receivables={receivables.jobs.map((item) => ({ customerName: item.job.customerName, quoteCode: item.job.orderCode, remaining: item.remaining, date: item.job.date, deliveryDate: readQuoteDeliveryDate(quotes.find((quote) => String(quote.id) === String(item.job.id)) || {}) }))}
                  installments={activeFinanceInstallments}
                  formatMoney={formatMoney}
                />
              </Suspense>
            )}

            {memberTab === "calendar" && (
              <Suspense fallback={<div className="max-w-[720px] mx-auto px-3 py-10 text-sm">Takvim yükleniyor…</div>}>
                <CalendarModule
                  quotes={quotes}
                  glassOrders={glassOrders}
                  onOpenQuote={(quoteId) => {
                    const quote = quotes.find((row) => String(row.id) === String(quoteId));
                    if (!quote) return;
                    loadQuoteIntoStudio(quote);
                    requestMemberNavigation("studio");
                  }}
                  onOpenGlass={(orderId) => {
                    setGlassFocusOrderId(orderId);
                    requestMemberNavigation("glass");
                  }}
                  onSetQuoteDate={(quoteId, date) => {
                    setQuotes((prev) => prev.map((quote) => String(quote.id) === String(quoteId) ? withQuoteDeliveryDate(quote, date) : quote));
                    showToast("Teslim / montaj tarihi kaydedildi.");
                  }}
                  onSetGlassDate={(orderId, date) => {
                    setGlassOrders((prev) => prev.map((order) => order.id === orderId ? { ...order, deliveryDate: date, updatedAt: new Date().toISOString() } : order));
                    showToast("Cam teslim tarihi kaydedildi.");
                  }}
                />
              </Suspense>
            )}

            {memberTab === "glass" && (
              <Suspense fallback={<div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-10 text-sm text-slate-400">Cam siparişi yükleniyor…</div>}>
                <GlassOrderModule
                  key={catalogKey||"no-catalog-session"}
                  catalog={currentGioSafeCatalog}
                  companyName={firmSettings.companyName || "Cametrik"}
                  companyEmail={firmSettings.email || ""}
                  companyPhone={firmSettings.phone || ""}
                  contactName={firmSettings.ownerName || ""}
                  logoUrl={brandLogo}
                  brandColor={firmSettings.brandColor}
                  companyAddress={firmSettings.address || ""}
                  customers={customers}
                  quotes={quotes.map((quote) => { const totals = quoteTotalsOf(quote); return { ...quote, salePrice: totals.grandTotal, saleExVat: totals.grandTotal - totals.vatAmount }; })}
                  prices={glassPrices}
                  orders={glassOrders}
                  payments={glassPayments}
                  workshop={workshopSettings}
                  cloudHint={glassCloudSupported ? "Cam siparişleri bu firma için buluta da yazılır." : "Cam siparişleri bu cihazda saklanır. Bulut tabloları henüz yoksa yerel kayıtlar kullanılmaya devam eder."}
                  openOrderId={glassFocusOrderId}
                  onOpenOrderConsumed={() => setGlassFocusOrderId(null)}
                  onPrices={setGlassPrices}
                  onOrders={setGlassOrders}
                  onPayments={setGlassPayments}
                  onCommitOrder={supabase ? async (order) => {
                    if (!cloudTenantId || supportReadOnlyRef.current || viewMode !== "member") return false;
                    const context = glassCommitContext.current;
                    const confirmed = await commitGlassOrderCloud(cloudTenantId, order);
                    const currentSession = readAppSession();
                    if (glassCommitContext.current !== context || supportReadOnlyRef.current ||
                        currentSession?.username !== glassSession?.username || currentSession?.at !== glassSession?.at) return false;
                    if (!confirmed) { setGlassCloudSupported(false); return false; }
                    setGlassOrders(rows => rows.some(row => row.id === confirmed.id) ? rows.map(row => row.id === confirmed.id ? confirmed : row) : [confirmed, ...rows]);
                    return true;
                  } : undefined}
                  onCommitPayment={supabase ? async (payment) => {
                    if (!cloudTenantId || supportReadOnlyRef.current || viewMode !== "member") return false;
                    const context = glassCommitContext.current;
                    const confirmed = await commitGlassPaymentCloud(cloudTenantId, payment);
                    const currentSession = readAppSession();
                    if (glassCommitContext.current !== context || supportReadOnlyRef.current ||
                        currentSession?.username !== glassSession?.username || currentSession?.at !== glassSession?.at) return false;
                    if (!confirmed) { setGlassCloudSupported(false); return false; }
                    setGlassPayments(rows => rows.some(row => row.id === confirmed.id) ? rows.map(row => row.id === confirmed.id ? confirmed : row) : [confirmed, ...rows]);
                    return true;
                  } : undefined}
                  accounts={financeEnabled ? financeAccounts.filter(a => !a.isArchived && !a.isDeleted && a.id !== financeChequeAccountId && (a.type === "cash" || a.type === "bank")) : []}
                  today={todayDate} lockedUntil={financeLockedUntil}
                  confirm={(options) => setConfirmDialog(options)}
                  showToast={showToast}
                />
              </Suspense>
            )}

            {/* Formlar merkezi: eski pending/approved rotaları korunur. */}
            {(memberTab === "pending" || memberTab === "approved") && (
              <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-6 space-y-4">
                <header className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="text-xl font-black text-white">Formlar</h1>
                    <p className="text-sm text-slate-400 mt-1">Teklif, cam siparişi ve imalat belgelerini proje bazında takip edin.</p>
                  </div>
                  <button type="button" onClick={() => resetForNewQuote()} className="cf-primary"><Plus className="w-4 h-4" /> Yeni Teklif</button>
                </header>
                <QuoteFilters status={quoteStatusFilter} search={quoteSearch} system={quoteSystemFilter} pendingCount={pendingQuotes.length} approvedCount={approvedQuotes.length}
                  onStatus={(value) => { setApprovedStage("Tümü"); setQuoteStatusFilter(value); if (value !== "all" && value !== memberTab) requestMemberNavigation(value); }}
                  onSearch={setQuoteSearch} onSystem={setQuoteSystemFilter} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-white">{quoteStatusFilter === "all" ? "Tüm teklifler" : quoteStatusFilter === "approved" ? "Onaylanan işler" : "Onay bekleyen teklifler"} ({visibleQuoteList(memberTab).length})</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    {quoteStatusFilter === "approved" && <select aria-label="Üretim aşaması" value={approvedStage} onChange={(e) => setApprovedStage(e.target.value)} className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"><option>Tümü</option>{PRODUCTION_STAGES.map(stage => <option key={stage}>{stage}</option>)}</select>}
                    {hasFeature("data_export") && <ExportMenu company={{ name: firmSettings.companyName || firmSettings.username, line: [firmSettings.phone, firmSettings.address].filter(Boolean).join(" • "),owner:firmSettings.ownerName,logoUrl:brandLogo,brandColor:firmSettings.brandColor }} disabled={!visibleQuoteList(memberTab).length} build={() => quotesExportSpec(visibleQuoteList(memberTab), "formlar", "Filtrelenen teklifler")} />}
                  </div>
                </div>
                {!visibleQuoteList(memberTab).length ? <EmptyState icon={FileText} title="Bu görünümde teklif yok" text="Filtreleri değiştirin veya yeni teklif oluşturun." actionLabel="Yeni Teklif Oluştur" onAction={() => resetForNewQuote()} /> :
                  <div className="ml-record-list">
                    {visibleQuoteList(memberTab).map(q => {
                      const approved = q.status === "approved";
                      const profit = quoteProfitOf(q);
                      const glass = findLiveGlassOrderForQuote(glassOrders, q.id);
                      const access = formsDocumentAccess(q, Boolean(glass), hasFeature("cut_list"));
                      return <article key={q.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg space-y-4 min-w-0">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2"><span className="text-xs font-extrabold text-sky-400">{q.orderCode}</span><span className={`px-2 py-1 rounded-full text-[11px] font-bold ${approved ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>{approved ? "Onaylandı" : "Onay bekliyor"}</span></div>
                            <h3 className="text-base font-bold text-white mt-1 break-words">{q.customerName}</h3>
                            <p className="text-xs text-slate-400 break-words">{q.projectTitle} · {q.customerAddress || "Adres belirtilmedi"}</p>
                            <p className="text-xs text-slate-400 mt-1">{q.date}</p>
                          </div>
                          <div className="ml-record-total"><small>Teklif tutarı</small><strong>{formatMoney(quoteTotal(q))}</strong></div>
                        </div>
                        <div className="ml-record-quick">{!approved && <button type="button" onClick={() => setConfirmDialog({title:"Müşteri teklifi onayladı mı?",message:`${q.orderCode} onaylanan işlere taşınacak; müşteri alacağı oluşacak. Üretim ölçüsü onayı ayrı bir adımdır.`,confirmLabel:"Evet, onayla",positive:true,onConfirm:()=>approvePendingQuote(q.id)})} className="cf-primary"><CheckCircle2 className="w-4 h-4" /> Onayla</button>}{approved && <span>{q.productionStage || "Üretimde"}</span>}<button type="button" className="cf-ghost" onClick={() => openCustomerQuotePdf(q)}>Teklif PDF</button></div>
                        <details className="ml-disclosure ml-record-detail"><summary>Proje detayları ve işlemler</summary>
                        <QuoteMoney total={quoteTotal(q)} net={profit.profit} marginPct={profit.marginPct} saved={profit.fromSavedEstimate} valid={profit.costValid} />
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" aria-label="Proje belgeleri">
                          <button type="button" onClick={() => openCustomerQuotePdf(q)} className="forms-doc forms-doc-customer"><FileText className="w-4 h-4 text-sky-400 mb-1" /><strong className="block text-xs text-white">Teklif Formu</strong><span className="block text-[11px] text-slate-400">Müşteri · PDF / paylaş</span></button>
                          <button type="button" disabled={!access.glass} onClick={() => openGlassOrderFromQuote(q)} className="forms-doc"><Layers className="w-4 h-4 text-sky-400 mb-1" /><strong className="block text-xs text-white">Camcı Formu</strong><span className="block text-[11px] text-slate-400">{glass ? `${glass.orderCode} · ${glass.orderStatus === "received" ? "Teslim alındı" : glass.orderStatus === "ordered" ? "Sipariş verildi" : "Taslak"}` : approved ? "Camcı · Taslak oluştur" : "Onay sonrası açılır"}</span></button>
                          <button type="button" disabled={!access.manufacturing} onClick={() => openCuttingQuote(q)} className="forms-doc"><Layers className="w-4 h-4 text-sky-400 mb-1" /><strong className="block text-xs text-white">İmalat Formu</strong><span className="block text-[11px] text-slate-400">{!hasFeature("cut_list") ? "Paketinizde yok" : approved ? "Atölye · Kesim listesi" : "Onay sonrası açılır"}</span></button>
                          <button type="button" onClick={() => openTechnicalQuotePdf(q)} className="forms-doc"><Layers className="w-4 h-4 text-sky-400 mb-1" /><strong className="block text-xs text-white">Teknik Çizim</strong><span className="block text-[11px] text-slate-400">Fiyatsız · Cephe paftası</span></button>
                          <button type="button" onClick={()=>setProjectDoc({kind:"agreement",quoteId:String(q.id)})} className="forms-doc forms-doc-customer"><FileText className="w-4 h-4 text-sky-400 mb-1"/><strong className="block text-xs text-white">Sözleşme Taslağı</strong><span className="block text-[11px] text-slate-400">Müşteri · Ödeme ve garanti</span></button>
                          <button type="button" disabled={!approved} onClick={()=>setProjectDoc({kind:"delivery",quoteId:String(q.id)})} className="forms-doc forms-doc-customer"><FileText className="w-4 h-4 text-sky-400 mb-1"/><strong className="block text-xs text-white">Teslim Tutanağı</strong><span className="block text-[11px] text-slate-400">{approved?"Teslim · İmza alanları":"Onay sonrası açılır"}</span></button>
                          <button type="button" onClick={()=>setProjectDoc({kind:"cost",quoteId:String(q.id)})} className="forms-doc"><FileText className="w-4 h-4 text-amber-400 mb-1"/><strong className="block text-xs text-white">Özet Maliyet Analizi</strong><span className="block text-[11px] text-slate-400">Yalnızca firma içi</span></button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-800">

                          <button type="button" onClick={() => loadQuoteIntoStudio(q)} className="cf-ghost"><Edit3 className="w-3.5 h-3.5" /> Düzenle</button>
                          <button type="button" onClick={() => setRevisionDialog(q)} className="cf-ghost">Revizyonlar</button>
                          {approved && <>
                            {financeEnabled && (jobStatusById.get(String(q.id))?.done ? <span className="text-xs font-bold text-emerald-300">Tahsil edildi</span> : <button type="button" onClick={() => setMoneyIntent({ direction: "in", quoteId: String(q.id) })} className="cf-ghost"><WalletCards className="w-3.5 h-3.5" /> Tahsilat ekle</button>)}
                            <select aria-label="İşin üretim aşaması" value={q.productionStage || "Üretimde"} onChange={e => updateProductionStage(q.id,e.target.value)} className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-slate-200">{PRODUCTION_STAGES.map(stage => <option key={stage}>{stage}</option>)}</select>
                            <button type="button" onClick={() => resetForNewQuote({name:q.customerName, phone:q.customerPhone, addresses:q.customerAddress?[q.customerAddress]:[]})} className="cf-ghost"><Copy className="w-3.5 h-3.5" /> Aynı müşteriye yeni teklif</button>
                            <button type="button" onClick={() => setConfirmDialog({title:"Onayı kaldır?",message:"Teklif bekleyenlere alınacak, müşteri alacağı yeniden hesaplanacak. Açık tahsilat taksitleri iptal edilir, kayıtlı ödemeler ve mevcut cam siparişi korunur.",confirmLabel:"Bekleyene al",onConfirm:()=>unapproveQuote(q.id)})} className="cf-ghost text-amber-300">Onayı kaldır</button>
                          </>}
                          <button type="button" onClick={() => moveQuoteToTrash(q)} className="cf-ghost text-rose-400" aria-label={`${q.orderCode} çöp kutusuna taşı`}><Trash2 className="w-3.5 h-3.5" /> Sil</button>
                        </div>
                        </details>
                      </article>;
                    })}
                  </div>}
                <button type="button" className="cf-ghost" onClick={() => { setGlassFocusOrderId(null); requestMemberNavigation("glass"); }}>Bağımsız cam siparişleri ({liveGlassOrders.filter(order => !quotes.some(q => String(q.id) === String(order.quoteId))).length})</button>
              </div>
            )}

            {/* SEKME 4: MÜŞTERİ ARŞİVİ */}
            {memberTab === "archive" && (
              <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-6 space-y-4">
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                      ALFABETİK CARİ &amp; ŞANTİYE REHBERİ
                    </span>
                    <h2 className="text-lg font-bold text-white">
                      Müşteri Arşivi (A → Z Sıralı • {visibleCustomers.length} Kayıt)
                    </h2>
                  </div>
                  <button type="button" className="cf-primary" onClick={() => { setNewCustomerError(""); setNewCustomerOpen(v => !v); }}><Plus className="w-4 h-4" /> Yeni Müşteri</button>
                  {hasFeature("data_export") && <ExportMenu company={{ name: firmSettings.companyName || firmSettings.username, line: [firmSettings.phone, firmSettings.address].filter(Boolean).join(" • "),owner:firmSettings.ownerName,logoUrl:brandLogo,brandColor:firmSettings.brandColor }} disabled={!visibleCustomers.length} build={() => customersExportSpec(visibleCustomers)} />}
                  <div className="relative min-w-[240px]">
                    <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
                    <input aria-label="Müşteri ara" value={customerSearch} onChange={(e) => setCustomerSearch(e.target.value)} placeholder="Ad, telefon, adres veya ilçe ara" className="w-full rounded-xl bg-slate-950 border border-slate-700 py-2 pl-9 pr-3 text-xs text-white focus:border-amber-500 focus:outline-none" />
                  </div>
                </div>

                {newCustomerOpen && <form className="cf-panel cf-customer-form" onSubmit={e => { e.preventDefault(); createStandaloneCustomer(); }}>
                  <h3>Yeni müşteri kartı</h3>
                  <div className="cf-form-row">
                    <label>Ad / Firma<input required value={newCustomerForm.name} onChange={e => setNewCustomerForm(v => ({ ...v, name: e.target.value }))} placeholder="Müşteri adı" /></label>
                    <label>Telefon<input inputMode="tel" value={newCustomerForm.phone} onChange={e => setNewCustomerForm(v => ({ ...v, phone: e.target.value }))} placeholder="05xx xxx xx xx" /></label>
                    <label>Adres<input value={newCustomerForm.address} onChange={e => setNewCustomerForm(v => ({ ...v, address: e.target.value }))} placeholder="İlçe / Şantiye" /></label>
                  </div>
                  {newCustomerError && <p role="alert" className="cf-error">{newCustomerError}</p>}
                  <div className="cf-actions"><button type="submit" className="cf-primary">Müşteriyi kaydet</button><button type="button" className="cf-ghost" onClick={() => setNewCustomerOpen(false)}>Vazgeç</button></div>
                </form>}
                {visibleCustomers.length === 0 && (
                  <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/60 p-8 text-center">
                    <Users className="mx-auto h-8 w-8 text-slate-500" aria-hidden="true" />
                    <p className="mt-3 text-sm font-bold text-slate-200">{customers.length === 0 ? "Henüz müşteri yok" : "Aramanıza uygun müşteri bulunamadı"}</p>
                    <p className="mt-1 text-xs text-slate-400">{customers.length === 0 ? "Yeni Müşteri ile kayıt açabilir veya ilk teklifinizden otomatik müşteri oluşturabilirsiniz." : "Farklı bir ad, telefon veya ilçe deneyin."}</p>
                    {customers.length === 0 && <button type="button" onClick={() => resetForNewQuote()} className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950"><Plus className="h-4 w-4" aria-hidden="true" /> Yeni Teklif Oluştur</button>}
                  </div>
                )}
                <div className="ml-record-list">
                  {visibleCustomers.map((c) => (
                    <div
                      key={c.id}
                      className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between space-y-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold text-white">{c.name}</h3>
                          <span className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full">
                            {(Array.isArray(c.addresses) ? c.addresses : []).length} Şantiye
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-amber-400" />
                          {formatPhoneDisplay(c.phone) || c.phone || "Telefon yok"}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {quotes.filter((quote) => String(quote.customerName || "").toLocaleLowerCase("tr") === String(c.name || "").toLocaleLowerCase("tr")).length} teklif
                          {" • "}
                          Bakiye {formatMoney(receivables.jobs.filter((job) => String(job.job.customerName || "").toLocaleLowerCase("tr") === String(c.name || "").toLocaleLowerCase("tr")).reduce((sum, job) => sum + (Number(job.remaining) || 0), 0))}
                        </div>
                        <details className="ml-disclosure ml-record-detail" open={editingCustomerId === c.id ? true : undefined}><summary>Müşteri detayları</summary>
                        {editingCustomerId === c.id ? (
                          <div className="space-y-2 pt-1">
                            <input className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" aria-label="Müşteri adı" value={customerEditForm.name} onChange={(e) => setCustomerEditForm((prev) => ({ ...prev, name: e.target.value }))} placeholder="Müşteri adı" />
                            <input className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" aria-label="Müşteri telefonu" value={customerEditForm.phone} onChange={(e) => setCustomerEditForm((prev) => ({ ...prev, phone: e.target.value }))} onBlur={() => setCustomerEditForm((prev) => ({ ...prev, phone: persistPhone(prev.phone) || prev.phone }))} placeholder="+90 500 000 00 00" inputMode="tel" />
                            <input className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" aria-label="Müşteri adresi" value={customerEditForm.address} onChange={(e) => setCustomerEditForm((prev) => ({ ...prev, address: e.target.value }))} placeholder="Adres" />
                            <div className="grid grid-cols-2 gap-2">
                              <button type="button" onClick={() => {
                                const nextName = cleanCustomerName(customerEditForm.name);
                                if (!nextName || customerNameCollision(customers, nextName, c.id)) { showToast("Hata: Boş veya başka bir müşteriye ait isim kullanılamaz. Ayırt edici isim girin."); return; }
                                const valid = resolveQuoteCustomer([], { name: nextName, phone: customerEditForm.phone });
                                if (valid.error) { showToast("Hata: " + valid.error); return; }
                                const nextPhone = persistPhone(customerEditForm.phone) || customerEditForm.phone;
                                const nextAddress = customerEditForm.address.trim();
                                const renamed = renameCustomerRecords({
                                  customerId: c.id,
                                  oldName: c.name,
                                  nextName,
                                  nextPhone,
                                  quotes,
                                  financeEntries,
                                  glassOrders,
                                });
                                setCustomers((prev) => prev.map((row) => row.id === c.id ? { ...row, name: nextName, phone: nextPhone, address: nextAddress || row.address, addresses: nextAddress ? [nextAddress, ...(Array.isArray(row.addresses) ? row.addresses.filter((addr) => addr !== nextAddress) : [])] : row.addresses } : row));
                                setQuotes(renamed.quotes);
                                setFinanceEntries(renamed.financeEntries);
                                setGlassOrders(renamed.glassOrders);
                                setEditingCustomerId("");
                                showToast("Müşteri kartı güncellendi.");
                              }} className="rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950">Kaydet</button>
                              <button type="button" onClick={() => setEditingCustomerId("")} className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200">Vazgeç</button>
                            </div>
                          </div>
                        ) : null}
                        {(Array.isArray(c.addresses) ? c.addresses : []).map((addr, idx) => (
                          <div
                            key={idx}
                            className="text-[11px] text-slate-400 flex items-start gap-1.5"
                          >
                            <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                            <span>{addr}</span>
                          </div>
                        ))}
                      <div className="space-y-2">
                        <button type="button" onClick={() => resetForNewQuote(c)} className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold transition">
                          <Plus className="w-3.5 h-3.5" /> Bu Müşteriye Yeni Teklif Hazırla
                        </button>
                        <div className="grid grid-cols-2 gap-2">
                          <a href={c.phone ? buildWhatsAppHref(c.phone, `Merhaba ${c.name}`) : undefined} target="_blank" rel="noreferrer" className={`inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-500 px-2 py-2.5 text-[12px] font-extrabold text-slate-950 ${c.phone ? "" : "pointer-events-none opacity-50"}`}>
                            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                          </a>
                          <a href={c.phone ? telHref(c.phone) : undefined} className={`inline-flex items-center justify-center gap-1 rounded-xl bg-sky-500 px-2 py-2.5 text-[12px] font-extrabold text-slate-950 ${c.phone ? "" : "pointer-events-none opacity-50"}`}>
                            <Phone className="w-3.5 h-3.5" /> Ara
                          </a>
                          <button type="button" onClick={() => { setEditingCustomerId(c.id); setCustomerEditForm({ name: c.name || "", phone: c.phone || "", address: (Array.isArray(c.addresses) ? c.addresses[0] : "") || "" }); }} className="inline-flex items-center justify-center gap-1 rounded-xl bg-violet-500/10 border border-violet-500/25 px-2 py-2 text-[11px] font-bold text-violet-200">
                            <Edit3 className="w-3.5 h-3.5" /> Düzenle
                          </button>
                          <button type="button" onClick={() => { openFinanceCustomer(c); setFinanceKind("income"); setFinanceDate(new Date().toISOString().slice(0, 10)); }} className="inline-flex items-center justify-center gap-1 rounded-xl bg-sky-500/10 border border-sky-500/25 px-2 py-2 text-[11px] font-bold text-sky-300">
                            <WalletCards className="w-3.5 h-3.5" /> Mali İşlemler
                          </button>
                        </div>
                        <button type="button" onClick={() => deleteCustomer(c)} className="inline-flex items-center justify-center gap-1 self-start rounded-lg px-2 py-1 text-[10px] font-semibold text-rose-300/80">
                          <Trash2 className="w-3 h-3" /> Müşteriyi Sil
                        </button>
                      </div>
                      </details>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {memberTab === "accounting" && <Suspense fallback={<FinanceChunkFallback />}>{financeEnabled ? (
              <FinanceModule
                entries={allFinanceEntries} extras={{...financeExtras,installments:activeFinanceInstallments}} jobs={financeJobs} customers={financeCustomers} receivables={receivables} glassDebt={glassDebt} unknownGlassDebt={unknownGlassDebt}
                accounts={financeAccounts} defaultAccountId={financeDefaultAccountId}
                company={{ name: firmSettings.companyName || firmSettings.username, line: [firmSettings.phone, firmSettings.address].filter(Boolean).join(" • "),owner:firmSettings.ownerName,logoUrl:brandLogo,brandColor:firmSettings.brandColor }}
                vatEnabled={Boolean(firmSettings.financeVatEnabled)} defaultVatRate={Number(firmSettings.financeDefaultVatRate ?? 20)} today={todayDate} receipts={financeReceipts}
                onOpenMoney={(intent) => { if (intent.entry && isLinkedGlassEntry(intent.entry.id)) { showToast("Bu ödeme Cam Siparişi → Camcı Borç bölümünden yönetilir.", "warning"); return; } if(intent.entry?.chequeId){showToast("Çek/senet bağlı hareket, Çek / Senet ekranından yönetilir.","warning");return;} setMoneyIntent(intent); }} onDeleteEntry={deleteFinanceEntry} onSaveEntry={(entry, extra) => saveFinanceRecord(entry, extra)}
                onUpdateExtras={updateFinanceExtras} onUpdateSettings={updateFinanceSettings} onOpenStatement={openFinanceStatement}
                showToast={showToast} confirm={(options) => setConfirmDialog(options)} tab={financeTab} onTabChange={setFinanceTab}
                chequeAccountId={financeChequeAccountId} lockedUntil={financeLockedUntil} receiptPrefix={String(firmSettings.financeReceiptPrefix || "MKB")}
                onImportEntries={importFinanceEntries} onExportAll={() => void exportAllData()} exportBusy={exportBusy}
              />
            ) : <div className="max-w-3xl mx-auto px-3 sm:px-6 py-6"><FinanceLockedCard /></div>}</Suspense>}

            {/* SEKME 5: AYARLAR */}
            {memberTab === "settings" && (
              <div className="max-w-5xl mx-auto px-3 sm:px-6 py-6 space-y-5">
                <h1 className="ml-page-title">Ayarlar</h1>
                <nav className="ml-steps ml-settings-nav" aria-label="Firma ayarları">{[["profile","Firma profili"],["workshop","Atölye"],["pricing","Fiyatlandırma"],["catalog","Malzeme fiyatları"],["documents","Belgeler"],["data","Veri ve yedek"],["security","Güvenlik"]].map(([id,label]) => <button key={id} type="button" aria-current={memberSettingsSection === id ? "page" : undefined} onClick={() => setMemberSettingsSection(id)}>{label}</button>)}</nav>
                <section className="ml-settings-panel" hidden={memberSettingsSection !== "workshop"} aria-label="Atölye">
                <WorkshopSettingsCard settings={workshopSettings} onChange={(patch) => {
                  setWorkshopSettings((prev) => {
                    const next = normalizeWorkshopSettings({ ...prev, ...patch });
                    setFirmSettings((firm) => ({ ...firm, vatRate: next.vatRate, defaultProfitMargin: next.retailProfitPct, orderPrefix: next.projectCodePrefix, nextOrderNumber: next.projectCodeNext }));
                    return next;
                  });
                }} />
                </section>
                <section className="ml-settings-panel" hidden={memberSettingsSection !== "profile"} aria-label="Firma profili">
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                      FİRMA KİMLİĞİ, LOGO &amp; PDF FİLİGRAN AYARLARI
                    </span>
                    <h2 className="text-lg font-bold text-white">
                      Firma profili
                    </h2>
                  </div>
                  <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => { setOnboardingForm({ companyName: firmSettings.companyName || "", logoUrl: firmSettings.logoUrl || "", ownerName: firmSettings.ownerName || "", phone: firmSettings.phone || "", email: firmSettings.email || "", cityDistrict: firmSettings.cityDistrict || siteCity || "", address: firmSettings.address || "" }); navigateRoute({ viewMode: "member", overlay: "onboarding" }); }} className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 border border-violet-500/30 text-violet-200 text-xs font-extrabold">Kurum Profilini Düzenle</button>
                  <button
                    type="button"
                    onClick={() => { setFirmSettings((prev) => ({ ...prev, phone: persistPhone(prev.phone) || prev.phone })); showToast("✅ Firma ayarları, logo ve filigran kaydedildi!"); }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold shadow-lg"
                  >
                    <Check className="w-4 h-4" />
                    Değişiklikleri Kaydet
                  </button>
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                  <div><h2 className="text-sm font-bold text-white">Marka rengi</h2><p className="text-xs text-slate-400 mt-1">Firmanızın panel vurgu rengini seçin.</p></div>
                    <div className="w-full flex flex-wrap gap-1.5 pt-1" role="group" aria-label="Panel vurgu rengi">
                      {Object.entries(ACCENT_PRESETS).map(([id, accent]) => { const active = !firmSettings.brandColor && (firmSettings.memberAccentTheme || DEFAULT_ACCENT_ID) === id; return <button key={id} type="button" aria-pressed={active} onClick={() => setFirmSettings((prev) => ({ ...prev, memberAccentTheme: id, brandColor: "" }))} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold border transition ${active ? "bg-violet-500 text-slate-950 border-violet-400" : "bg-slate-950 text-slate-300 border-slate-700 hover:bg-slate-800"}`}><span aria-hidden="true" className="lg-swatch" style={{ background: accent.color }} />{accent.label}</button>; })}
                      <label className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold border transition cursor-pointer ${firmSettings.brandColor ? "bg-violet-500 text-slate-950 border-violet-400" : "bg-slate-950 text-slate-300 border-slate-700 hover:bg-slate-800"}`}><input type="color" className="lg-color-input" aria-label="Özel marka rengi seç" value={firmSettings.brandColor || resolveFirmAccent(firmSettings)} onChange={(e) => setFirmSettings((prev) => ({ ...prev, brandColor: normalizeHexColor(e.target.value) || "" }))} />Özel marka rengi</label>
                    </div>
                </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                    <div className="text-xs font-bold text-amber-400 uppercase">
                      Firma Bilgileri
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Firma Ünvanı
                        </label>
                        <input
                          type="text"
                          aria-label="Firma Ünvanı" value={firmSettings.companyName}
                          onChange={(e) =>
                            setFirmSettings((prev) => ({
                              ...prev,
                              companyName: e.target.value,
                              watermarkText: e.target.value,
                            }))
                          }
                          className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Yetkili Adı Soyadı
                        </label>
                        <input
                          type="text"
                          aria-label="Yetkili Adı Soyadı" value={firmSettings.ownerName}
                          onChange={(e) =>
                            setFirmSettings((prev) => ({ ...prev, ownerName: e.target.value }))
                          }
                          className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Telefon</label>
                        <input
                          type="text"
                          aria-label="Telefon" value={firmSettings.phone}
                          onChange={(e) =>
                            setFirmSettings((prev) => ({ ...prev, phone: e.target.value }))
                          }
                          onBlur={() => setFirmSettings((prev) => ({ ...prev, phone: persistPhone(prev.phone) || prev.phone }))}
                          inputMode="tel"
                          className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">E-posta</label>
                        <input
                          type="text"
                          aria-label="E-posta" value={firmSettings.email}
                          onChange={(e) =>
                            setFirmSettings((prev) => ({ ...prev, email: e.target.value }))
                          }
                          className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                        />
                      </div>
                                          </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Firma Açık Adresi
                      </label>
                      <input
                        type="text"
                        aria-label="Firma Açık Adresi" value={firmSettings.address}
                        onChange={(e) =>
                          setFirmSettings((prev) => ({ ...prev, address: e.target.value }))
                        }
                        className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                      />
                    </div>
                  </div>

                </section>
                <section className="ml-settings-panel" hidden={memberSettingsSection !== "pricing"} aria-label="Fiyatlandırma">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4"><div className="flex justify-between items-center"><h3 className="text-sm font-bold text-amber-400">Şehir Tarifeleri & Ekip Maliyeti</h3><button type="button" onClick={() => setFirmSettings(v => ({...v, cityTariffs:[...(v.cityTariffs||[]),{city:"",unitPrice:0,travel:0}]}))} className="px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-bold">+ Şehir Ekle</button></div>{(firmSettings.cityTariffs||[]).map((t,i)=><div key={i} className="grid grid-cols-1 sm:grid-cols-3 gap-2"><input aria-label={"Şehir " + (i+1)} placeholder="Şehir" value={t.city} onChange={e=>setFirmSettings(v=>({...v,cityTariffs:v.cityTariffs.map((x,n)=>n===i?{...x,city:e.target.value}:x)}))} className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"/><ValidatedNumberInput label={"Baz fiyat " + (i+1)} min={0} value={t.unitPrice} onChange={(value)=>setFirmSettings(v=>({...v,cityTariffs:v.cityTariffs.map((x,n)=>n===i?{...x,unitPrice:value}:x)}))} className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"/><ValidatedNumberInput label={"Yol maliyeti " + (i+1)} min={0} value={t.travel} onChange={(value)=>setFirmSettings(v=>({...v,cityTariffs:v.cityTariffs.map((x,n)=>n===i?{...x,travel:value}:x)}))} className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"/></div>)}<label className="text-xs text-slate-300">Günlük eleman harcırahı (yevmiye + konaklama + yemek) ₺ <ValidatedNumberInput label="Günlük eleman harcırahı (₺)" min={0} value={firmSettings.dailyAllowance??0} onChange={(value)=>setFirmSettings(v=>({...v,dailyAllowance:value}))} className="ml-2 w-36 rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"/></label></div>
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                    <div className="text-xs font-bold text-amber-400 uppercase">
                      Alüminyum Kg Fiyatı, Kâr Oranı &amp; KDV
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Alüminyum Kg (₺)
                        </label>
                        <ValidatedNumberInput label="Alüminyum Kg (₺)" value={firmSettings.aluminumKgPrice} min={0.01} onChange={value => setFirmSettings(prev => ({...prev, aluminumKgPrice:value}))} className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white" />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          8 mm baz cam m² fiyatı (₺)
                        </label>
                        <ValidatedNumberInput
                          label="8 mm baz cam m² fiyatı (₺)" min={0.01} value={firmSettings.glassPricePerM2 ?? 850}
                          onChange={(value) => setFirmSettings((prev) => ({ ...prev, glassPricePerM2: value }))}
                          className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                        />
                        <p className="text-[10px] text-slate-500 mt-1">Diğer cam tipleri bu baz tarife üzerinden tahmin edilir.</p>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Kâr Oranı (%)
                        </label>
                        <ValidatedNumberInput label="Kâr Oranı (%)" value={firmSettings.defaultProfitMargin} min={0} max={500} onChange={value => setFirmSettings(prev => ({...prev, defaultProfitMargin:value}))} className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white" />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          KDV Oranı (%)
                        </label>
                        <ValidatedNumberInput label="KDV Oranı (%)" value={firmSettings.vatRate} min={0} max={100} onChange={value => setFirmSettings(prev => ({...prev, vatRate:value}))} className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white" />
                      </div>
                    </div>
                  </div>
                </section>
                {memberSettingsSection==="catalog"&&<section className="ml-settings-panel" aria-label="Malzeme fiyatları">
                  <GioSafeCatalogPanel key={catalogKey||"no-session"} catalog={currentGioSafeCatalog} defaults={catalogSnapshot?.defaults??null}
                    loading={Boolean(catalogKey)&&((catalogState.key!==catalogKey)||catalogState.loading)}
                    error={!catalogKey?"Fiyat listesine erişmek için buluta bağlı firma oturumu gerekli.":catalogState.error}
                    onSave={saveCatalogForFirm} onReset={resetCatalogForFirm} readOnly={!catalogKey||Boolean(adminSupportFirm)||Boolean(catalogState.error)} />
                  {!!catalogKey&&!!catalogState.error&&<button type="button" className="cf-ghost" onClick={()=>setCatalogReload(n=>n+1)}>Tekrar yükle</button>}
                </section>}
                <section className="ml-settings-panel" hidden={memberSettingsSection !== "documents"} aria-label="Belgeler">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                    PDF Antet Logosu, Arka Plan Filigranı &amp; WhatsApp Onay Şeridi
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                    <div className="flex items-center gap-4 bg-slate-950 border border-slate-800 rounded-2xl p-3.5">
                      <FirmLogo src={firmSettings.logoUrl} companyName={firmSettings.companyName} variant="settings" />
                      <div className="space-y-1.5">
                        <div className="text-xs font-bold text-white">Kurumsal Firma Logosu</div>
                        <p className="text-[11px] text-slate-400">
                          PDF sağ üst köşede ve sayfa ortası filigranda görünür.
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <FirmLogoUpload onChoose={handleLogoUpload} disabled={Boolean(adminSupportFirm)} />
                          {firmSettings.logoUrl && (
                            <button
                              type="button"
                              onClick={() => setConfirmDialog({
                                title: "Firma Logosunu Kaldır",
                                message: "Firma logosu ayarlardan ve yeni PDF çıktılarından kaldırılıp silinsin mi?",
                                confirmLabel: "Evet, Logoyu Kaldır",
                                onConfirm: () => setFirmSettings((prev) => ({ ...prev, logoUrl: "" })),
                              })}
                              className="text-xs text-rose-400 hover:underline font-medium"
                            >
                              Kaldır
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3 bg-slate-950 border border-slate-800 rounded-2xl p-3.5">
                      <div>
                        <label className="block text-xs text-slate-300 font-semibold mb-1">
                          PDF Arka Plan Filigran Yazısı
                        </label>
                        <input
                          type="text"
                          aria-label="PDF Arka Plan Filigran Yazısı" value={firmSettings.watermarkText}
                          onChange={(e) =>
                            setFirmSettings((prev) => ({
                              ...prev,
                              watermarkText: e.target.value,
                            }))
                          }
                          className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-bold text-white"
                        />
                      </div>

                      <IOSSwitch
                        checked={firmSettings.showClassicSignatures}
                        onChange={(val) =>
                          setFirmSettings((prev) => ({ ...prev, showClassicSignatures: val }))
                        }
                        label="PDF Çıktısında Klasik Islak İmza Kutuları Göster"
                        sublabel="Kapalıyken WhatsApp Dijital Onay & Yetkili Şeridi görünür"
                      />
                    </div>
                  </div>
                </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Varsayılan Teklif &amp; Garanti Şartları Şablonu
                      </label>
                      <textarea
                        rows={4}
                        aria-label="Varsayılan Teklif ve Garanti Şartları Şablonu" value={firmSettings.termsTemplate}
                        onChange={(e) =>
                          setFirmSettings((prev) => ({ ...prev, termsTemplate: e.target.value }))
                        }
                        className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200"
                      />
                    </div>
                  </div>
                </section>
                <section className="ml-settings-panel" hidden={memberSettingsSection !== "data"} aria-label="Veri ve yedek">
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                    <div className="text-xs font-bold text-amber-400 uppercase">Çöp Kutusu & Veri Yedeği</div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={exportBackup} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-300 text-xs font-bold"><Download className="w-3.5 h-3.5" /> JSON Dışa Aktar</button>
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer"><DatabaseBackup className="w-3.5 h-3.5" /> JSON İçe Aktar<input type="file" accept="application/json" onChange={importBackup} className="hidden" /></label>
                      <button type="button" onClick={() => { trash.forEach(item => { if (item.type === "quote") setQuotes(prev => [item.data, ...prev]); }); setTrash([]); showToast("Çöp kutusu geri yüklendi."); }} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold"><Trash2 className="w-3.5 h-3.5" /> Geri Yükle ({trash.length})</button>
                    </div>
                  </div>
                </section>
                <section className="ml-settings-panel" hidden={memberSettingsSection !== "security"} aria-label="Güvenlik">
                <div className="member-settings-session bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 shrink-0 rounded-xl bg-rose-500/15 text-rose-300 flex items-center justify-center"><LogOut className="w-5 h-5" aria-hidden="true" /></div>
                    <div><h2 className="text-sm font-bold text-white">Oturum</h2><p className="text-xs text-slate-400 mt-1">Bu cihazdaki üye oturumu 60 dakika hareketsiz kalınca kapanır. Bir dakika önce uyarı verilir; teklif taslağı korunur.</p></div>
                  </div>
                  <button type="button" onClick={() => navigateRoute({ overlay: "logout" })} className="member-settings-logout inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border text-xs font-bold transition">
                    <LogOut className="w-4 h-4" aria-hidden="true" /> Çıkış Yap
                  </button>
                </div>
                </section>
              </div>
            )}
            </main>
          </div>

          <footer className="border-t border-slate-900 bg-slate-950/90 py-3.5 px-4 mt-8">
            <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>{firmSettings.companyName} • Teklif, Müşteri &amp; Muhasebe</span>
              <span className="font-semibold text-slate-300">
                Cametrik ile hazırlandı · MARH-LAB tarafından geliştirildi
              </span>
            </div>
          </footer>
        </div>
      )}

      {/* ==================================================================== */}
      {/* VIEW 3: MARH-LAB YÖNETİM PANELİ                                      */}
      {/* ==================================================================== */}
      {viewMode === "admin" && (
        <AdminPanel
          section={adminSection}
          onSectionChange={(next) => navigateRoute({ viewMode: "admin", adminSection: next, overlay: null })}
          firmDrawerOpen={adminDrawerOpen}
          onFirmDrawerChange={(open) => navigateRoute({ viewMode: "admin", adminDrawer: open, overlay: null })}
          firms={adminFirms}
          setFirms={setAdminFirms}
          firmTombstones={adminFirmTombstones}
          setFirmTombstones={setAdminFirmTombstones}
          audits={adminAudits}
          auditConfigured={adminAuditConfigured}
          auditLoading={adminAuditLoading}
          auditError={adminAuditError}
          onRefreshAudits={() => void refreshAdminAudits()}
          onRequestLogin={() => { setLoginError(""); openLoginModal(); }}
          onAudit={(entry) => void recordAdminAudit(entry)}
          onTenantMutation={publishTenantMutation}
          onOpenMember={(firm) => {
            const normalized = firm.username.toLowerCase();
            setAdminSupportFirm(firm); setLoginUser(firm.username); setLoginPass(""); setActiveTenantUsername(normalized);
            setCloudTenantId(""); setTenantCloudReady(false); setFinanceCloudEnabled(false);
            const prefix = `marhlab.tenant.${normalized}.`;
            const savedSettings = mergeStoredSettings({}, readStoredObject(prefix + "settings"));
            setFirmSettings(normalizeSettings({ ...DEFAULT_FIRM_SETTINGS, username: normalized, companyName: firm.companyName, ownerName: firm.ownerName || "", phone: firm.phone || "", city: firm.city || "", ...savedSettings }));
            setCustomers(readStoredArray(prefix + "customers", [], normalizeCustomer)); setQuotes(readStoredArray(prefix + "quotes", [], normalizeQuote));
            setTrash(readStoredArray(prefix + "trash", [], normalizeTrashEntry)); setFinanceEntries(readStoredArray(prefix + "finance", [], normalizeFinanceEntry));
            setDeletedFinanceIds(readStoredArray(prefix + "deleted-finance", [], (value) => String(value)));
            setFinanceExtras(readFinanceExtras(prefix)); setFinanceEnabled(readFinanceEnabled(prefix)); setPlanFeatures(readPlanFeatures(prefix));
            const glassBundle = readLocalGlassBundle(normalized);
            setGlassPrices(glassBundle.prices); setGlassOrders(glassBundle.orders); setGlassPayments(glassBundle.payments);
            setWorkshopSettings(readWorkshopSettings(normalized, savedSettings));
            navigateRoute({ viewMode: "member", memberTab: "home", adminDrawer: false, overlay: null });
            void recordAdminAudit({ actor: "marhlab-admin", action: "login", module: "support_session", tenant_id: /^[0-9a-f-]{36}$/i.test(firm.id) ? firm.id : null, record_id: firm.id, details: `Yönetici teknik destek oturumu açtı: ${firm.companyName}.` });
          }}
          onExit={() => finishWorkspaceSession("manual")}
          showToast={showToast}
          siteAnalytics={siteAnalytics}
          siteAnalyticsLoading={siteAnalyticsLoading}
          siteAnalyticsError={siteAnalyticsError}
          siteAnalyticsRange={siteAnalyticsRange}
          setSiteAnalyticsRange={setSiteAnalyticsRange}
          onRefreshAnalytics={() => void refreshAdminAnalytics()}
          onClearAudits={async (scope) => { const result = await clearAdminAudits(scope); await refreshAdminAudits(); return Number(result?.deleted || 0); }}
          onRevokeSessions={async () => { await revokeAdminSessions(); window.sessionStorage.removeItem("marhlab.audit.session"); setAdminAuditConfigured(false); navigateRoute({ viewMode: "landing", memberTab: "home", adminSection: "overview", adminDrawer: false, overlay: null }); showToast("Tüm admin oturumları sonlandırıldı."); }}
          brandSettings={adminBrandSettings}
          onBrandChange={setAdminBrandSettings}
          uiSettings={adminUiSettings}
          onUiChange={setAdminUiSettings}
          firmSummaries={adminFirmSummaries}
          syncState={syncState}
          syncMessage={syncMessage}
          onRefreshFirms={() => { void refreshAdminFirmSummaries(); }}
          onSetPassword={async (username, password) => {
            if (!hasAdminAuditSession()) throw new Error("Admin oturumu bulunamadı veya süresi doldu; yeniden admin girişi yapın.");
            await setAdminTenantPassword(username, password);
            void refreshAdminFirmSummaries();
          }}
          onExportFirmBackup={async (firm) => {
            if (!hasAdminAuditSession()) throw new Error("Admin oturumu bulunamadı veya süresi doldu; yeniden admin girişi yapın.");
            const remote = await fetchAdminTenants();
            const row = (Array.isArray(remote) ? remote : []).find((item: any) => String(item.username || "").toLowerCase() === firm.username.toLowerCase());
            const tenantId = String(row?.id || firm.id || "");
            if (!/^[0-9a-f-]{36}$/i.test(tenantId)) throw new Error("Firma bulutta bulunamadı.");
            const snapshot = await fetchTenantSnapshotAsAdmin(tenantId);
            if (!snapshot) throw new Error("Firma verisi alınamadı.");
            const backup = buildBackup({ financeExtras: extrasFromSnapshot(snapshot as any), firmSettings: { ...(snapshot.settings || {}), username: firm.username, companyName: firm.companyName }, customers: snapshot.customers || [], quotes: snapshot.quotes || [], trash: [], financeEntries: (snapshot.financeEntries || []).map((row: any) => entryFromRow(row)), deletedFinanceIds: snapshot.deletedFinanceIds || [] });
            const stamp = new Date().toISOString().slice(0, 10);
            const url = URL.createObjectURL(new Blob([JSON.stringify({ ...backup, tenant: { username: firm.username, companyName: firm.companyName } }, null, 2)], { type: "application/json;charset=utf-8" }));
            const anchor = document.createElement("a");
            anchor.href = url; anchor.download = "marh-lab-yedek-" + firm.username + "-" + stamp + ".json";
            document.body.appendChild(anchor); anchor.click(); anchor.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 0);
            void recordAdminAudit({ actor: "marhlab-admin", action: "export", module: "backup", tenant_id: tenantId, record_id: tenantId, details: firm.companyName + " firma yedeği (JSON) yönetici tarafından indirildi." });
            showToast(firm.companyName + " yedeği indirildi.");
          }}
        />
      )}

      {/* ==================================================================== */}
      {/* ÜYE GİRİŞ PENCERESİ                                                  */}
      {/* ==================================================================== */}
      {bootLoading && viewMode === "member" && !tenantCloudReady && (
        <div className="no-print mh-boot" role="status" aria-live="polite">
          <div className="mh-boot-card">
            <span className="mh-spinner is-lg" aria-hidden="true" />
            <strong>Verileriniz yükleniyor…</strong>
            <span>Teklifler, müşteriler ve muhasebe kayıtları buluttan eşitleniyor.</span>
            <button type="button" onClick={() => setBootLoading(false)}>Beklemeden devam et</button>
          </div>
        </div>
      )}
      {showLoginModal && (
        <div className="no-print fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="lg-glass lg-sheet lg-refract bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="lg-mark w-9 h-9 rounded-xl bg-amber-500 text-slate-950 font-black flex items-center justify-center text-xs overflow-hidden">
                  {adminBrandSettings.logoUrl ? <img src={adminBrandSettings.logoUrl} alt="" className="w-full h-full object-contain bg-white p-1" /> : PRODUCT_BRAND.mark}
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Firma Girişi</h3>
                  <p className="text-[11px] text-slate-400">{PRODUCT_BRAND.name} hesabınızla giriş yapın</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeOverlay}
                aria-label="Giriş penceresini kapat"
                className="p-1.5 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleLoginSubmit} className="space-y-3">
              <div>
                <label htmlFor="login-username" className="block text-xs text-slate-300 mb-1">Kullanıcı Adı</label>
                <input
                  id="login-username"
                  name="username"
                  autoComplete="username"
                  type="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={loginUser}
                  onChange={(e) => { setLoginUser(e.target.value); setLoginOtp(""); setLoginOtpRequired(false); }}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="login-password" className="block text-xs text-slate-300 mb-1">Şifre</label>
                <input
                  id="login-password"
                  name="password"
                  autoComplete="current-password"
                  type={loginPasswordVisible ? "text" : "password"}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
              {loginUser.trim() === "marhlab-admin" && (
                <div>
                  <label htmlFor="login-otp" className="block text-xs text-slate-300 mb-1">Doğrulama kodu {loginOtpRequired ? "*" : "(kuruluysa)"}</label>
                  <input id="login-otp" name="otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
                    required={loginOtpRequired} value={loginOtp} onChange={(e) => setLoginOtp(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none" />
                </div>
              )}
              <div className="flex items-center justify-between gap-3 text-xs">
                <button type="button" className="cf-text-link" onClick={() => setLoginPasswordVisible(v => !v)}>{loginPasswordVisible ? "Şifreyi gizle" : "Şifreyi göster"}</button>
                <button type="button" className="cf-text-link" onClick={() => setLoginHelp(v => !v)}>Şifremi unuttum</button>
              </div>
              {loginHelp && <div className="cf-login-help" role="status"><strong>Hesap erişim desteği</strong><p>Firma hesapları yönetici tarafından doğrulanarak yenilenir. Şifrenizi paylaşmadan firma adınızı ve kullanıcı adınızı destek ekibine iletin.</p><a href={salesWhatsAppUrl("Merhaba, Cametrik firma hesabımın erişim bilgilerini güvenli şekilde yenilemek istiyorum.")} target="_blank" rel="noreferrer">WhatsApp destek</a><a href={`mailto:${LEGAL_DEFAULTS.contact_email}?subject=Cametrik%20hesap%20eri%C5%9Fim%20deste%C4%9Fi`}>E-posta</a></div>}
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  id="login-remember"
                  type="checkbox"
                  checked={rememberLogin}
                  onChange={(e) => setRememberLogin(e.target.checked)}
                  className="accent-amber-500"
                />
                <span>Beni hatırla — kullanıcı adımı bu cihazda hatırla</span>
              </label>
              {loginError && <p role="alert" className="text-xs text-rose-400 font-medium">{loginError}</p>}

              <button
                type="submit"
                disabled={loginBusy}
                aria-busy={loginBusy}
                className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-80 disabled:cursor-wait text-slate-950 font-extrabold text-sm transition inline-flex items-center justify-center gap-2"
              >
                {loginBusy ? <><span className="mh-spinner is-dark" aria-hidden="true" />Giriş yapılıyor…</> : "Giriş Yap"}
              </button>
            </form>

            <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <button type="button" onClick={closeOverlay} className="text-slate-400 hover:text-white hover:underline">Tanıtım sayfası</button>
              <button type="button" onClick={() => { closeOverlay(); openDemoDialog(); }} className="text-amber-400 hover:underline font-bold">Demo İste →</button>
            </div>
            <LegalLinks compact className="mx-login-legal" />
          </div>
        </div>
      )}

      {liveCuttingQuote && hasFeature("cut_list") && <ManualManufacturingPanel key={liveCuttingQuote.id} quote={liveCuttingQuote} workshop={workshopSettings} busy={manufacturingBusy} readOnly={Boolean(adminSupportFirm)} onClose={closeOverlay} onSave={saveManualManufacturing} onExport={outputManufacturingForm} preparedFile={preparedManufacturingPdf?.key===manufacturingContextRef.current?preparedManufacturingPdf.file:null} />}


      {/* ==================================================================== */}
      {/* RENKLİ TEK SAYFA DİKEY A4 (210mm x 297mm) PDF ÖNİZLEME & YAZDIRMA    */}
      {/* ==================================================================== */}
      <Suspense fallback={<FinanceChunkFallback overlay />}>
      {financeCustomer && viewMode === "member" && (financeEnabled ? (
        <StatementSheet customerKey={String(financeCustomer.name || "").trim().toLocaleLowerCase("tr")} jobs={financeJobs} entries={allFinanceEntries} customers={financeCustomers} receivables={receivables} accounts={financeAccounts}
          company={{ name: firmSettings.companyName || firmSettings.username, line: [firmSettings.phone, firmSettings.address].filter(Boolean).join(" • "),owner:firmSettings.ownerName,logoUrl:brandLogo,brandColor:firmSettings.brandColor }} today={todayDate}
          onClose={closeOverlay} onOpenMoney={(intent) => { if (intent.entry && isLinkedGlassEntry(intent.entry.id)) { showToast("Bu ödeme Cam Siparişi → Camcı Borç bölümünden yönetilir.", "warning"); return; } if(intent.entry?.chequeId){showToast("Çek/senet bağlı hareket, Çek / Senet ekranından yönetilir.","warning");return;} setMoneyIntent(intent); }} onDeleteEntry={deleteFinanceEntry} />
      ) : (
        <div className="no-print fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3" onClick={closeOverlay}><div onClick={(event) => event.stopPropagation()} className="w-full max-w-lg"><FinanceLockedCard /></div></div>
      ))}
      {statementKey && viewMode === "member" && financeEnabled && (
        <StatementSheet customerKey={statementKey} jobs={financeJobs} entries={allFinanceEntries} customers={financeCustomers} receivables={receivables} accounts={financeAccounts}
          company={{ name: firmSettings.companyName || firmSettings.username, line: [firmSettings.phone, firmSettings.address].filter(Boolean).join(" • "),owner:firmSettings.ownerName,logoUrl:brandLogo,brandColor:firmSettings.brandColor }} today={todayDate}
          onClose={() => setStatementKey("")} onOpenMoney={(intent) => { if (intent.entry && isLinkedGlassEntry(intent.entry.id)) { showToast("Bu ödeme Cam Siparişi → Camcı Borç bölümünden yönetilir.", "warning"); return; } if(intent.entry?.chequeId){showToast("Çek/senet bağlı hareket, Çek / Senet ekranından yönetilir.","warning");return;} setMoneyIntent(intent); }} onDeleteEntry={deleteFinanceEntry} />
      )}
      {moneyIntent && viewMode === "member" && financeEnabled && (
        <MoneyDialog intent={moneyIntent.entry ? {...moneyIntent,installment:financeExtras.installments.find(item=>item.id===moneyIntent.entry?.installmentId||item.paidEntryId===moneyIntent.entry?.id)} : moneyIntent}
          installmentLimit={(() => { const id=moneyIntent.installment?.id || moneyIntent.entry?.installmentId; const plan=financeExtras.installments.find(item=>item.id===id || (!!moneyIntent.entry?.id&&item.paidEntryId===moneyIntent.entry.id)); return plan ? installmentRemaining(plan,effectiveLedger,moneyIntent.entry?.id) : undefined; })()} jobs={receivables.jobs} customers={financeCustomers} accounts={financeAccounts} defaultAccountId={financeDefaultAccountId}
          vatEnabled={Boolean(firmSettings.financeVatEnabled)} defaultVatRate={Number(firmSettings.financeDefaultVatRate ?? 20)} today={todayDate} receipts={financeReceipts}
          onSave={saveFinanceRecord} onClose={() => setMoneyIntent(null)} showToast={showToast}
          parties={financeExtras.parties} chequeAccountId={financeChequeAccountId} lockedUntil={financeLockedUntil} receiptPrefix={String(firmSettings.financeReceiptPrefix || "MKB")}
          existingDocNos={allFinanceEntries.map((item) => item.documentNo || "")} />
      )}
      </Suspense>

      {projectDoc && viewMode==="member" && (memberTab==="pending"||memberTab==="approved") && (()=>{const q=quotes.find(q=>String(q.id)===projectDoc.quoteId);return q?<ProjectDocumentDialog key={projectDoc.kind+":"+projectDoc.quoteId} kind={projectDoc.kind} quote={q} firm={manufacturingFirm} totals={quoteTotalsOf(q)} profit={projectDoc.kind==="cost"?quoteProfitOf(q):undefined} onClose={()=>setProjectDoc(null)}/>:null;})()}
      {pdfQuote && pdfDisplayQuote && pdfTotals && (
        <div className="print-modal-shell fixed inset-0 z-50 bg-slate-950 flex flex-col">
          <button type="button" onClick={closeOverlay} aria-label="Teklif PDF’yi kapat"
            className="print-modal-close no-print inline-flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300">
            <X className="w-4 h-4" />
          </button>
          <div className="print-modal-toolbar no-print bg-slate-900 border-b border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex flex-wrap items-center gap-4 w-full">
              <div className="font-extrabold text-sm text-white">
                {pdfOutputMode === "site" ? "A4 Şantiye / Üretim Çıktısı" : "A4 Müşteri Teklif Formu"} —{" "}
                <span className="text-amber-400">{pdfDisplayQuote.orderCode}</span>
              </div>

              <OutputModeToggle value={pdfOutputMode} disabled={pdfBusy} onChange={(mode) => { setPdfOutputMode(mode); setPdfShowUnitPrices(mode === "customer"); }} />

              <details className="ml-disclosure ml-pdf-options"><summary>Çıktı seçenekleri</summary>
              <div className="ml-pdf-options-grid">
              <IOSSwitch
                compact
                disabled={pdfBusy}
                checked={pdfIncludePage2}
                onChange={setPdfIncludePage2}
                label="Ek büyük CAD paftası ekle"
              />

              <IOSSwitch
                compact
                disabled={pdfBusy}
                checked={pdfShowWatermark}
                onChange={setPdfShowWatermark}
                label="Firma Filigranı"
              />

              {pdfOutputMode !== "site" && <IOSSwitch
                compact
                disabled={pdfBusy}
                checked={pdfShowUnitPrices}
                onChange={setPdfShowUnitPrices}
                label="Birim Fiyatları Göster"
              />}

              <IOSSwitch
                compact
                disabled={pdfBusy}
                checked={workshopSettings.pdfGlassWhite}
                onChange={(value) => setWorkshopSettings((prev) => ({ ...prev, pdfGlassWhite: value }))}
                label="PDF'te camları beyaz göster"
              />
              </div>
              </details>
              {pdfIsSite && <p className="text-xs text-slate-300">Fiyatlar, ticari şartlar ve serbest özel notlar dahil edilmez. Özel üretim detaylarını ayrıca teyit edin; WhatsApp’ta alıcıyı siz seçeceksiniz.</p>}
              <span className="text-xs font-semibold text-slate-300">{pdfPages.length} A4 sayfa</span>
              {!!pdfOverflowPages.length && <p role="alert" className="text-xs font-bold text-amber-300">A4 sayfa {pdfOverflowPages.join(", ")} sığmıyor. Eksik belge oluşturulmaz; uzun alanları kısaltın veya ayrı teklif hazırlayın.</p>}
            </div>
          </div>
          <p className="pdf-print-overflow-warning">Belge yazdırılmadı: A4 içeriği sığmıyor. Teklifi kontrol edip yeniden hazırlayın.</p>

          <div className="print-scroll-body flex-1 overflow-y-auto py-6 px-3 flex justify-center">
            <A4PreviewFit>
            <div id="a4-print-root" className="flex flex-col items-center gap-6" style={documentCssVariables(firmSettings.brandColor) as React.CSSProperties}>
              {pdfPages.map((page, pageIndex) => page.kind !== "cad" ? (
              <div key={pageIndex} data-quote-page={page.kind} className={`a4-sheet quote-soft-sheet relative w-[210mm] h-[288mm] bg-white text-slate-900 px-[11mm] py-[9mm] shadow-2xl flex flex-col gap-3 overflow-hidden ${pageIndex ? "a4-page-break" : ""}`}>
                {pdfShowWatermark && (
                  <FirmWatermark
                    documentPage
                    logoUrl={brandLogo}
                    watermarkText={pdfCompany.watermarkText}
                  />
                )}

                <div className="relative z-10 space-y-2.5 flex-none quote-document-flow" data-quote-flow>
                  {/* 1. ÜST ANTET */}
                  <DocumentAntet companyName={pdfCompany.companyName} companyPhone={pdfCompany.phone} contactName={pdfCompany.ownerName} companyAddress={pdfCompany.address} logoUrl={brandLogo} title={pdfIsSite?"ÜRETİM ÇIKTISI":"TEKLİF FORMU"} date={pdfDisplayQuote.date} code={pdfDisplayQuote.orderCode} badge={pdfIsSite?"ŞANTİYE / ÜRETİM ÇIKTISI":undefined} />

                  {page.kind === "quote" && <>
                  {/* 2. MÜŞTERİ BİLGİLERİ & PROJE BİLGİLERİ */}
                  <div className="grid grid-cols-2 gap-6 text-[10.5px] pt-0.5">
                    <div>
                      <div className="font-extrabold text-slate-900 border-b border-amber-400 pb-0.5 mb-1.5">
                        Müşteri Bilgileri
                      </div>
                      <div className="grid grid-cols-12 gap-y-0.5">
                        <span className="col-span-4 text-slate-500 font-semibold">Ad Soyad</span>
                        <span className="col-span-8 font-bold text-slate-900">
                          {pdfDisplayQuote.customerName}
                        </span>
                        <span className="col-span-4 text-slate-500 font-semibold">Telefon</span>
                        <span className="col-span-8 font-semibold text-slate-800">
                          {formatPhoneDisplay(pdfDisplayQuote.customerPhone) || pdfDisplayQuote.customerPhone || "-"}
                        </span>
                        <span className="col-span-4 text-slate-500 font-semibold">Adres</span>
                        <span className="col-span-8 font-semibold text-slate-800">
                          {pdfDisplayQuote.customerAddress || "-"}
                        </span>
                      </div>
                    </div>

                    <div>
                      <div className="font-extrabold text-slate-900 border-b border-amber-400 pb-0.5 mb-1.5">
                        Proje Bilgileri
                      </div>
                      <div className="grid grid-cols-12 gap-y-0.5">
                        <span className="col-span-4 text-slate-500 font-semibold">Proje Adı</span>
                        <span className="col-span-8 font-bold text-slate-900">
                          {pdfDisplayQuote.projectTitle}
                        </span>
                        <span className="col-span-4 text-slate-500 font-semibold">
                          Sipariş Kodu
                        </span>
                        <span className="col-span-8 font-bold text-slate-900">
                          {pdfDisplayQuote.orderCode}
                        </span>
                        <span className="col-span-4 text-slate-500 font-semibold">{pdfOutputMode === "site" ? "Teslim" : "Geçerlilik"}</span>
                        <span className="col-span-8 font-semibold text-slate-800">
                          {pdfOutputMode === "site"
                            ? (readQuoteDeliveryDate(pdfDisplayQuote) ? readQuoteDeliveryDate(pdfDisplayQuote).split("-").reverse().join(".") : "Belirtilmedi")
                            : <>{pdfQuote.showValidity ? `${pdfQuote.validityDays} Gün` : "Standart"} • {pdfQuote.vatIncluded ? `%${pdfEffectiveVatRate} KDV Dahil` : "KDV Hariç"}</>}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 3. RENKLİ PROJE DETAY TABLOSU */}
                  <div className="border border-slate-400 rounded overflow-hidden">
                    <div className="bg-[var(--document-band)] text-[var(--document-band-text)] text-center font-extrabold text-[10.5px] py-1 tracking-widest uppercase">
                      PROJE DETAY{pdfPages.filter(p => p.kind === "quote").length > 1 && ` · Cephe ${page.start + 1}–${page.start + page.items.length}`}
                    </div>
                    <table className="w-full text-[10px] border-collapse">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-400 text-slate-800 font-extrabold">
                          <th className="py-1.5 px-2 text-left border-r border-slate-300">
                            SİSTEM ADI
                          </th>
                          <th className="py-1.5 px-2 text-center border-r border-slate-300 w-14">
                            ADET
                          </th>
                          <th className="py-1.5 px-2 text-right border-r border-slate-300 w-20">
                            ALAN
                          </th>
                          {pdfOutputMode !== "site" && pdfShowUnitPrices && (
                            <th className="py-1.5 px-2 text-right border-r border-slate-300 w-24">
                              BİRİM FİYAT
                            </th>
                          )}
                          <th className="py-1.5 px-2 text-right w-28">{pdfOutputMode === "site" ? "ÖLÇÜ" : "TOPLAM"}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {page.items.map((it, idx) => {
                          const rowM2 = (it.widthCm * it.heightCm * it.quantity) / 10000;
                          const rowTotal = pdfIsSite ? 0 : calcQuoteLineTotal(it,resolveQuoteRoundingPolicy(pdfQuote.pricingPolicy));
                          return (
                            <tr
                              key={it.id}
                              className="bg-[var(--document-soft)] border-b border-slate-300"
                            >
                              <td className="py-1.5 px-2 border-r border-slate-300">
                                <div className="font-extrabold text-slate-950">
                                  {page.start + idx + 1}. {it.seriesName}<span className="font-medium"> · {it.facadeName}</span>
                                </div>
                                {(workshopSettings.pdfShowProjectFeatures || pdfOutputMode === "site") && <div className="text-slate-700 text-[9.5px]">
                                  * {it.glassColor} {it.glassShortLabel || it.glassType} •{" "}
                                  {Number(it.widthCm) * 10}×{Number(it.heightCm) * 10} mm ({it.panels} Cam) • {openingSummary(it.mechType, it.openingDirection, it.motorized)}
                                  {pdfOutputMode === "site" ? ` • En ${Number(it.widthCm) * 10} × Boy ${Number(it.heightCm) * 10} × ${it.quantity} Adet` : ""}
                                </div>}
                                {(workshopSettings.pdfShowProjectFeatures || pdfOutputMode === "site") && <div className="text-slate-700 text-[9.5px]">
                                  * {it.aluminumColor} •{" "}
                                  {it.motorized ? "Motorlu & Kumandalı" : "Manuel Sistem"}
                                  {it.holeNote || it.hole ? ` • Delik: ${it.holeNote || it.hole}` : ""}
                                </div>}
                              </td>
                              <td className="py-1.5 px-2 border-r border-slate-300 text-center font-bold text-slate-900">
                                {it.quantity}
                              </td>
                              <td className="py-1.5 px-2 border-r border-slate-300 text-right font-bold text-slate-900">
                                {rowM2.toFixed(2)} m²
                              </td>
                              {pdfOutputMode !== "site" && pdfShowUnitPrices && (
                                <td className="py-1.5 px-2 border-r border-slate-300 text-right font-semibold text-slate-800">
                                  ₺{Number(it.unitPrice || 0).toLocaleString("tr-TR")}
                                </td>
                              )}
                              <td className="py-1.5 px-2 text-right font-extrabold text-slate-950">
                                {pdfOutputMode === "site" ? `${Number(it.widthCm) * 10}×${Number(it.heightCm) * 10}×${it.quantity}` : `₺${rowTotal.toLocaleString("tr-TR")}`}
                              </td>
                            </tr>
                          );
                        })}

                        {page.totals && !pdfIsSite && <tr className="border-b border-slate-300 bg-white">
                          <td
                            colSpan={pdfShowUnitPrices ? 3 : 2}
                            className="py-1 px-2 border-r border-slate-300"
                          />
                          <td className="py-1 px-2 text-right font-bold text-slate-600 border-r border-slate-300 text-[9.5px]">
                            ARA TOPLAM
                          </td>
                          <td className="py-1 px-2 text-right font-extrabold text-slate-900">
                            ₺{pdfTotals.subtotal.toLocaleString("tr-TR")}
                          </td>
                        </tr>}

                        {page.totals && !pdfIsSite && pdfTotals.discountAmount > 0 && (
                          <tr className="border-b border-slate-300 bg-white">
                            <td
                              colSpan={pdfShowUnitPrices ? 3 : 2}
                              className="py-1 px-2 border-r border-slate-300"
                            />
                            <td className="py-1 px-2 text-right font-bold text-emerald-700 border-r border-slate-300 text-[9.5px]">
                              İSKONTO (%{pdfQuote.discountPercent})
                            </td>
                            <td className="py-1 px-2 text-right font-extrabold text-emerald-700">
                              -₺{pdfTotals.discountAmount.toLocaleString("tr-TR")}
                            </td>
                          </tr>
                        )}

                        {page.totals && !pdfIsSite && pdfQuote.vatIncluded && <tr className="border-b border-slate-300 bg-white"><td colSpan={pdfShowUnitPrices ? 3 : 2} className="py-1 px-2 border-r border-slate-300" /><td className="py-1 px-2 text-right font-bold text-sky-700 border-r border-slate-300 text-[9.5px]">KDV (%{pdfEffectiveVatRate})</td><td className="py-1 px-2 text-right font-extrabold text-sky-700">₺{pdfTotals.vatAmount.toLocaleString("tr-TR")}</td></tr>}
                        {page.totals && <tr className="bg-[var(--document-code-bg)] text-[var(--document-accent)]">
                          <td className="py-1.5 px-2 text-right font-bold text-[var(--document-accent)] border-r border-[var(--document-code-line)]">
                            TOPLAM ALAN
                          </td>
                          <td
                            colSpan={2}
                            className="py-1.5 px-2 text-center font-black text-[var(--document-accent)] border-r border-[var(--document-code-line)]"
                          >
                            {pdfTotals.totalArea.toFixed(2)} m²
                          </td>
                          {pdfOutputMode !== "site" && pdfShowUnitPrices && (
                            <td className="py-1.5 px-2 text-right font-bold text-[var(--document-accent)] border-r border-[var(--document-code-line)] text-[9.5px]">
                              TOPLAM TUTAR
                            </td>
                          )}
                          <td className="py-1.5 px-2 text-right font-black text-xs text-[var(--document-accent)]">
                            {pdfOutputMode === "site" ? "ÜRETİM" : `₺${pdfTotals.grandTotal.toLocaleString("tr-TR")}`}
                          </td>
                        </tr>}
                      </tbody>
                    </table>
                  </div>

                  {/* Each sheet has a readable drawing of precisely its own elevations. */}
                  {!!page.items.length && <ISOTechnicalCADDrawing items={page.items.map((item, i) => ({ ...item, facadeName: "Cephe " + (page.start + i + 1) }))} whiteGlass={workshopSettings.pdfGlassWhite} />}
                  </>}
                </div>

                {/* ALT SABİT BLOK: TEKLİF ŞARTLARI & WHATSAPP DİJİTAL ONAY ŞERİDİ */}
                <div className="relative z-10 flex flex-col flex-1 gap-2 pt-1.5 min-h-0 quote-document-flow" data-quote-flow>
                  {"terms" in page && page.terms !== undefined && !pdfIsSite && <div className="border border-slate-300 rounded flex-none">
                    <div className="bg-[#e8eef1] px-3 py-1 text-center font-extrabold text-[10px] text-slate-800 border-b border-slate-300 tracking-wider">
                      TEKLİF ŞARTLARI{page.kind === "terms" ? " · DEVAM" : ""}
                    </div>
                    <div className="p-2.5 flex justify-between items-end gap-4 bg-white/85">
                      <pre className="font-sans text-[9.5px] text-slate-800 whitespace-pre-wrap leading-snug font-medium min-w-0 grow" style={{overflowWrap:"anywhere"}}>
                        {page.terms}
                        {page.signatures && <><br/><strong>{pdfQuote.vatIncluded ? "KDV DAHİL" : "KDV HARİÇ"}</strong></>}
                      </pre>

                      {page.signatures && pdfQuote.showValidity && (
                        <div className="text-right shrink-0">
                          <span className="inline-block px-2.5 py-1 rounded bg-[var(--document-code-bg)] border border-[var(--document-code-line)] text-[9.5px] font-extrabold text-[var(--document-code-text)]">
                            {pdfQuote.validityDays} Gün Geçerlidir
                          </span>
                        </div>
                      )}
                    </div>
                  </div>}

                  {page.signatures && (pdfIsSite ? (
                    <p className="border border-slate-300 rounded px-3 py-2 text-[9.5px] text-slate-700 flex-none">Üretim ve montaj içindir. Ticari şartlar ve özel serbest notlar dahil değildir. Ölçü ve özel delik detaylarını imalattan önce teyit edin.</p>
                  ) : firmSettings.showClassicSignatures ? (
                    <div className="grid grid-cols-2 gap-4 text-[9.5px]">
                      <div className="border border-slate-300 rounded p-2 h-14 flex flex-col justify-between">
                        <span className="font-bold text-slate-800">FİRMA YETKİLİSİ</span>
                        <span className="text-center text-slate-500">
                          {pdfCompany.ownerName} — Kaşe / İmza
                        </span>
                      </div>
                      <div className="border border-slate-300 rounded p-2 h-14 flex flex-col justify-between">
                        <span className="font-bold text-slate-800">MÜŞTERİ ONAYI</span>
                        <span className="text-center text-slate-500">
                          {pdfDisplayQuote.customerName} — Ad Soyad / İmza
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-[var(--document-soft)] border border-[var(--document-code-line)] rounded px-3 py-1.5 text-[9px]">
                      <div className="font-extrabold text-slate-900">DÜZENLEYEN YETKİLİ (ELEKTRONİK TEKLİF)</div>
                      <div className="text-slate-700 mt-0.5"><strong>{pdfCompany.ownerName}</strong> — {pdfCompany.companyName} • Dijital ortamda hazırlanmıştır.</div>
                    </div>
                  ))}

                  <div className="quote-document-footer mt-auto flex-none flex justify-between items-center text-[8.5px] text-slate-500">
                    <span className="quote-footer-company">{pdfCompany.companyName} • Cametrik Cam Balkon Yazılımı</span>
                    <span className="quote-footer-page">Sayfa {pageIndex + 1} / {pdfPages.length}</span>
                  </div>
                </div>
              </div>
              ) : (
                <div key={pageIndex} data-quote-page="cad" className="a4-sheet a4-page-break relative w-[210mm] h-[288mm] bg-white text-slate-900 px-[11mm] py-[9mm] shadow-2xl flex flex-col justify-between overflow-hidden">
                  {pdfShowWatermark && (
                    <FirmWatermark
                      documentPage
                      logoUrl={brandLogo}
                      watermarkText={pdfCompany.watermarkText}
                    />
                  )}

                  <div className="relative z-10 space-y-4 flex-none quote-document-flow" data-quote-flow>
                    <DocumentAntet companyName={pdfCompany.companyName} companyPhone={pdfCompany.phone} contactName={pdfCompany.ownerName} companyAddress={pdfCompany.address} logoUrl={brandLogo} title="CEPHE PAFTASI" date={pdfDisplayQuote.date} code={pdfDisplayQuote.orderCode} badge={`PAFTA T-${String(pageIndex+1).padStart(2,"0")}`} />
                    <div className="flex justify-between items-start gap-2 border-b border-slate-300 pb-1">
                      <div className="min-w-0">
                        <div className="text-[9px] font-bold tracking-wide text-slate-600 uppercase">ISO 128 &amp; TS EN 12519 İMALAT VE MONTAJ DETAY PAFTASI</div>
                        <h2 className="text-xs font-bold text-slate-950 uppercase">{pdfDisplayQuote.customerName} — CEPHE GÖRÜNÜŞ &amp; KESİT PROJESİ</h2>
                      </div>
                      <div className="text-[9px] text-right text-slate-600 whitespace-nowrap">BİRİM: mm • ÖLÇEK: ORANTILI</div>
                    </div>

                    <ISOTechnicalCADDrawing items={page.items.map((item, i) => ({ ...item, facadeName: "Cephe " + (page.start + i + 1) }))} largeMode whiteGlass={workshopSettings.pdfGlassWhite} />
                  </div>

                  <div className="relative z-10 border border-slate-300 grid grid-cols-4 text-[10px] quote-document-flow flex-none" data-quote-flow>
                    <div className="p-3 border-r border-slate-300">
                      <div className="font-bold text-slate-500">YÜKLENİCİ FİRMA</div>
                      <div className="font-black text-xs text-slate-950 mt-0.5">
                        {pdfCompany.companyName}
                      </div>
                      <div className="text-slate-600 mt-0.5">{pdfCompany.address}</div>
                    </div>
                    <div className="p-3 border-r border-slate-300">
                      <div className="font-bold text-slate-500">PROJE / MÜŞTERİ</div>
                      <div className="font-black text-xs text-slate-950 mt-0.5">
                        {pdfDisplayQuote.customerName}
                      </div>
                      <div className="text-slate-600 mt-0.5">
                        {pdfDisplayQuote.customerAddress || "-"}
                      </div>
                    </div>
                    <div className="p-3 border-r border-slate-300">
                      <div className="font-bold text-slate-500">TEKLİF &amp; TARİH</div>
                      <div className="font-black text-xs text-slate-950 mt-0.5">
                        {pdfDisplayQuote.orderCode}
                      </div>
                      <div className="text-slate-600 mt-0.5">{pdfDisplayQuote.date}</div>
                    </div>
                    <div className="p-3">
                      <div className="font-bold text-slate-500">CAD MOTORU</div>
                      <div className="font-black text-xs text-slate-950 mt-0.5">Cametrik CAD</div>
                      <div className="quote-footer-page text-slate-600 mt-0.5">Sayfa {pageIndex + 1} / {pdfPages.length}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            </A4PreviewFit>
          </div>

          <div className="print-modal-actions no-print">
            {!preparedPdf && <button
              type="button"
              onClick={() => void exportQuotePdfNow()}
              disabled={pdfBusy || !!pdfOverflowPages.length}
              aria-busy={pdfBusy}
              className="print-pdf-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold shadow-lg transition"
            >
              <Printer className="w-4 h-4" />
              {pdfBusy ? "PDF hazırlanıyor…" : `PDF hazırla (${pdfPages.length} Sayfa)`}
            </button>}
            {preparedPdf && <PreparedPdfActions key={preparedPdf.name+pdfGenerationRef.current} file={preparedPdf} disabled={pdfBusy||!!pdfOverflowPages.length} primaryClass="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold" secondaryClass="min-h-[44px] px-3 py-2 rounded-xl bg-slate-700 text-xs font-bold text-white" onStatus={(status)=>{if(preparedPdfGeneration===pdfGenerationRef.current)setPdfStatus(status);}}/>}
            <button type="button" className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-700 text-xs font-bold text-white" disabled={pdfBusy||!!pdfOverflowPages.length} onClick={() => { try { printQuoteFallback(); } catch { setPdfStatus("A4 içeriği sığmıyor; belge yazdırılmadı."); } }}>Yazdır</button>
            {pdfStatus ? <span className="text-[11px] font-semibold text-sky-200" role="status">{pdfStatus}</span> : null}
          </div>
        </div>
      )}
    </div>
  );
}
