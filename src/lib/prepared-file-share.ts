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
