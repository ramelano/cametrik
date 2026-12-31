import {useEffect,useMemo,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {X,FileText} from "lucide-react";
import {PreparedPdfActions} from "./PreparedPdfActions";
import {generateSectionPdf} from "../finance/finance-pdf";
import {projectDocumentContent,projectDocumentFields,projectDocumentLabels,projectDocumentFilename,type ProjectDocumentKind,type ProjectDocumentFields} from "../lib/project-documents";
import type {DocumentFirm} from "../lib/document-style";
import type {QuoteRecord} from "../lib/quote-workflow";
import type {ProfitTotals,studioProfit} from "../lib/studio-profit";

export function ProjectDocumentDialog({kind,quote,firm,totals,profit,onClose}:{kind:ProjectDocumentKind;quote:QuoteRecord;firm:DocumentFirm;totals:ProfitTotals;profit?:ReturnType<typeof studioProfit>;onClose:()=>void}){
  const [fields,setFields]=useState(()=>projectDocumentFields(quote,kind));
  const [prepared,setPrepared]=useState<{key:string;file:File}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const dialog=useRef<HTMLDivElement>(null),close=useRef<HTMLButtonElement>(null),generation=useRef(-1);
  const {content,validation}=useMemo(()=>{try{return {content:projectDocumentContent(kind,quote,firm,totals,fields,profit),validation:""};}catch(e){return {content:null,validation:e instanceof Error?e.message:"Belge oluşturulamadı."};}},[kind,quote,firm,totals,fields,profit]);
  const key=JSON.stringify(content);
  const keyRef=useRef(key);keyRef.current=key;
  const ready=prepared?.key===key?prepared.file:null;
  const [preview,setPreview]=useState<{file:File;url:string}|null>(null);
  useEffect(()=>{if(!ready){setPreview(null);return;}const url=URL.createObjectURL(ready);setPreview({file:ready,url});return()=>URL.revokeObjectURL(url);},[ready]);
  useEffect(()=>{const previous=document.activeElement as HTMLElement|null;close.current?.focus();return()=>{generation.current++;if(previous?.isConnected)previous.focus();};},[]);
  const input=(name:keyof ProjectDocumentFields,label:string,type="text")=><label key={name} className="block text-xs font-semibold">{label}{type==="textarea"?<textarea rows={3} maxLength={1500} className="w-full min-h-[44px] rounded-xl border border-slate-600 bg-slate-950 p-3 text-white mt-1" value={fields[name]} onChange={e=>setFields(p=>({...p,[name]:e.target.value}))}/>:<input type={type} maxLength={250} className="w-full min-h-[44px] rounded-xl border border-slate-600 bg-slate-950 p-3 text-white mt-1" value={fields[name]} onChange={e=>setFields(p=>({...p,[name]:e.target.value}))}/>}</label>;
  const prepare=async()=>{if(busy||!content)return;setBusy(true);setError("");const request=++generation.current;try{const file=await generateSectionPdf(content,projectDocumentFilename(kind,quote.orderCode));if(request===generation.current&&keyRef.current===key)setPrepared({key,file});}catch(e){if(request===generation.current)setError(e instanceof Error?e.message:"PDF hazırlanamadı.");}finally{if(request===generation.current)setBusy(false);}};
  return createPortal(<div className="no-print fixed inset-0 z-[100] bg-black/60 flex items-center justify-center p-3" onClick={e=>{if(e.target===e.currentTarget)onClose();}}><div ref={dialog} role="dialog" aria-modal="true" aria-label={projectDocumentLabels[kind]} className="max-w-xl min-w-0 w-full max-h-[90dvh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-600 p-4 space-y-4 text-slate-100" onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();onClose();}if(e.key==="Tab"){const controls=[...dialog.current!.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),textarea:not([disabled])')];if(e.shiftKey&&document.activeElement===controls[0]){e.preventDefault();controls.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===controls.at(-1)){e.preventDefault();controls[0]?.focus();}}}}>
    <header className="flex justify-between gap-3"><div className="min-w-0 break-words"><h2 className="text-lg font-bold">{projectDocumentLabels[kind]}</h2><p className="text-xs text-slate-400">{quote.orderCode} · {quote.customerName}</p></div><button type="button" ref={close} aria-label="Belgeyi kapat" className="cf-ghost min-w-[44px] min-h-[44px] shrink-0" onClick={onClose}><X className="w-5 h-5"/></button></header>
    {kind==="agreement"&&<><p className="text-xs">Müşteri ve teklif bilgileri otomatik gelir. İmzalanmadan önce şartları tamamlayın.</p>{input("payment","Ödeme şekli / planı")}{input("deliveryDate","Planlanan teslim tarihi","date")}{input("warranty","Garanti koşulları / süresi")}{input("terms","Ek şartlar (isteğe bağlı)","textarea")}</>}
    {kind==="delivery"&&<><p className="text-xs">Tutanak imza alanlarıyla hazırlanır, iş durumu değişmez.</p>{input("measured","Saha ölçümü")}{input("deliveryMethod","Teslim şekli")}{input("deliveryDate","Teslim tarihi","date")}{input("workDone","Yapılan işlem","textarea")}{input("notes","Kontrol / eksik / not","textarea")}</>}
    {kind==="cost"&&<div className="rounded-xl border border-amber-500/40 p-3 text-sm"><strong>Yalnızca firma içi</strong><p>KDV hariç satış, maliyet ve tahmini kâr; kayıtlı teklif verileri kullanılır. Müşteriye göndermeyin.</p></div>}
    {validation&&<p role="alert" className="text-rose-400">{validation}</p>}{error&&<p role="alert" className="text-rose-400">{error}</p>}
    {!ready&&<button type="button" disabled={busy||!content} className="cf-primary min-h-[44px] w-full" aria-busy={busy} onClick={()=>void prepare()}><FileText size={16}/>{busy?"PDF hazırlanıyor…":"PDF hazırla"}</button>}
    {ready&&<><p role="status">PDF hazır.</p><PreparedPdfActions file={ready} internalOnly={kind==="cost"} primaryClass="cf-primary min-h-[44px]" secondaryClass="cf-ghost min-h-[44px]"/>{preview?.file===ready&&<a href={preview.url} target="_blank" rel="noopener noreferrer" className="cf-ghost min-h-[44px] inline-flex items-center">PDF önizle / yazdır</a>}</>}
  </div></div>,document.querySelector('.lg-root[data-lg-view="member"]')??document.body);
}
