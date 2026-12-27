// Tek tıkla dışa aktarma menüsü: Excel (.xlsx), CSV ve PDF (yazdır → PDF olarak kaydet).
import React, { useEffect, useRef, useState } from "react";
import { Download, FileSpreadsheet, FileText, Printer } from "lucide-react";
import type { Sheet } from "../lib/xlsx";
import { exportCsv, exportExcel, printCompanyFields, type PrintCompany } from "./exports";

import {FinancePdfDialog} from "./FinancePdfDialog";
import type {FinancePdfRequest} from "./finance-pdf";

export type ExportSpec = { name: string; title: string; subtitle?: string; sheets: Sheet[]; summary?: Array<[string, string]>; note?: string; taxBasis?: string };
export type ExportCompany = PrintCompany;

export function ExportMenu({ build, company, label = "Dışa aktar", disabled = false, compact = false }: { build: () => ExportSpec; company: ExportCompany; label?: string; disabled?: boolean; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pdf,setPdf]=useState<FinancePdfRequest|null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | TouchEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("touchstart", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("touchstart", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const run = (kind: "xlsx" | "csv" | "pdf") => {
    setOpen(false);
    const spec = build();
    if (kind === "xlsx") exportExcel(spec.name, spec.sheets);
    else if (kind === "csv") exportCsv(spec.name, spec.sheets[0]?.rows || []);
    else { const s = spec.sheets[0]; setPdf({kind:"table",name:spec.name,doc:{ title: spec.title, subtitle: spec.subtitle, ...printCompanyFields(company), header: (s?.rows[0] || []).map((h) => String(h ?? "")), rows: (s?.rows || []).slice(1), moneyCols: s?.moneyCols, summary: spec.summary, note: spec.note, taxBasis: spec.taxBasis }}); }
  };
  return (
    <div className="fx-export" ref={ref}>
      <button type="button" className="fx-btn is-ghost is-sm" disabled={disabled} aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)} title={label}>
        <Download className="w-4 h-4" />{!compact && <span>{label}</span>}
      </button>
      {open && (
        <div className="fx-export-menu" role="group" aria-label="Dışa aktarma biçimleri">
          <button type="button" onClick={() => run("xlsx")}><FileSpreadsheet className="w-4 h-4" /><span><b>Excel</b><small>.xlsx — tablo olarak</small></span></button>
          <button type="button" onClick={() => run("csv")}><FileText className="w-4 h-4" /><span><b>CSV</b><small>Diğer programlar için</small></span></button>
          <button type="button" onClick={() => run("pdf")}><Printer className="w-4 h-4" /><span><b>PDF / WhatsApp</b><small>Paylaş, indir veya yazdır</small></span></button>
        </div>
      )}
      {pdf&&<FinancePdfDialog request={pdf} onClose={()=>setPdf(null)}/>}
    </div>
  );
}
