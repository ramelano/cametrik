import { useState } from "react";
import { Download, MessageCircle } from "lucide-react";
import { downloadPdfFile } from "../lib/glass-order-pdf";
import { canSharePreparedFile, deliverPreparedFileToWhatsApp, whatsappDeliveryStatus, WHATSAPP_RECIPIENT_URL, MANUAL_PDF_ATTACHMENT } from "../lib/prepared-file-share";

/** A native share sheet is only offered when the browser supports this File.
 * Otherwise the action is a PDF download, never a text-only WhatsApp draft. */
export function PreparedPdfActions({file,disabled=false,primaryClass="cf-ghost min-h-[44px]",secondaryClass="cf-ghost min-h-[44px]",onStatus}:{file:File;disabled?:boolean;primaryClass?:string;secondaryClass?:string;onStatus?:(status:string)=>void}){
  const [failedFile,setFailedFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[note,setNote]=useState<{file:File;text:string}|null>(null),[downloadedFile,setDownloadedFile]=useState<File|null>(null);
  const native=failedFile!==file&&canSharePreparedFile(typeof navigator==="undefined"?null:navigator,file);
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
    try{downloadPdfFile(file);setDownloadedFile(file);notify(MANUAL_PDF_ATTACHMENT);}catch{notify("İndirme başlatılamadı; PDF İndir’i tekrar deneyin.");}
  };
  return <div className="flex flex-wrap items-center gap-2" aria-label="PDF paylaşım seçenekleri">
    {native&&<button type="button" className={primaryClass} disabled={disabled||busy} aria-busy={busy} onClick={share}><MessageCircle className="inline w-4 h-4 mr-1"/>{busy?"Paylaşım açılıyor…":"WhatsApp’ta PDF paylaş"}</button>}
    <button type="button" className={native?secondaryClass:primaryClass} disabled={disabled||busy} onClick={download}><Download className="inline w-4 h-4 mr-1"/> PDF İndir</button>
    {downloadedFile===file&&!disabled&&!busy&&<a className={secondaryClass} href={WHATSAPP_RECIPIENT_URL} target="_blank" rel="noreferrer noopener">WhatsApp Web’i aç (belgeyi elle ekle)</a>}
    {(!onStatus||!status)&&<p className="basis-full text-xs text-slate-400" role="status">{status?.text??(native?"Paylaşım ekranından WhatsApp ve alıcıyı seçin; gerçek PDF ekini kontrol edin.":"Bu tarayıcı dosya paylaşımını desteklemiyor. PDF’yi indirin; WhatsApp’ta Dosyalar/İndirilenler’den belge olarak ekleyin.")}</p>}
  </div>;
}
