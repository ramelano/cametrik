import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {X,Printer} from "lucide-react";
import {PreparedPdfActions} from "../components/PreparedPdfActions";
import {generateFinancePdf, type FinancePdfRequest} from "./finance-pdf";
import {openHtml,openStatement,openTablePdf,receiptHtml} from "./exports";
export function FinancePdfDialog({request,onClose}:{request:FinancePdfRequest;onClose:()=>void}){
  const [file,setFile]=useState<File|null>(null),[error,setError]=useState(""),[attempt,setAttempt]=useState(0),[status,setStatus]=useState("");const dialog=useRef<HTMLDivElement>(null),close=useRef<HTMLButtonElement>(null);
  useEffect(()=>{let active=true;setFile(null);setError("");setStatus("");void generateFinancePdf(request).then(f=>{if(active)setFile(f);}).catch(e=>{if(active)setError(e instanceof Error?e.message:"PDF hazırlanamadı.");});return()=>{active=false;};},[request,attempt]);
  useEffect(()=>{const previous=document.activeElement as HTMLElement|null;close.current?.focus();return()=>{if(previous?.isConnected)previous.focus();};},[]);
  const title=request.kind==="receipt"?"Tahsilat makbuzu":request.kind==="statement"?"Cari hesap ekstresi":request.doc.title;
  const print=()=>{if(request.kind==="table")openTablePdf(request.name,request.doc);else if(request.kind==="statement")openStatement(request.doc);else openHtml(request.name,receiptHtml(request.doc));};
  return createPortal(<div className="fixed inset-0 z-[100] bg-black/60 flex items-center justify-center p-4" onClick={e=>{if(e.target===e.currentTarget)onClose();}}><div ref={dialog} role="dialog" aria-modal="true" aria-label="Muhasebe PDF paylaşımı" className="max-w-lg w-full max-h-[90dvh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-600 p-4 space-y-4 text-slate-100" onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();onClose();}if(e.key==="Tab"){const controls=[...dialog.current!.querySelectorAll<HTMLElement>('button:not([disabled]),a[href]')];if(e.shiftKey&&document.activeElement===controls[0]){e.preventDefault();controls.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===controls.at(-1)){e.preventDefault();controls[0]?.focus();}}}}>
    <header className="flex justify-between gap-3"><div><h2 className="text-lg font-bold">{title}</h2><p className="text-xs text-slate-400">Bu belge finansal bilgiler içerir. Yalnızca yetkili alıcıya gönderin.</p></div><button type="button" ref={close} aria-label="PDF paylaşımını kapat" className="cf-ghost min-h-[44px]" onClick={onClose}><X className="w-5 h-5"/></button></header>
    {error?<div role="alert"><p>{error}</p><button type="button" className="cf-ghost min-h-[44px]" onClick={()=>setAttempt(n=>n+1)}>Yeniden hazırla</button></div>:file?<><p className="text-sm">PDF hazır. WhatsApp veya ayrı indirme seçeneğini kullanın.</p><PreparedPdfActions file={file} primaryClass="min-h-[44px] rounded-xl bg-emerald-500 text-slate-950 font-bold px-3 py-2" secondaryClass="cf-ghost min-h-[44px]" onStatus={setStatus}/></>:<p role="status">PDF hazırlanıyor…</p>}
    {status&&<p role="status" className="text-xs">{status}</p>}
    <button type="button" className="cf-ghost min-h-[44px]" onClick={print}><Printer className="inline w-4 h-4 mr-1"/> Yazdır / Önizle</button>
  </div></div>,document.body);
}
