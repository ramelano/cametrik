// Cam siparişi A4 PDF: tarayıcı canvas'ında Türkçe gliflerle çizilir, JPEG sayfalar PDF 1.4'e gömülür.
// Ağır PDF kütüphanesi yok; görselin üzerine seçilebilir Unicode metin katmanı eklenir.

import { DOCUMENT_FONT, documentLogoSource, loadDocumentLogo, documentPalette, drawDocumentAntet, drawDocumentFooter, type DocumentPalette, type DocumentFirm } from "./document-style";
import { buildPdfTextFonts, captureCanvasText, fitPdfImage, pdfTextCommands, visiblePdfTextRuns, type PdfTextRun } from "./pdf-text-layer";
import {
  calcGlassOrderCost,
  formatTl,
  lineM2,
  summarizeGlassLines,
  rawGlassAreaM2,
  glassOrderMeasurementsVerified,
  UNVERIFIED_GLASS_WARNING,
  type GlassOrder,
  type GlassOrderLine,
  type GlassSupplierPrice,
} from "./glass-order";

export const A4_WIDTH_PT = 595.28;
export const A4_HEIGHT_PT = 841.89;
export const A4_CANVAS_WIDTH = 1654;
export const A4_CANVAS_HEIGHT = 2339;
export const GLASS_ORDER_PDF_DPI = 200;

export type JpegPdfPage = {
  bytes: Uint8Array;
  width: number;
  height: number;
  textRuns?: PdfTextRun[];
  /** Opt-in: wide financial tables keep landscape A4; existing forms stay portrait. */
  landscape?: boolean;
};

export type GlassOrderPdfOptions = DocumentFirm & {
  prices?: GlassSupplierPrice[];
  inkSaver?: boolean;
  includeSupplierCost?: boolean;
  /** A control copy is never supplier-ready, even if all rows have reviews. */
  forcePreliminary?: boolean;
};

export type GlassOrderPdfResult = {
  blob: Blob;
  file: File;
  filename: string;
};

export type GlassCamLine = { text: string; muted?: boolean };

const encoder = new TextEncoder();
const FONT = DOCUMENT_FONT;
const MARGIN = 64;

function ascii(text: string): Uint8Array {
  return encoder.encode(text);
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function padOffset(value: number): string {
  return String(Math.max(0, Math.trunc(value))).padStart(10, "0");
}

export function sanitizeGlassOrderPdfFilename(orderCode?: string | null): string {
  const raw = String(orderCode || "").trim() || "SIPARIS";
  const safe = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 48) || "SIPARIS";
  return `CAM_SIPARISI_${safe}.pdf`;
}

export function glassOrderPdfFilename(order: Pick<GlassOrder, "orderCode"> | null | undefined, preliminary = false): string {
  return (preliminary ? "ON_KONTROL_" : "") + sanitizeGlassOrderPdfFilename(order?.orderCode);
}

export function splitGlassOrderLinesForPages(lineCount: number, firstPageCapacity: number, nextPageCapacity: number): number[][] {
  const total = Math.max(0, Math.trunc(lineCount) || 0);
  const first = Math.max(1, Math.trunc(firstPageCapacity) || 1);
  const next = Math.max(1, Math.trunc(nextPageCapacity) || 1);
  if (total === 0) return [[]];
  const pages: number[][] = [];
  let index = 0;
  const take = (capacity: number) => {
    const slice: number[] = [];
    const end = Math.min(total, index + capacity);
    while (index < end) {
      slice.push(index);
      index += 1;
    }
    pages.push(slice);
  };
  take(first);
  while (index < total) take(next);
  return pages;
}

export function formatGlassOrderDate(value: string | undefined | null): string {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}.${iso[2]}.${iso[1]}`;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw.slice(0, 10);
  return `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}.${date.getFullYear()}`;
}

export function formatGlassM2(value: number): string {
  return (Number(value) || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function glassCamLines(line: Pick<GlassOrderLine, "glassFeature" | "note"> | null | undefined): GlassCamLine[] {
  const feature = String(line?.glassFeature || "").trim();
  const rows: GlassCamLine[] = [];
  const iso = feature.match(/(\d+\s*\+\s*\d+\s*\+\s*\d+)/);
  const mm = feature.match(/(\d+)\s*mm/i);
  if (iso) rows.push({ text: `${iso[1].replace(/\s+/g, "")} Cam` });
  else if (mm) rows.push({ text: `${mm[1]} mm` });
  else if (feature) rows.push({ text: feature });
  const process: string[] = [];
  if (/temper/i.test(feature)) process.push("Temper");
  if (/rodaj/i.test(feature)) process.push("Rodaj");
  if (process.length) rows.push({ text: process.join("+") });
  const note = String(line?.note || "").trim();
  if (note) rows.push({ text: note, muted: true });
  return rows.length ? rows : [{ text: "—" }];
}

export const usableLogoUrl = documentLogoSource;

export function buildPdfFromJpegPages(pages: JpegPdfPage[]): Uint8Array {
  const safePages = (pages || []).filter((page) => page && page.bytes && page.bytes.length && page.width > 0 && page.height > 0);
  if (!safePages.length) throw new Error("PDF için en az bir sayfa gerekir.");

  const objects: Uint8Array[] = [];
  const addObject = (body: Uint8Array) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObject(ascii(""));
  const pagesId = addObject(ascii(""));
  const pageIds: number[] = [];
  const pageText = safePages.map(page => visiblePdfTextRuns(page.textRuns, page.width, page.height));
  const fonts = buildPdfTextFonts(pageText.flat(), addObject);

  for (const [index, page] of safePages.entries()) {
    const pageWidth=page.landscape?A4_HEIGHT_PT:A4_WIDTH_PT,pageHeight=page.landscape?A4_WIDTH_PT:A4_HEIGHT_PT;
    const imageId = objects.length + 2;
    const contentId = objects.length + 3;
    const pageId = addObject(ascii(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im0 ${imageId} 0 R >> ${fonts.resources} >> /Contents ${contentId} 0 R >>`,
    ));
    pageIds.push(pageId);

    const imageHeader = ascii(
      `<< /Type /XObject /Subtype /Image /Width ${Math.round(page.width)} /Height ${Math.round(page.height)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`,
    );
    addObject(concatBytes([imageHeader, page.bytes, ascii("\nendstream")]));

    const placed = fitPdfImage(page.width, page.height, pageWidth, pageHeight);
    const content = `q\n${placed.width.toFixed(5)} 0 0 ${placed.height.toFixed(5)} ${placed.x.toFixed(5)} ${placed.y.toFixed(5)} cm\n/Im0 Do\nQ\n`
      + pdfTextCommands(pageText[index], fonts, placed);
    const contentBytes = ascii(content);
    addObject(concatBytes([
      ascii(`<< /Length ${contentBytes.length} >>\nstream\n`),
      contentBytes,
      ascii("endstream"),
    ]));
  }

  objects[catalogId - 1] = ascii(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  objects[pagesId - 1] = ascii(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`);

  const chunks: Uint8Array[] = [concatBytes([ascii("%PDF-1.4\n%"), new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3]), ascii("\n")])];
  let offset = chunks[0].length;
  const offsets = [0];
  objects.forEach((body, index) => {
    offsets.push(offset);
    const wrapped = concatBytes([ascii(`${index + 1} 0 obj\n`), body, ascii("\nendobj\n")]);
    chunks.push(wrapped);
    offset += wrapped.length;
  });

  const xrefOffset = offset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) xref += `${padOffset(offsets[i])} 00000 n \n`;
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(ascii(xref));
  return concatBytes(chunks);
}

// A4 typography is specified at the actual 200 dpi output size. Technical
// specifications wrap instead of being cut off, including multi-page orders.
const CONTENT_WIDTH = A4_CANVAS_WIDTH - MARGIN * 2;
const TOP = 484;
const BOTTOM = A4_CANVAS_HEIGHT - 102;
const TABLE_HEAD = 94;
const LINE_H = 36;
const COLUMN_WIDTHS = [66, 151, 151, 100, 131, 205, 430, CONTENT_WIDTH-66-151-151-100-131-205-430];
const COLUMN_TITLES = ["NO", "EN (mm)", "BOY (mm)", "ADET", "m²", "CAM RENGİ", "CAM / İŞLEM", "DELİK / NOT"];
type Palette = DocumentPalette & { text:string;headerText:string;alternate:string };
const palette = (ink:boolean,brandColor?:unknown):Palette => {
  const p=documentPalette(brandColor,ink);
  return {...p,text:p.ink,headerText:p.ink,alternate:p.soft};
};
const numberTR = (v: number) => Number(v).toLocaleString("tr-TR", { maximumFractionDigits: 2, useGrouping: false });

function wrap(ctx: CanvasRenderingContext2D, raw: string, width: number): string[] {
  const result: string[] = [];
  for (const paragraph of String(raw || "—").split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? line+" "+word : word;
      if (ctx.measureText(next).width <= width) { line=next; continue; }
      if (line) result.push(line);
      line="";
      for (const char of word) {
        if (line && ctx.measureText(line+char).width > width) { result.push(line); line=""; }
        line+=char;
      }
    }
    result.push(line || " ");
  }
  return result.length ? result : ["—"];
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color: string, weight=600, align: CanvasTextAlign="left", maxWidth?: number) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="alphabetic";
  if (maxWidth) ctx.fillText(value,x,y,maxWidth); else ctx.fillText(value,x,y);
}

function box(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,fill:string,line?:string) {
  ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);
  if (line) {ctx.strokeStyle=line;ctx.lineWidth=2;ctx.strokeRect(x+1,y+1,w-2,h-2);}
}
function horizontal(ctx:CanvasRenderingContext2D,y:number,color:string) {
  ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(MARGIN,y);ctx.lineTo(A4_CANVAS_WIDTH-MARGIN,y);ctx.stroke();
}
function createPageCanvas() {
  const canvas=document.createElement("canvas");canvas.width=A4_CANVAS_WIDTH;canvas.height=A4_CANVAS_HEIGHT;
  const ctx=canvas.getContext("2d");if(!ctx) throw new Error("Canvas desteklenmiyor.");
  ctx.imageSmoothingEnabled=true;
  return { canvas,ctx };
}

function header(ctx: CanvasRenderingContext2D, order: GlassOrder, options: GlassOrderPdfOptions, logo: HTMLImageElement | null, p:Palette, preliminary: boolean) {
  box(ctx,0,0,A4_CANVAS_WIDTH,A4_CANVAS_HEIGHT,"#ffffff");
  drawDocumentAntet(ctx,{...options,title:preliminary?"CAM ÖLÇÜ KONTROLÜ":"CAM SİPARİŞİ",date:formatGlassOrderDate(order.createdAt),code:order.orderCode,badge:preliminary?"ÖN KONTROL":"CAMCI NÜSHASI · mm"},logo,p,A4_CANVAS_WIDTH,MARGIN);
  if(preliminary){
    box(ctx,MARGIN,211,CONTENT_WIDTH,58,"#fff0df");
    text(ctx,UNVERIFIED_GLASS_WARNING,A4_CANVAS_WIDTH/2,249,27,"#8b431a",800,"center",CONTENT_WIDTH-32);
  }else{
    text(ctx,"CAMCI NÜSHASI · TÜM ÖLÇÜLER mm",MARGIN,249,25,p.muted,750,"left",CONTENT_WIDTH);
  }
  const gap=14,w=(CONTENT_WIDTH-2*gap)/3,y=288;
  const cards=[["PROJE / İŞ",order.projectTitle||order.jobName||"—"],["SİPARİŞ TARİHİ",formatGlassOrderDate(order.createdAt)||"—"],["İSTENEN TESLİM",formatGlassOrderDate(order.deliveryDate)||"Belirtilmedi"]];
  cards.forEach(([title,value],i)=>{
    const x=MARGIN+i*(w+gap);box(ctx,x,y,w,110,p.soft,p.line);
    text(ctx,title,x+17,y+31,23,p.muted,700);
    text(ctx,value,x+17,y+76,31,p.ink,750,"left",w-34);
  });
  text(ctx,order.quoteCode?"İş referansı: "+order.quoteCode:"Ölçü birimi: mm · Alan: m²",MARGIN,427,23,p.muted,600,"left",CONTENT_WIDTH);
  text(ctx,preliminary?"Ön kontrol nüshasıdır. Camcıya nihai sipariş olarak gönderilmez.":"Üretimden önce ölçü, cam işlemi ve delik bilgisini karşılıklı teyit edin.",MARGIN,463,24,preliminary?"#8b431a":p.accent,650,"left",CONTENT_WIDTH);

}

type RenderRow={ cells:string[][]; number:number; continuation:boolean; height:number; };
function rowsFor(ctx:CanvasRenderingContext2D, order:GlassOrder):RenderRow[]{
  return (order.lines||[]).flatMap((line,i)=>{
    ctx.font=`600 28px ${FONT}`;
    const vals=[String(i+1),numberTR(line.widthMm),numberTR(line.heightMm),numberTR(line.quantity),formatGlassM2(lineM2(line)),line.glassColor||"—",line.glassFeature||"—",[line.holeNote,line.note].filter(Boolean).join("\n")||"—"];
    const full=vals.map((v,c)=>wrap(ctx,v,COLUMN_WIDTHS[c]-18));
    const length=Math.max(...full.map(c=>c.length));
    const chunks:RenderRow[]=[];
    for(let offset=0;offset<length;offset+=35){
      const cells=full.map(c=>c.slice(offset,offset+35));if(offset>0) cells[0]=[String(i+1),"↳"];
      chunks.push({cells,number:i+1,continuation:offset>0,height:Math.max(73,Math.min(length-offset,35)*LINE_H+24)});
    }
    return chunks;
  });
}
function tableHeader(ctx:CanvasRenderingContext2D,y:number,p:Palette){
  box(ctx,MARGIN,y,CONTENT_WIDTH,42,p.band,p.line);
  text(ctx,"CAM ÖLÇÜ LİSTESİ",A4_CANVAS_WIDTH/2,y+29,23,p.bandText,800,"center",CONTENT_WIDTH-32);
  box(ctx,MARGIN,y+42,CONTENT_WIDTH,TABLE_HEAD-42,p.header,p.line);let x=MARGIN;
  COLUMN_TITLES.forEach((v,i)=>{text(ctx,v,x+COLUMN_WIDTHS[i]/2,y+76,23,p.headerText,750,"center",COLUMN_WIDTHS[i]-10);x+=COLUMN_WIDTHS[i];});
  return y+TABLE_HEAD;
}
function drawRow(ctx:CanvasRenderingContext2D,row:RenderRow,y:number,p:Palette){
  box(ctx,MARGIN,y,CONTENT_WIDTH,row.height,row.number%2===0?p.alternate:"#ffffff",p.line);
  let x=MARGIN;
  row.cells.forEach((lines,i)=>{
    if(i>0){ctx.strokeStyle=p.line;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+row.height);ctx.stroke();}
    lines.forEach((value,k)=>text(ctx,value,x+(i>=5?10:COLUMN_WIDTHS[i]/2),y+row.height/2-(lines.length-1)*LINE_H/2+10+k*LINE_H,i===0?25:28,p.text,i===1||i===2||i===3?750:550,i>=5?"left":"center",COLUMN_WIDTHS[i]-18));
    x+=COLUMN_WIDTHS[i];
  });
  return y+row.height;
}
type Page={rows:RenderRow[];note:string[];summary:boolean;cost:boolean};
function paginate(rows:RenderRow[],notes:string[],includeCost:boolean):Page[]{
  const pages:Page[]=[];let page:Page={rows:[],note:[],summary:false,cost:false};let y=TOP+TABLE_HEAD;
  const push=()=>{pages.push(page);page={rows:[],note:[],summary:false,cost:false};y=TOP;};
  for(const row of rows){if(y+row.height>BOTTOM&&page.rows.length){push();y+=TABLE_HEAD;}page.rows.push(row);y+=row.height;}
  if(y+140>BOTTOM)push();
  page.summary=true;y+=140;
  if(notes.length){
    for(let i=0;i<notes.length;){
      const avail=Math.floor((BOTTOM-y-60)/LINE_H);
      if(avail<1){push();continue;}
      const count=Math.min(avail,notes.length-i);page.note=notes.slice(i,i+count);i+=count;y+=60+count*LINE_H;
      if(i<notes.length)push();
    }
  }
  if(includeCost){if(y+130>BOTTOM)push();page.cost=true;}
  if(page.rows.length||page.note.length||page.summary||page.cost||!pages.length)pages.push(page);
  return pages;
}
function drawSummary(ctx:CanvasRenderingContext2D,order:GlassOrder,y:number,p:Palette){
  y+=15;box(ctx,MARGIN,y,CONTENT_WIDTH,112,p.codeBg,p.line);
  const summary=summarizeGlassLines(order.lines||[]);
  text(ctx,"SİPARİŞ TOPLAMI",MARGIN+22,y+43,25,p.muted,750);
  text(ctx,`${order.lines.length} ölçü satırı`,MARGIN+22,y+84,31,p.text,650);
  text(ctx,`${summary.totalQty} ADET`,MARGIN+CONTENT_WIDTH*.58,y+77,40,p.accent,800,"center");
  const technical=rawGlassAreaM2(order.lines||[]);
  const technicalRounded=Math.round(technical*100)/100;
  const different=Math.abs(technicalRounded-summary.totalM2)>0.000001;
  text(ctx,"TEKNİK TOPLAM",A4_CANVAS_WIDTH-MARGIN-24,y+31,23,p.muted,750,"right");
  text(ctx,`${formatGlassM2(technicalRounded)} m²`,A4_CANVAS_WIDTH-MARGIN-24,y+72,40,p.accent,800,"right");
  if(different)text(ctx,`Satır yuvarlamalı hesap: ${formatGlassM2(summary.totalM2)} m²`,A4_CANVAS_WIDTH-MARGIN-24,y+99,23,p.muted,650,"right",CONTENT_WIDTH*.42);
  return y+125;
}
function drawNotes(ctx:CanvasRenderingContext2D,notes:string[],y:number,p:Palette){
  const h=48+notes.length*LINE_H;box(ctx,MARGIN,y+10,CONTENT_WIDTH,h,p.soft,p.line);
  text(ctx,"SİPARİŞ NOTU",MARGIN+18,y+42,23,p.muted,800);
  notes.forEach((n,i)=>text(ctx,n,MARGIN+18,y+78+i*LINE_H,27,p.text,550,"left",CONTENT_WIDTH-36));
  return y+h+12;
}
function drawCost(ctx:CanvasRenderingContext2D,order:GlassOrder,options:GlassOrderPdfOptions,y:number,p:Palette){
  const cost=calcGlassOrderCost(order,options.prices||[]);
  y+=12;box(ctx,MARGIN,y,CONTENT_WIDTH,104,p.soft,p.line);
  text(ctx,"CAMCI MALİYETİ",MARGIN+20,y+36,24,p.muted,750);
  text(ctx,`KDV: ${formatTl(cost.vatAmount)}`,MARGIN+20,y+79,30,p.text,650,"left",CONTENT_WIDTH*.5);
  text(ctx,formatTl(cost.payable),A4_CANVAS_WIDTH-MARGIN-20,y+76,38,p.accent,800,"right",CONTENT_WIDTH*.45);
}
function footer(ctx:CanvasRenderingContext2D,order:GlassOrder,index:number,count:number,p:Palette,preliminary:boolean){
  drawDocumentFooter(ctx,preliminary?"Cametrik · Ön kontrol · Kesim yapılmaz":"Cametrik · Camcı sipariş formu · "+(order.orderCode||"Sipariş"),index+1,count,p,A4_CANVAS_WIDTH,A4_CANVAS_HEIGHT,MARGIN);
}

function canvasToJpegBytes(canvas:HTMLCanvasElement):Promise<Uint8Array>{
  return new Promise((resolve,reject)=>{ const timer=window.setTimeout(()=>reject(new Error("PDF sayfası zamanında hazırlanamadı.")),20000); try { canvas.toBlob(async blob=>{window.clearTimeout(timer);if(!blob){reject(new Error("Sayfa görüntüsü alınamadı."));return;}try{resolve(new Uint8Array(await blob.arrayBuffer()));}catch(error){reject(error);}},"image/jpeg",.94); } catch(error) {window.clearTimeout(timer);reject(error);} });
}

export async function renderGlassOrderJpegPages(order: GlassOrder, options: GlassOrderPdfOptions = {}): Promise<JpegPdfPage[]> {
  if(typeof document==="undefined")throw new Error("Belge üretimi tarayıcıda çalışır.");
  const preliminary=Boolean(options.forcePreliminary)||!glassOrderMeasurementsVerified(order);
  const p=palette(Boolean(options.inkSaver),options.brandColor);
  const logo=await loadDocumentLogo(options.logoUrl);
  const {canvas: measureCanvas,ctx}=createPageCanvas();
  const rows=rowsFor(ctx,order);
  ctx.font=`550 27px ${FONT}`;
  const note=String(order.notes||"").trim();
  const pages=paginate(rows,note?wrap(ctx,note,CONTENT_WIDTH-36):[],Boolean(options.includeSupplierCost)&&!preliminary);
  measureCanvas.width=0; measureCanvas.height=0;
  const result:JpegPdfPage[]=[];
  for(const [index,page] of pages.entries()){
    const {canvas,ctx}=createPageCanvas();const textRuns=captureCanvasText(ctx);header(ctx,order,options,logo,p,preliminary);
    let y=TOP;
    if(page.rows.length){y=tableHeader(ctx,y,p);for(const row of page.rows)y=drawRow(ctx,row,y,p);}
    if(page.summary)y=drawSummary(ctx,order,y,p);
    if(page.note.length)y=drawNotes(ctx,page.note,y,p);
    if(page.cost)drawCost(ctx,order,options,y,p);
    footer(ctx,order,index,pages.length,p,preliminary);
    try { result.push({bytes:await canvasToJpegBytes(canvas),width:canvas.width,height:canvas.height,textRuns}); }
    finally { canvas.width=0; canvas.height=0; }
  }
  return result;
}

function jpegDataUrl(page:JpegPdfPage):Promise<string>{
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onerror=()=>reject(new Error("Yazdırma görüntüsü okunamadı."));
    reader.onload=()=>resolve(String(reader.result));
    reader.readAsDataURL(new Blob([new Uint8Array(page.bytes)],{type:"image/jpeg"}));
  });
}

/** A standalone A4 document; print and download use identical rendered pages. */
export async function showGlassOrderPrintPreview(target:Window,pages:JpegPdfPage[],orderCode:string,documentLabel="Camcı siparişi"){
  const doc=target.document;
  doc.open();
  doc.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Cam siparişi</title><style>
    *{box-sizing:border-box}body{margin:0;background:#e5eaf0;color:#15283f;font:15px system-ui,sans-serif}
    .toolbar{position:sticky;top:0;z-index:1;padding:12px 18px;background:#fff;border-bottom:1px solid #cbd5e1;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
    .toolbar strong{flex:1;min-width:180px}.toolbar button{border:0;background:#173e65;color:white;border-radius:8px;padding:10px 16px;font:inherit;font-weight:700;cursor:pointer}
    .toolbar button+button{background:#e5eaf0;color:#17283d}.sheet{display:block;width:min(100%,210mm);height:auto;margin:16px auto;background:white;box-shadow:0 4px 18px #25374e35}
    @page{size:A4 portrait;margin:0}
    @media print{html,body{margin:0!important;padding:0!important;background:white!important}.toolbar{display:none!important}.sheet{width:210mm!important;height:297mm!important;margin:0!important;box-shadow:none!important;break-after:page;page-break-after:always;object-fit:contain}.sheet:last-child{break-after:auto;page-break-after:auto}}
  </style></head><body><div class="toolbar"><strong id="caption">Camcı sipariş formu</strong><span>A4 · Dikey · Normal kâğıt</span><button id="print" disabled>Yazdır</button><button id="close">Kapat</button></div><main id="pages"></main></body></html>`);
  doc.close();
  doc.title=documentLabel+" · "+orderCode;
  doc.getElementById("caption")!.textContent=documentLabel+" · "+orderCode;
  const print=doc.getElementById("print") as HTMLButtonElement;
  print.onclick=()=>{target.focus();target.print();};
  (doc.getElementById("close") as HTMLButtonElement).onclick=()=>target.close();
  for(const [i,page] of pages.entries()){
    const img=doc.createElement("img");img.className="sheet";img.alt=`${documentLabel}, sayfa ${i+1}`;
    img.src=await jpegDataUrl(page);doc.getElementById("pages")!.append(img);await img.decode();
  }
  if(target.closed)return;
  print.disabled=false;
  // The decoded images are already available before the first print call.
  await new Promise<void>(resolve=>target.requestAnimationFrame(()=>target.requestAnimationFrame(()=>resolve())));
  target.focus();target.print();
}

export async function generateGlassOrderPdf(order: GlassOrder, options: GlassOrderPdfOptions = {}): Promise<GlassOrderPdfResult> {
  const pages = await renderGlassOrderJpegPages(order, options);
  const bytes = buildPdfFromJpegPages(pages);
  const filename = glassOrderPdfFilename(order, Boolean(options.forcePreliminary)||!glassOrderMeasurementsVerified(order));
  const payload = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([payload], { type: "application/pdf" });
  const file = new File([blob], filename, { type: "application/pdf" });
  return { blob, file, filename };
}

export function downloadPdfFile(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}
