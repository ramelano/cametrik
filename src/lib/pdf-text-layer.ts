// Coordinates use the JPEG's pixel space (top-left origin). The raster remains
// the visual document; an invisible Unicode-mapped text layer enables search/copy.
export type PdfTextRun = { text: string; x: number; y: number; width: number; height: number };
export type PdfImagePlacement = { x: number; y: number; width: number; height: number; scale: number };

export function fitPdfImage(width: number, height: number, pageWidth: number, pageHeight: number): PdfImagePlacement {
  const scale = Math.min(pageWidth / width, pageHeight / height);
  const w = width * scale, h = height * scale;
  // Top-align a 288 mm quote sheet in a 297 mm A4 page, like browser print.
  return { x: (pageWidth - w) / 2, y: pageHeight - h, width: w, height: h, scale };
}

export function visiblePdfTextRuns(runs: readonly PdfTextRun[] | undefined, width: number, height: number): PdfTextRun[] {
  return (runs || []).flatMap(run => {
    const text = String(run.text || "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\r?\n/g, " ").trim();
    if (!text || ![run.x, run.y, run.width, run.height].every(Number.isFinite) || run.width <= 0 || run.height <= 0) return [];
    // A clipped label is not part of the searchable document; never include text
    // that is outside the rendered page.
    if (run.x < -2 || run.y < -2 || run.x + run.width > width + 2 || run.y + run.height > height + 2) return [];
    return [{ ...run, text, x: Math.max(0, run.x), y: Math.max(0, run.y) }];
  });
}

/** Record the actual text painted on one page's canvas, not the underlying quote.
 * Capture only horizontal, visible drawings; keep the native fillText call intact. */
export function captureCanvasText(ctx: CanvasRenderingContext2D): PdfTextRun[] {
  const runs: PdfTextRun[] = [];
  const fillText = ctx.fillText.bind(ctx);
  ctx.fillText = (raw, x, y, maxWidth?) => {
    if (maxWidth === undefined) fillText(raw, x, y); else fillText(raw, x, y, maxWidth);
    if (!ctx.measureText || !ctx.getTransform || ctx.globalAlpha === 0) return;
    const text = String(raw).trim();
    if (!text) return;
    const matrix = ctx.getTransform();
    if (Math.abs(matrix.b) > .0001 || Math.abs(matrix.c) > .0001 || matrix.a <= 0 || matrix.d <= 0) return;
    const metrics = ctx.measureText(String(raw));
    const natural = metrics.width;
    const width = maxWidth && Number.isFinite(maxWidth) ? Math.min(maxWidth, natural) : natural;
    if (!(width > 0)) return;
    const align = ctx.textAlign;
    const left = x - (align === "center" ? width / 2 : align === "right" || align === "end" ? width : 0);
    const asc = metrics.actualBoundingBoxAscent, desc = metrics.actualBoundingBoxDescent;
    if (!Number.isFinite(asc + desc) || !(asc + desc > 0)) return;
    runs.push({ text, x: left * matrix.a + matrix.e, y: (y - asc) * matrix.d + matrix.f,
      width: width * matrix.a, height: (asc + desc) * matrix.d });
  };
  return runs;
}

function hiddenOrDecorative(element: Element, page: HTMLElement): boolean {
  for (let node: Element | null = element; node && node !== page; node = node.parentElement) {
    if (node.hasAttribute("hidden") || node.hasAttribute("data-firm-watermark")) return true;
    const style = node.ownerDocument.defaultView?.getComputedStyle(node);
    if (style && (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse" ||
      Number(style.opacity) === 0 || style.contentVisibility === "hidden")) return true;
  }
  return false;
}

function paintedText(raw: string, style?: CSSStyleDeclaration): string {
  if (style?.textTransform === "uppercase") return raw.toLocaleUpperCase("tr-TR");
  if (style?.textTransform === "lowercase") return raw.toLocaleLowerCase("tr-TR");
  return raw;
}

/** Capture only visible text nodes from the displayed A4 sheet. Source objects,
 * hidden prices, ARIA labels and decorative watermark text are deliberately
 * excluded. DOM coordinates are normalized to the actual output image size. */
export function captureQuoteText(page: HTMLElement, imageWidth: number, imageHeight: number): PdfTextRun[] {
  const doc = page.ownerDocument;
  const view = doc.defaultView;
  const bounds = page.getBoundingClientRect();
  if (!view || !bounds.width || !bounds.height) return [];
  const sx = imageWidth / bounds.width, sy = imageHeight / bounds.height;
  const runs: PdfTextRun[] = [];
  const walker = doc.createTreeWalker(page, 4 /* NodeFilter.SHOW_TEXT */);
  const record = (raw: string, rect: DOMRect, style?: CSSStyleDeclaration) => {
    if (!raw.trim() || !rect.width || !rect.height) return;
    runs.push({ text: paintedText(raw, style), x: (rect.left - bounds.left) * sx, y: (rect.top - bounds.top) * sy,
      width: rect.width * sx, height: rect.height * sy });
  };
  for (let current = walker.nextNode(); current; current = walker.nextNode()) {
    const node = current as Text, parent = node.parentElement;
    if (!parent || !node.data.trim() || hiddenOrDecorative(parent, page)) continue;
    // Vertical SVG dimensions are already repeated as ordinary horizontal
    // measurements in the table. Do not misplace a selection box on rotated art.
    const svg = parent.closest("text");
    if (svg && "getCTM" in svg) {
      const matrix = (svg as SVGGraphicsElement).getCTM();
      if (matrix && (Math.abs(matrix.b) > .0001 || Math.abs(matrix.c) > .0001)) continue;
    }
    const style = view.getComputedStyle(parent);
    const start = node.data.search(/\S/), end = node.data.trimEnd().length;
    const range = doc.createRange();
    range.setStart(node, start); range.setEnd(node, end);
    const rects = Array.from(range.getClientRects()).filter(r => r.width && r.height);
    if (rects.length === 1) { record(node.data.slice(start, end), rects[0], style); continue; }
    // A wrapped text node must be emitted line by line; a single box would put
    // the copied words at the wrong location. Iterate code points, not UTF-16 halves.
    let line = "", left = 0, top = 0, right = 0, bottom = 0;
    const flush = () => {
      if (line.trim()) record(line, new view.DOMRect(left, top, right-left, bottom-top), style);
      line = "";
    };
    let offset = start;
    for (const char of node.data.slice(start, end)) {
      range.setStart(node, offset); offset += char.length; range.setEnd(node, offset);
      const rect = Array.from(range.getClientRects()).find(r => r.width > 0 && r.height > 0);
      if (!rect) { if (char === "\n") flush(); continue; }
      if (line && Math.abs(rect.top - top) > Math.max(1, rect.height * .4)) flush();
      if (!line) { left = rect.left; top = rect.top; right = rect.right; bottom = rect.bottom; }
      else { left = Math.min(left, rect.left); right = Math.max(right, rect.right); bottom = Math.max(bottom, rect.bottom); }
      line += char;
    }
    flush();
  }
  return visiblePdfTextRuns(runs, imageWidth, imageHeight);
}

type AddObject = (bytes: Uint8Array) => number;
const encoder = new TextEncoder();
const ascii = (text: string) => encoder.encode(text);
const hex = (value: number) => value.toString(16).toUpperCase().padStart(2, "0");
const utf16Hex = (value: string) => Array.from({ length: value.length }, (_, i) => value.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0")).join("");
function stream(text: string) {
  return ascii(`<< /Length ${ascii(text).length} >>\nstream\n${text}endstream`);
}

type EncodedChar = { font: number; code: number };
export type PdfTextFonts = { resources: string; chars: Map<string, EncodedChar> };

/**
 * A no-paint Type 3 glyph plus explicit ToUnicode CMap supports selectable
 * Turkish and Unicode text without shipping a second visual font or changing
 * the raster artwork. All strings are hex encoded, never interpolated as PDF
 * commands. This is a search layer, not a claim of full tagged/vector PDF.
 */
export function buildPdfTextFonts(runs: readonly PdfTextRun[], addObject: AddObject): PdfTextFonts {
  const chars = new Map<string, EncodedChar>(), unique = [...new Set(runs.flatMap(r => Array.from(r.text)))];
  if (!unique.length) return { resources: "", chars };
  const glyphId = addObject(stream("600 0 d0\n"));
  const fonts: string[] = [];
  for (let start = 0; start < unique.length; start += 255) {
    const values = unique.slice(start, start + 255), font = fonts.length;
    const names = values.map((_, i) => `/g${i + 1}`);
    const entries = values.map((char, i) => {
      chars.set(char, { font, code: i + 1 });
      return `<${hex(i + 1)}> <${utf16Hex(char)}>`;
    });
    const mappings: string[] = [];
    for (let i = 0; i < entries.length; i += 100) {
      const group = entries.slice(i, i + 100);
      mappings.push(`${group.length} beginbfchar\n${group.join("\n")}\nendbfchar`);
    }
    const cmap = `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Cametrik) /Ordering (Unicode) /Supplement 0 >> def\n/CMapName /CametrikUnicode${font} def\n/CMapType 2 def\n1 begincodespacerange\n<01> <FF>\nendcodespacerange\n${mappings.join("\n")}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n`;
    const unicodeId = addObject(stream(cmap));
    const fontId = addObject(ascii(`<< /Type /Font /Subtype /Type3 /Name /T${font} /FontBBox [0 -200 600 800] /FontMatrix [0.001 0 0 0.001 0 0] /CharProcs << ${names.map(name => `${name} ${glyphId} 0 R`).join(" ")} >> /Encoding << /Type /Encoding /Differences [1 ${names.join(" ")}] >> /FirstChar 1 /LastChar ${values.length} /Widths [${values.map(() => 600).join(" ")}] /Resources << >> /ToUnicode ${unicodeId} 0 R >>`));
    fonts.push(`/T${font} ${fontId} 0 R`);
  }
  return { resources: `/Font << ${fonts.join(" ")} >>`, chars };
}

const num = (value: number) => Number(value.toFixed(4)).toString();
export function pdfTextCommands(runs: readonly PdfTextRun[], fonts: PdfTextFonts, image: PdfImagePlacement): string {
  const commands: string[] = [];
  for (const run of runs) {
    const values = Array.from(run.text), unit = run.width * image.scale / values.length;
    const size = run.height * image.scale;
    const horizontal = unit / (size * .6) * 100;
    const x = image.x + run.x * image.scale;
    const y = image.y + image.height - (run.y + run.height * .8) * image.scale;
    let previous = -1, bytes = "", start = 0;
    const flush = () => {
      if (bytes && previous >= 0) commands.push(`BT /T${previous} ${num(size)} Tf 3 Tr ${num(horizontal)} Tz 1 0 0 1 ${num(x + start * unit)} ${num(y)} Tm <${bytes}> Tj ET\n`);
      bytes = "";
    };
    values.forEach((char, index) => {
      const encoded = fonts.chars.get(char);
      if (!encoded) { flush(); previous = -1; return; }
      if (encoded.font !== previous) { flush(); previous = encoded.font; start = index; }
      bytes += hex(encoded.code);
    });
    flush();
  }
  return commands.join("");
}
