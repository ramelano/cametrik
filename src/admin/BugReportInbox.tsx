import React, { useEffect, useState } from "react";
import { adminApi } from "../lib/admin-api";
import { bugReportScreens, bugReportStatuses, type BugReport, type BugReportStatus } from "../lib/bug-report";
import "../components/bug-report.css";

const PAGE_SIZE = 50;
export default function BugReportInbox({ firms }: { firms: {id:string;companyName:string}[] }) {
  const [reports, setReports] = useState<BugReport[]>([]);
  const [newCount, setNewCount] = useState<number | null>(null);
  const [status, setStatus] = useState<BugReportStatus | "all">("all");
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    adminApi.bugReports(status, offset).then(data => { if (active) { setReports(data.reports); setNewCount(data.newCount); } }).catch(e => { if (active) { setReports([]); setNewCount(null); setError(e instanceof Error ? e.message : "Bildirimler yüklenemedi."); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status, offset, revision]);
  async function update(report:BugReport, next:BugReportStatus) {
    if (updating || loading || report.status === next) return;
    setUpdating(report.id); setError("");
    try {
      await adminApi.updateBugReport(report.id, next);
      setReports(old => old.map(row => row.id === report.id ? {...row,status:next} : row));
      setRevision(n=>n+1);
    } catch(e) { setError(e instanceof Error ? e.message : "Durum güncellenemedi."); }
    finally { setUpdating(null); }
  }
  return <section className="admin-card" aria-label="Bildirilen hatalar">
    <div className="admin-card-head"><div><h2>Bildirilen Hatalar</h2><p>Üyelerin gönderdiği hata açıklamaları ve teknik ekran/sürüm bilgisi.</p></div><button type="button" className="admin-ghost" disabled={loading || Boolean(updating)} onClick={()=>setRevision(n=>n+1)}>Yenile</button></div>
    <p role="status" className="text-sm font-bold">Yeni bildirim: {newCount === null ? "—" : newCount}</p>
    <div className="bug-inbox-controls"><label>Duruma göre filtrele <select value={status} disabled={Boolean(updating)} onChange={e=>{setStatus(e.target.value as BugReportStatus | "all");setOffset(0);}}><option value="all">Tümü</option>{Object.entries(bugReportStatuses).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label></div>
    {error && <p role="alert" className="member-bug-error">{error}</p>}
    {loading ? <p role="status">Bildirimler yükleniyor…</p> : !error && reports.length===0 ? <p role="status">Bu sayfada bildirim yok.</p> : null}
    <div className="bug-inbox-list">{!loading && reports.map(report=><article key={report.id} className="bug-inbox-report">
      <strong>{firms.find(f=>f.id===report.tenant_id)?.companyName || `Firma · ${report.tenant_id}`}</strong>
      <div className="text-xs">{new Date(report.created_at).toLocaleString("tr-TR")} · {bugReportScreens[report.screen] || "Bilinmiyor"} · Sürüm: {report.app_version}</div>
      <p className="bug-inbox-description">{report.description}</p>
      <div className="bug-inbox-controls"><label>Durum <select aria-label={`Bildirim durumu ${report.id}`} value={report.status} disabled={loading || Boolean(updating)} onChange={e=>void update(report,e.target.value as BugReportStatus)}>{Object.entries(bugReportStatuses).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>{updating===report.id && <span role="status">Kaydediliyor…</span>}</div>
    </article>)}</div>
    <nav className="bug-inbox-controls" aria-label="Bildirim sayfaları">
      <button className="admin-ghost" type="button" disabled={loading || Boolean(updating) || offset===0} onClick={()=>setOffset(n=>Math.max(0,n-PAGE_SIZE))}>Önceki</button>
      <span>Sayfa {offset/PAGE_SIZE+1}</span>
      <button className="admin-ghost" type="button" disabled={loading || Boolean(updating) || reports.length<PAGE_SIZE} onClick={()=>setOffset(n=>n+PAGE_SIZE)}>Sonraki</button>
    </nav>
  </section>;
}
