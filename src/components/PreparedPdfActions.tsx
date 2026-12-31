import { useState } from "react";
import { Download, MessageCircle } from "lucide-react";
import { downloadPdfFile } from "../lib/glass-order-pdf";
import { canSharePreparedFile, deliverPreparedFileToWhatsApp, whatsappDeliveryStatus, WHATSAPP_RECIPIENT_URL, MANUAL_PDF_ATTACHMENT, pdfShareDevice, manualPdfShareGuide, allowWhatsAppWebFallback } from "../lib/prepared-file-share";

/** A native share sheet is only offered when the browser supports this File.
 * Otherwise the action is a PDF download, never a text-only WhatsApp draft. */
export function PreparedPdfActions({file,disabled=false,internalOnly=false,primaryClass="cf-ghost min-h-[44px]",secondaryClass="cf-ghost min-h-[44px]",onStatus}:{file:File;disabled?:boolean;internalOnly?:boolean;primaryClass?:string;secondaryClass?:string;onStatus?:(status:string)=>void}){
  const [failedFile,setFailedFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[note,setNote]=useState<{file:File;text:string}|null>(null),[downloadedFile,setDownloadedFile]=useState<File|null>(null);
  const target=typeof navigator==="undefined"?null:navigator;
  const device=pdfShareDevice(target);
  // Internal cost reports may be downloaded for the firm, but must never be
  // offered to the external share sheet or WhatsApp fallback.
  const native=!internalOnly&&failedFile!==file&&canSharePreparedFile(target,file);
  const status=note?.file===file?note:null;
  const notify=(text:string)=>{setNote({file,text});onStatus?.(text);};
  const share=()=>{
    if(disabled||busy||!native)return;
    setBusy(true);
    void deliverPreparedFileToWhatsApp(navigator,file,file.name,downloadPdfFile).then(r=>{
      if(r.status==="native-failed")setFailedFile(file);
      if(r.status==="download-started")setDownloadedFile(file);
      notify(whatsappDeliveryStatus(r));
    }).finally(()=>setBusy(false));
  };
  const download=()=>{
    if(disabled||busy)return;
    try{downloadPdfFile(file);setDownloadedFile(file);notify(internalOnly?"Firma içi PDF indirmesi başlatıldı. Müşteriye göndermeyin.":MANUAL_PDF_ATTACHMENT);}catch{notify("İndirme başlatılamadı; PDF İndir’i tekrar deneyin.");}
  };
  return <div className="flex flex-wrap items-center gap-2" aria-label={internalOnly?"Firma içi PDF seçenekleri":"PDF paylaşım seçenekleri"}>
    {native&&<button type="button" className={primaryClass} disabled={disabled||busy} aria-busy={busy} onClick={share}><MessageCircle className="inline w-4 h-4 mr-1"/>{busy?"Paylaşım açılıyor…":"WhatsApp’ta PDF paylaş"}</button>}
    <button type="button" className={native?secondaryClass:primaryClass} disabled={disabled||busy} onClick={download}><Download className="inline w-4 h-4 mr-1"/> PDF İndir</button>
    {!internalOnly&&downloadedFile===file&&!disabled&&!busy&&allowWhatsAppWebFallback(device)&&<a className={secondaryClass} href={WHATSAPP_RECIPIENT_URL} target="_blank" rel="noreferrer noopener">WhatsApp Web’i aç (belgeyi elle ekle)</a>}
    {(!onStatus||!status)&&<p className="basis-full text-xs text-slate-400" role="status">{status?.text??(internalOnly?"Yalnızca firma içi kullanım için indirin. Bu belge müşteri teklifinden ayrıdır.":native?"Paylaşım ekranından WhatsApp ve alıcıyı seçin; gerçek PDF ekini kontrol edin.":"Bu tarayıcı dosya paylaşımını desteklemiyor. PDF’yi indirip belge olarak paylaşın.")}</p>}
    {!internalOnly&&!native&&!allowWhatsAppWebFallback(device)&&<div className="basis-full rounded-lg border border-slate-500/30 p-3 text-xs" aria-label="Tablette PDF gönderme">
      <strong>WhatsApp uygulamasından gönder</strong>
      <p>{downloadedFile===file?"İnen PDF’yi paylaşın.":"Önce PDF İndir’e dokunun."} {manualPdfShareGuide(device)}</p>
      {downloadedFile===file&&<p className="break-all">Dosya: {file.name}</p>}
      <p>WhatsApp Web’e yönlendirme yapılmaz.</p>
      {(device==="android"||device==="tablet")&&<p>Doğrudan paylaşım için Chrome’da “Masaüstü site”yi kapatıp sayfayı yenilemeyi deneyin.</p>}
    </div>}
  </div>;
}
