export type PreparedShareResult = "shared" | "cancelled" | "unsupported" | "failed";
export type PreparedDeliveryResult = {
  status: "shared" | "cancelled" | "download-started" | "download-required";
  native: PreparedShareResult | "skipped";
};
type ShareTarget = { canShare?: (data: ShareData) => boolean; share?: (data: ShareData) => Promise<void> };

/** File sharing support is not the same as text sharing support. Check the exact
 * prepared File and avoid calling share on unsupported or policy-blocked browsers. */
export function canSharePreparedFile(target: ShareTarget | null | undefined, file: File): boolean {
  try {
    return typeof target?.share === "function" && typeof target.canShare === "function" && target.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/** Called directly inside a tap handler, after the file has already been prepared. */
export async function sharePreparedFile(target: ShareTarget, file: File, _title: string): Promise<PreparedShareResult> {
  if (!canSharePreparedFile(target, file)) return "unsupported";
  try {
    // Do not await generation or any other operation before this call.
    // A file-only payload ensures no caption can be delivered independently.
    await target.share!({ files: [file] });
    return "shared";
  } catch (error) {
    // AbortError can indicate user cancellation or no share target. Do not launch
    // a surprise download or WhatsApp on either outcome.
    return (error as {name?: string})?.name === "AbortError" ? "cancelled" : "failed";
  }
}

/** With unsupported file sharing (common on desktop), trigger the explicit
 * download synchronously in the original click. If native sharing rejects,
 * request a fallback download, but always leave an explicit retry action:
 * browsers may consume user activation when opening the share chooser.
 * A triggered download isn't proof that the file was saved. */
export async function deliverPreparedFile(
  target: ShareTarget | null | undefined,
  file: File,
  title: string,
  download: (file: File) => void,
  forceDownload = false,
): Promise<PreparedDeliveryResult> {
  const fallback = (native: "unsupported" | "failed" | "skipped"): PreparedDeliveryResult => {
    try {
      download(file);
      return { status: "download-started", native };
    } catch {
      return { status: "download-required", native };
    }
  };
  if (forceDownload) return fallback("skipped");
  if (!canSharePreparedFile(target,file)) return fallback("unsupported");
  const native = await sharePreparedFile(target!,file,title);
  if (native === "shared" || native === "cancelled") return {status:native,native};
  return fallback(native);
}

/** Optional, separately clicked after download. This web address never includes
 * a recipient, text, title or PDF payload. A web URL cannot attach a local file. */
export const WHATSAPP_RECIPIENT_URL = "https://web.whatsapp.com/";
export type WhatsAppDeliveryResult = {
  status:"shared"|"cancelled"|"native-failed"|"download-started"|"download-required";
  native:PreparedShareResult|"skipped";
};
export const MANUAL_PDF_ATTACHMENT = "PDF indirmesi başlatıldı. İnen dosyayı Dosyalar/İndirilenler’den açın veya WhatsApp’ta alıcıyı seçip ataç (+) → Belge ile ekleyin. PDF henüz gönderilmedi.";
/** Invoke within the user's click. Native share receives ONLY the actual File.
 * Unsupported browsers download the PDF; nothing opens WhatsApp automatically.
 * A native rejection must not trigger a second action after activation is lost.
 * The user can explicitly tap the download button instead. */
export async function deliverPreparedFileToWhatsApp(target:ShareTarget|null|undefined,file:File,title:string,download:(file:File)=>void,forceDownload=false):Promise<WhatsAppDeliveryResult>{
  if(!forceDownload&&canSharePreparedFile(target,file)){
    const native=await sharePreparedFile(target!,file,title);
    if(native==="shared"||native==="cancelled")return {status:native,native};
    return {status:"native-failed",native};
  }
  const native=forceDownload?"skipped":"unsupported";
  try{download(file);return {status:"download-started",native};}catch{return {status:"download-required",native};}
}
export function whatsappDeliveryStatus(result:WhatsAppDeliveryResult):string {
  switch(result.status){
    case "shared":return "PDF paylaşım ekranına aktarıldı. WhatsApp’ın belge önizlemesinde PDF ekini kontrol edin; gönderim onayı alınmadı.";
    case "cancelled":return "Paylaşım iptal edildi; PDF hazır. İsterseniz tekrar paylaşın veya indirin.";
    case "native-failed":return "Dosya paylaşımı açılamadı. PDF İndir’e dokunun ve Dosyalar/İndirilenler’den WhatsApp’a belge olarak elle ekleyin.";
    case "download-started":return MANUAL_PDF_ATTACHMENT;
    case "download-required":return "PDF indirmesi başlatılamadı. PDF hazır; PDF İndir’i tekrar deneyin.";
  }
}
