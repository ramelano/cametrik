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
export async function sharePreparedFile(target: ShareTarget, file: File, title: string): Promise<PreparedShareResult> {
  if (!canSharePreparedFile(target, file)) return "unsupported";
  try {
    // Do not await generation or any other operation before this call.
    await target.share!({ files: [file], title });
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

/** A recipient-neutral message only. Never put a customer name, quote number,
 * cost, phone number, signed URL or PDF payload in the WhatsApp address. */
export const WHATSAPP_RECIPIENT_URL = "https://wa.me/?text=" + encodeURIComponent("Merhaba, PDF belgesini iletiyorum.");
export type WhatsAppDeliveryResult = {status:"shared"|"cancelled"|"native-failed"|"whatsapp-opened"|"whatsapp-popup-blocked"|"download-required";native:PreparedShareResult|"skipped"};
export function openWhatsAppRecipientPicker():boolean {
  try{
    const tab=window.open("","_blank");if(!tab)return false;
    tab.opener=null;tab.location.replace(WHATSAPP_RECIPIENT_URL);return true;
  }catch{return false;}
}
/** Invoke inside the user's click. Native share supplies the real private file;
 * a web link cannot attach it. The desktop fallback initiates download and
 * opens the recipient picker in the same gesture, never auto-sends a message.
 * Cancellation or a rejected native share never suddenly opens a new app. */
export async function deliverPreparedFileToWhatsApp(target:ShareTarget|null|undefined,file:File,title:string,download:(file:File)=>void,openPicker:()=>boolean,forceDesktop=false):Promise<WhatsAppDeliveryResult>{
  if(!forceDesktop&&canSharePreparedFile(target,file)){
    const native=await sharePreparedFile(target!,file,title);
    if(native==="shared"||native==="cancelled")return {status:native,native};
    return {status:"native-failed",native};
  }
  const native=forceDesktop?"skipped":"unsupported";
  try{download(file);}catch{return {status:"download-required",native};}
  let opened=false;try{opened=openPicker();}catch{/* keep the download available */}
  return {status:opened?"whatsapp-opened":"whatsapp-popup-blocked",native};
}
export function whatsappDeliveryStatus(result:WhatsAppDeliveryResult):string {
  switch(result.status){
    case "shared":return "Paylaşım ekranı tamamlandı. WhatsApp’ı ve alıcıyı seçtiyseniz gönderimi uygulamada kontrol edin.";
    case "cancelled":return "Paylaşım iptal edildi; PDF hazır. İsterseniz tekrar paylaşın veya indirin.";
    case "native-failed":return "Dosya paylaşımı bu tarayıcıda açılamadı. WhatsApp’ı aç ve PDF indir düğmesine tekrar dokunun.";
    case "whatsapp-opened":return "WhatsApp alıcı seçimi açıldı ve PDF indirmesi başlatıldı. İndirilenler’den ataç (+) → Belge ile ekleyin; kendiniz gönderin.";
    case "whatsapp-popup-blocked":return "PDF indirmesi başlatıldı; WhatsApp penceresi açılamadı. WhatsApp’ı aç bağlantısını kullanın ve belgeyi ekleyin.";
    case "download-required":return "PDF indirmesi başlatılamadı. PDF hazır; indir’i tekrar deneyin.";
  }
}
