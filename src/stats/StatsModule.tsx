import React, { useMemo, useState } from "react";
import { STATS_PERIODS, computeWorkshopStats, type StatsPeriod } from "../lib/workshop-stats";
import type { FinanceInstallment } from "../finance/model";
import type { GlassOrder, GlassOrderPayment, GlassSupplierPrice } from "../lib/glass-order";
import "./stats.css";
import { ComparisonBars } from "../components/ComparisonBars";

type QuoteLike = {
  id?: unknown;
  orderCode?: unknown;
  customerName?: unknown;
  status?: unknown;
  date?: unknown;
  projectTitle?: unknown;
  discountPercent?: unknown;
  vatIncluded?: unknown;
  vatRate?: unknown;
  items?: Array<Record<string, unknown>>;
};

type EntryLike = {
  id?: unknown;
  kind?: unknown;
  amount?: unknown;
  date?: unknown;
  dueDate?: unknown;
  isClosed?: unknown;
  customerName?: unknown;
  quoteCode?: unknown;
  vatRate?: unknown;
  installmentId?: unknown;
};

type Props = {
  quotes: QuoteLike[];
  entries: EntryLike[];
  glassOrders: GlassOrder[];
  glassPrices: GlassSupplierPrice[];
  glassPayments: GlassOrderPayment[];
  vatRate: number;
  receivables: Array<{ customerName?: string; quoteCode?: string; remaining?: number; date?: unknown; deliveryDate?: unknown }>;
  installments: FinanceInstallment[];
  formatMoney: (value: number) => string;
};

function MonthChart({ rows, formatMoney }: { rows: Array<{ key: string; label: string; revenue: number; collected: number }>; formatMoney: (value: number) => string }) {
  return <ComparisonBars points={rows.map(row => ({ key: row.key, label: row.label, a: row.revenue, b: row.collected }))} first="KDV hariç satış" second="Para girişleri" formatMoney={formatMoney}/>;
}

function SpecBars({ rows }: { rows: Array<{ name: string; m2: number }> }) {
  const max = Math.max(1, ...rows.map((row) => row.m2));
  if (!rows.length) return <p className="ws-empty">Bu dönemde cam siparişi yok.</p>;
  return (
    <ul className="ws-spec-list">
      {rows.map((row) => (
        <li key={row.name}>
          <span>{row.name}</span>
          <b>{row.m2.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} m²</b>
          <div className="ws-spec-track"><i style={{ width: `${Math.max(0, (row.m2 / max) * 100)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export function StatsModule({ quotes, entries, glassOrders, glassPrices, glassPayments, vatRate, receivables, installments, formatMoney }: Props) {
  const [period, setPeriod] = useState<StatsPeriod>("month");
  const [report, setReport] = useState("overview");
  const stats = useMemo(
    () => computeWorkshopStats({ quotes, entries, glassOrders, glassPrices, glassPayments, period, vatRate, receivables, installments }),
    [quotes, entries, glassOrders, glassPrices, glassPayments, period, vatRate, receivables, installments],
  );

  return (
    <section className="ws-page" aria-label="İstatistikler">
      <header className="ws-head lg-glass lg-refract">
        <div>
          <div className="ws-kicker">Atölye özeti</div>
          <h1>Raporlar</h1>
        </div>
        <div className="ws-period" role="group" aria-label="Dönem">
          {STATS_PERIODS.map((item) => (
            <button key={item.id} type="button" aria-pressed={period === item.id} className={period === item.id ? "is-active" : ""} onClick={() => setPeriod(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <nav className="ml-steps" aria-label="Rapor türü">{[["overview","Genel"],["quotes","Teklifler"],["glass","Cam ve tedarik"],["customers","Müşteriler"],["overdue","Alacaklar"]].map(([id,label]) => <button key={id} type="button" aria-current={report === id ? "page" : undefined} onClick={() => setReport(id)}>{label}</button>)}</nav>
      {report === "overview" && <>
      <div className="ws-kpis" role="group" aria-label="Dönem göstergeleri">
        <article className="ws-kpi lg-glass lg-refract"><span>Onaylı satış (KDV hariç)</span><b>{formatMoney(stats.revenue)}</b></article>
        <article className="ws-kpi lg-glass lg-refract"><span>Kayıtlı para girişleri</span><b>{formatMoney(stats.collected)}</b></article>
        <article className="ws-kpi lg-glass lg-refract"><span>Cam maliyeti (KDV hariç)</span><b>{formatMoney(stats.glassCost)}</b></article>
        <article className="ws-kpi lg-glass lg-refract"><span>Kayıtlı maliyet sonrası fark</span><b>{stats.hasRecordedCosts && !stats.missingGlassCostCount && !stats.unknownIssueDateCount ? formatMoney(stats.recordedMargin) : "—"}</b></article>
      </div>

      <article className="ws-card lg-glass lg-refract">
        <h2>Aylık satış ve para girişleri</h2>
        {stats.missingGlassCostCount > 0 && <p className="ws-note" role="status">{stats.missingGlassCostCount} verilmiş cam siparişinin kayıtlı alış fiyatı doğrulanamadı. Cam maliyeti eksik, maliyet sonrası fark gösterilmez. Siparişin gerçek alış fiyatını kontrol edin.</p>}
        {stats.unknownIssueDateCount > 0 && <p className="ws-note" role="status">{stats.unknownIssueDateCount} eski siparişin verilme tarihi bilinmiyor; dönem maliyeti eksik ve maliyet sonrası fark gösterilmez. Tümü döneminde maliyetler dahil edilir.</p>}
        <p className="ws-note">Satışlar teklif tarihine ve kayıtlı KDV oranına göre KDV hariçtir. Para girişleri brüt gerçekleşen tahsilat ve artı düzeltmelerdir; satış ile aynı döneme denk gelmeyebilir.</p>
        <p className="ws-note">Satışların KDV dahil toplamı {formatMoney(stats.grossRevenue)}; diğer kayıtlı giderler {formatMoney(stats.expenses)}. Maliyet kaydı yoksa veya cam maliyeti bilinmiyorsa fark gösterilmez. Fark, satıştan gerçek sipariş verme tarihi dönem içindeki cam siparişlerinin KDV hariç maliyeti ve gerçekleşen diğer giderleri düşer. Bilinmeyen gider KDV’si düşülmez; açık diğer borçları, kaydedilmemiş maliyetleri ve vergi yükünü içermez. Net kâr değildir. İade ve tahsilatlar onaylı teklifin satış tutarını değiştirmez.</p>
        <div className="ws-legend"><span className="is-rev">KDV hariç satış</span><span className="is-col">Para girişleri</span></div>
        <MonthChart rows={stats.monthly} formatMoney={formatMoney} />
      </article></>}

      {report === "quotes" && <article className="ws-card lg-glass lg-refract">
        <h2>Teklif Dönüşüm Analizi</h2>
        <div className="ws-mini">
          <div><span>Verilen</span><b>{stats.given}</b></div>
          <div><span>Onaylanan</span><b>{stats.approvedCount}</b></div>
          <div><span>Bekleyen</span><b>{stats.pendingCount}</b></div>
          <div><span>Dönüşüm</span><b>%{stats.conversionPct.toLocaleString("tr-TR")}</b></div>
        </div>
        <p className="ws-note">Ortalama iş (KDV hariç) {formatMoney(stats.avgJob)}</p>
        <ul className="ws-plain">
          {stats.systems.length === 0 ? <li>Bu dönemde teklif yok.</li> : stats.systems.map((row) => (
            <li key={row.name}><span>{row.name}</span><b>{row.count} teklif • {formatMoney(row.amount)}</b></li>
          ))}
        </ul>
      </article>}

      {report === "glass" && <article className="ws-card lg-glass lg-refract">
        <h2>Cam Tüketimi & Tedarikçi Özeti</h2>
        {stats.missingGlassCostCount > 0 && <p className="ws-note" role="status">{stats.missingGlassCostCount} siparişin kayıtlı maliyeti belirsiz; tutarlar tam değildir.</p>}
        {stats.unknownIssueDateCount > 0 && <p className="ws-note" role="status">{stats.unknownIssueDateCount} eski siparişin verilme tarihi bilinmiyor; dönem sipariş tutarına dahil edilmedi.</p>}
        {stats.unknownGlassDebtCount > 0 && <p className="ws-note" role="status">{stats.unknownGlassDebtCount} güncel siparişin borcu doğrulanamadı.</p>}
        <div className="ws-mini">
          <div><span>Sipariş m²</span><b>{stats.glassM2.toLocaleString("tr-TR", { maximumFractionDigits: 2 })}</b></div>
          <div><span>Sipariş bedeli (KDV dahil)</span><b>{formatMoney(stats.glassPayable)}</b></div>
          <div><span>Dönemde camcıya ödenen</span><b>{formatMoney(stats.glassPaid)}</b></div>
          <div><span>Güncel toplam camcı borcu</span><b>{formatMoney(stats.glassDebt)}</b></div>
        </div>
        <SpecBars rows={stats.glassSpecs} />
      </article>}

      {report === "customers" && <article className="ws-card lg-glass lg-refract">
        <h2>En Çok İş Yapan Müşteriler</h2><p className="ws-note">Onaylanan işlerin KDV hariç tutarları.</p>
        <ul className="ws-plain">
          {stats.topCustomers.length === 0 ? <li>Bu dönemde onaylı iş yok.</li> : stats.topCustomers.map((row) => (
            <li key={row.name}><span>{row.name}</span><b>{row.jobs} iş • {formatMoney(row.revenue)}</b></li>
          ))}
        </ul>
      </article>}

      {report === "overdue" && <article className="ws-card lg-glass lg-refract">
        <h2>Vadesi Geçen Alacaklar</h2>
        <ul className="ws-plain">
          {stats.overdue.length === 0 ? <li>Vadesi geçen alacak yok.</li> : stats.overdue.map((row) => (
            <li key={row.id}><span>{row.customerName}{row.quoteCode ? ` • ${row.quoteCode}` : ""}<small>{row.reason} • {row.dueDate.split("-").reverse().join(".")}</small></span><b>{formatMoney(row.amount)}</b></li>
          ))}
        </ul>
      </article>}
    </section>
  );
}
