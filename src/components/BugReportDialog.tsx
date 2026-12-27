import React, { useEffect, useRef, useState } from "react";
import { BUG_REPORT_MAX, BUG_REPORT_MIN, bugReportContext, bugReportScreens } from "../lib/bug-report";
import { submitBugReport } from "../lib/member-api";
import { X } from "lucide-react";
import "./bug-report.css";

export default function BugReportDialog({ screen, onClose, onSuccess }: { screen:string; onClose:() => void; onSuccess:() => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState("");
  const context = useRef(bugReportContext(screen));
  const submission = useRef<string | null>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => { if (el?.open) el.close(); };
  }, []);
  const submit = async (e:React.FormEvent) => {
    e.preventDefault();
    if (submitting.current || description.trim().length < BUG_REPORT_MIN) return;
    submitting.current = true;
    setBusy(true); setError("");
    try {
      submission.current ??= crypto.randomUUID();
      await submitBugReport({ submission_id: submission.current, description:description.trim(), ...context.current });
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bildirim gönderilemedi. Lütfen tekrar deneyin.");
      setBusy(false);
      submitting.current = false;
    }
  };
  return <dialog ref={dialog} className="member-bug-dialog" aria-labelledby="member-bug-title" onCancel={e => { e.preventDefault(); if (!submitting.current) onClose(); }}>
    <form onSubmit={submit} className="member-bug-form">
      <header className="flex items-center justify-between gap-2">
        <h2 id="member-bug-title" className="text-lg font-bold">Hata Bildir</h2>
        <button type="button" className="design-icon-btn shrink-0" disabled={busy} aria-label="Hata bildirimini kapat" onClick={onClose}><X size={19} aria-hidden="true" /></button>
      </header>
      <p className="text-sm">Nerede ve ne yaparken sorun yaşadığınızı yazın. Müşteri bilgisi, şifre, telefon numarası veya diğer kişisel verileri eklemeyin.</p>
      <label className="member-bug-label" htmlFor="bug-report-description">Hata açıklaması *</label>
      <textarea id="bug-report-description" autoFocus rows={5} required minLength={BUG_REPORT_MIN} maxLength={BUG_REPORT_MAX} value={description} disabled={busy} onChange={e => { setDescription(e.target.value); submission.current = null; setError(""); }} placeholder="Beklediğiniz ve gerçekleşen sonuç..." aria-describedby="bug-report-hint" />
      <p id="bug-report-hint" className="text-xs">{description.length}/{BUG_REPORT_MAX} karakter · En az {BUG_REPORT_MIN} karakter.</p>
      <div className="member-bug-context text-sm">
        <strong>Yöneticiye gönderilecek teknik bilgiler</strong>
        <span>Ekran: {bugReportScreens[context.current.screen]}</span>
        <span>Sürüm: {context.current.app_version}</span>
        <span className="text-xs">Bildirim firma hesabınızla ilişkilendirilir. Ekran görüntüsü veya oturum verileri eklenmez.</span>
      </div>
      {error && <p role="alert" className="member-bug-error">{error} Bildirim henüz onaylanmadı; açıklamanız korunuyor.</p>}
      <div className="flex justify-end gap-2 flex-wrap">
        <button type="button" className="member-bug-secondary" disabled={busy} onClick={onClose}>Vazgeç</button>
        <button type="submit" className="member-bug-primary" disabled={busy || description.trim().length < BUG_REPORT_MIN}>{busy ? "Gönderiliyor…" : "Yöneticiye gönder"}</button>
      </div>
    </form>
  </dialog>;
}
