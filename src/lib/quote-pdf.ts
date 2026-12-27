// A4 teklif önizlemesinden gerçek PDF üretir. html2canvas Tailwind oklch renklerini
// okuyamadığı için yakalamadan önce hesaplanmış stiller RGB olarak gömülür.

import { buildPdfFromJpegPages, downloadPdfFile, type JpegPdfPage } from "./glass-order-pdf";
import { assertQuoteDocumentFits } from "./quote-pages";
import { deliverPreparedFile, type PreparedDeliveryResult } from "./prepared-file-share";
import { captureQuoteText } from "./pdf-text-layer";
import type { OutputMode } from "./site-output";

export type QuotePdfResult = {
  blob: Blob;
  file: File;
  filename: string;
};

function canvasToJpegBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        reject(new Error("Teklif sayfası görüntüsü alınamadı."));
        return;
      }
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, "image/jpeg", 0.92);
  });
}

export function quotePdfFilename(orderCode?: string | null, mode: OutputMode = "customer"): string {
  const safe = String(orderCode || (mode === "site" ? "PROJE" : "TEKLIF"))
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 48) || (mode === "site" ? "PROJE" : "TEKLIF");
  return `${mode === "site" ? "SANTIYE_URETIM" : "TEKLIF"}_${safe}.pdf`;
}

function cssColorToRgb(value: string): string {
  const raw = String(value || "").trim();
  if (!raw || raw === "transparent" || raw === "none" || raw === "currentcolor") return raw;
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return raw;
  try {
    ctx.fillStyle = "#000000";
    ctx.fillStyle = raw;
    return String(ctx.fillStyle || raw);
  } catch {
    return raw;
  }
}

function convertCssColors(value: string): string {
  return String(value || "").replace(/oklch\([^)]+\)|oklab\([^)]+\)|lab\([^)]+\)|lch\([^)]+\)|color\([^)]+\)/gi, (match) => cssColorToRgb(match));
}

function inlineComputedStyles(source: Element, target: Element) {
  const computed = window.getComputedStyle(source);
  if (target instanceof HTMLElement || target instanceof SVGElement) {
    for (let i = 0; i < computed.length; i += 1) {
      const prop = computed.item(i);
      if (!prop) continue;
      const value = convertCssColors(computed.getPropertyValue(prop));
      try { (target as HTMLElement).style.setProperty(prop, value); } catch { /* unsupported */ }
    }
  }
  const sourceChildren = Array.from(source.children);
  const targetChildren = Array.from(target.children);
  sourceChildren.forEach((child, index) => {
    if (targetChildren[index]) inlineComputedStyles(child, targetChildren[index]);
  });
}

function resetPreviewScale(root: ParentNode) {
  root.querySelectorAll<HTMLElement>(".a4-preview-fit-sheet, .a4-sheet").forEach((node) => {
    node.style.transform = "none";
  });
  root.querySelectorAll<HTMLElement>(".a4-sheet").forEach((node) => {
    node.style.width = "210mm";
    node.style.height = "288mm";
  });
}

// SVG foreignObject documents cannot reliably load external image URLs. Embed
// canvas-safe artwork, or provide the initials only when artwork cannot be exported.
function quoteImagePng(image: HTMLImageElement): string {
  if (!image.complete || !image.naturalWidth || !image.naturalHeight) throw new Error("Logo unavailable");
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

function loadQuoteImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const timer = window.setTimeout(() => { image.onload = image.onerror = null; reject(new Error("Logo timeout")); }, 4500);
    image.onload = () => { window.clearTimeout(timer); resolve(image); };
    image.onerror = () => { window.clearTimeout(timer); reject(new Error("Logo unavailable")); };
    // A profile URL may be displayed without CORS, but a PDF canvas must not be tainted.
    // Retry anonymously (public storage supports this) instead of dropping valid logos.
    image.crossOrigin = "anonymous";
    image.src = src;
  });
}

function unavailableQuoteImage(target: HTMLImageElement) {
  const mark = target.closest<HTMLElement>("[data-firm-logo-fallback]");
  if (!mark) {
    target.removeAttribute("src");
    target.style.display = "none";
    return;
  }
  const span = target.ownerDocument.createElement("span");
  span.textContent = mark.dataset.firmLogoFallback || "";
  span.className = "firm-logo-initials";
  // The export clone contains computed styles, so restore the document fallback
  // explicitly rather than leaving a hidden monogram beneath transparent artwork.
  Object.assign(mark.style, { background: "#e8eeeb", color: "#315d52", borderRadius: "8px" });
  mark.dataset.artwork = "false";
  target.replaceWith(span);
}

async function embedQuoteImages(source: HTMLElement, clone: HTMLElement) {
  const images = Array.from(source.querySelectorAll("img"));
  await Promise.all(Array.from(clone.querySelectorAll("img")).map(async (target, index) => {
    const image = images[index];
    const src = image?.currentSrc || image?.src || "";
    if (!image || !src) { unavailableQuoteImage(target); return; }
    // Preserve raster data URLs as-is; vector data URLs are rasterized for reliable
    // inclusion inside a foreignObject even when the original SVG is transparent.
    if (/^data:image\/(?:png|jpeg|jpg|gif|webp|avif);/i.test(src) && image.complete && image.naturalWidth) {
      target.src = src;
      return;
    }
    try {
      target.src = quoteImagePng(image);
    } catch {
      try { target.src = quoteImagePng(await loadQuoteImage(src)); }
      catch { unavailableQuoteImage(target); }
    }
  }));
}

async function rasterizeSheet(sheet: HTMLElement): Promise<HTMLCanvasElement> {
  const clone = sheet.cloneNode(true) as HTMLElement;
  inlineComputedStyles(sheet, clone);
  await embedQuoteImages(sheet, clone);
  clone.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  clone.style.transform = "none";
  clone.style.width = "794px";
  clone.style.height = "1089px";
  clone.style.background = "#ffffff";
  clone.style.margin = "0";
  const serialized = new XMLSerializer().serializeToString(clone);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="794" height="1089"><foreignObject width="100%" height="100%">${serialized}</foreignObject></svg>`;
  const image = new Image();
  const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("Teklif sayfası çizilemedi."));
    image.src = url;
  });
  const canvas = document.createElement("canvas");
  canvas.width = 1588;
  canvas.height = 2178;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas desteklenmiyor.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function renderQuoteJpegPages(root: ParentNode = document): Promise<JpegPdfPage[]> {
  assertQuoteDocumentFits(root);
  const sheets = Array.from(root.querySelectorAll<HTMLElement>("#a4-print-root .a4-sheet"));
  if (!sheets.length) throw new Error("A4 teklif sayfası bulunamadı.");
  const pages: JpegPdfPage[] = [];
  for (const sheet of sheets) {
    let canvas: HTMLCanvasElement;
    try {
      canvas = await rasterizeSheet(sheet);
    } catch {
      const html2canvas = (await import("html2canvas")).default;
      canvas = await html2canvas(sheet, {
        backgroundColor: "#ffffff",
        scale: 2,
        useCORS: true,
        logging: false,
        onclone: async (clonedDoc, clonedSheet) => {
          resetPreviewScale(clonedDoc);
          inlineComputedStyles(sheet, clonedSheet);
          await embedQuoteImages(sheet, clonedSheet);
          clonedDoc.querySelectorAll("style, link[rel='stylesheet']").forEach((node) => node.remove());
        },
      });
    }
    pages.push({
      bytes: await canvasToJpegBytes(canvas),
      width: canvas.width,
      height: canvas.height,
      textRuns: captureQuoteText(sheet, canvas.width, canvas.height),
    });
  }
  return pages;
}

export async function generateQuotePdf(orderCode?: string | null, root: ParentNode = document, mode: OutputMode = "customer"): Promise<QuotePdfResult> {
  const pages = await renderQuoteJpegPages(root);
  const bytes = buildPdfFromJpegPages(pages);
  const filename = quotePdfFilename(orderCode, mode);
  const payload = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([payload], { type: "application/pdf" });
  const file = new File([blob], filename, { type: "application/pdf" });
  return { blob, file, filename };
}

export function shareResultFromError(error: unknown): "cancelled" | "failed" {
  return (error as { name?: string })?.name === "AbortError" ? "cancelled" : "failed";
}

export function shareOrDownloadQuotePdf(file: File, forceDownload = false): Promise<PreparedDeliveryResult> {
  return deliverPreparedFile(typeof navigator==="undefined"?null:navigator,file,file.name,downloadPdfFile,forceDownload);
}

export function printHtmlFallback(title: string, html: string) {
  const popup = window.open("", "_blank", "noopener,noreferrer,width=900,height=1200");
  if (!popup) {
    window.print();
    return;
  }
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>
    @page { size: A4 portrait; margin: 12mm; }
    html, body { margin: 0; background: #fff; color: #0f172a; font-family: sans-serif; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border-bottom: 1px solid #cbd5e1; padding: 6px; text-align: left; }
  </style></head><body>${html}</body></html>`);
  popup.document.close();
  popup.focus();
  window.setTimeout(() => {
    popup.print();
  }, 250);
}

/** Print the document in its existing styled context. The app's @media print
 * rules hide the workspace and preserve both the A4 layout and watermark.
 * Copying innerHTML to an unstyled popup discarded those styles. */
export function printQuoteFallback() {
  assertQuoteDocumentFits(document);
  window.print();
}
