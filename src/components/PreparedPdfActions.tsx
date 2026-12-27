import { useState } from "react";
import { Download, MessageCircle } from "lucide-react";
import { downloadPdfFile } from "../lib/glass-order-pdf";
import { canSharePreparedFile, deliverPreparedFileToWhatsApp, openWhatsAppRecipientPicker, whatsappDeliveryStatus, WHATSAPP_RECIPIENT_URL } from "../lib/prepared-file-share";

/** Render only a current, prepared copy. Sharing and downloading are separate,
 * explicit user gestures. This component never receives or selects a recipient. */
export function PreparedPdfActions({file,disabled=false,primaryClass="cf-ghost min-h-[44px]",secondaryClass="cf-ghost min-h-[44px]",onStatus}:{file:File;disabled?:boolean;primaryClass?:string;secondaryClass?:string;onStatus?:(status:string)=>void}){
  const [failedFile,setFailedFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[note,setNote]=useState<{file:File;text:string;popup?:boolean}|null>(null);
  const native=failedFile!==file&&canSharePreparedFile(typeof navigator==="undefined"?null:navigator,file);
  const status=note?.file===file?note:null;
  const notify=(text:string,popup=false)=>{setNote({file,text,popup});onStatus?.(text);};
  const share=()=>{if(disabled||busy)return;setBusy(true);void deliverPreparedFileToWhatsApp(navigator,file,file.name,downloadPdfFile,openWhatsAppRecipientPicker,!native).then(r=>{if(r.status==="native-failed")setFailedFile(file);notify(whatsappDeliveryStatus(r),r.status==="whatsapp-popup-blocked");}).finally(()=>setBusy(false));};
  const download=()=>{try{downloadPdfFile(file);notify("PDF indirmesi başlatıldı.");}catch{notify("İndirme başlatılamadı; tekrar deneyin.");}};
  return <div className="flex flex-wrap items-center gap-2" aria-label="PDF paylaşım seçenekleri">
    <button type="button" className={primaryClass} disabled={disabled||busy} aria-busy={busy} onClick={share}><MessageCircle className="inline w-4 h-4 mr-1"/>{busy?"Paylaşım açılıyor…":native?"WhatsApp’ta PDF paylaş":"WhatsApp’ı aç ve PDF indir"}</button>
    <button type="button" className={secondaryClass} disabled={disabled||busy} onClick={download}><Download className="inline w-4 h-4 mr-1"/> PDF İndir</button>
    {status?.popup&&<a className={secondaryClass} href={WHATSAPP_RECIPIENT_URL} target="_blank" rel="noreferrer noopener">WhatsApp’ı aç</a>}
    {!onStatus&&<p className="basis-full text-xs text-slate-400" role="status">{status?.text??(native?"Paylaşım ekranından WhatsApp ve istediğiniz kişiyi seçin.":"WhatsApp’ta istediğiniz kişiyi seçin; indirilen PDF’yi belge olarak ekleyin.")}</p>}
  </div>;
}
