import { amountInWords, safeName, type ReceiptDoc, type StatementDoc, type TableDoc } from "./exports";
import { A4_CANVAS_WIDTH, A4_CANVAS_HEIGHT, buildPdfFromJpegPages, type JpegPdfPage } from "../lib/glass-order-pdf";
import { documentPalette, DOCUMENT_FONT, drawDocumentAntet, drawDocumentFooter, loadDocumentLogo, type DocumentFirm } from "../lib/document-style";
import { captureCanvasText } from "../lib/pdf-text-layer";
import type { Cell } from "../lib/xlsx";
export type FinancePdfRequest = {kind:"table";name:string;doc:TableDoc}|{kind:"statement";name:string;doc:StatementDoc}|{kind:"receipt";name:string;doc:ReceiptDoc};
const money=(n:number)=>Number(n).toLocaleString("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2})+" ₺";
function date(iso:string){const m=String(iso||"").match(/^(\d{4})-(\d{2})-(\d{2})/);return m?`${m[3]}.${m[2]}.${m[1]}`:String(iso||"");}
const formatCell=(v:Cell, monetary:boolean)=>typeof v==="number"&&Number.isFinite(v)?monetary?money(v):v.toLocaleString("tr-TR"):String(v??"");
export type FinanceSection={title:string;header:string[];rows:string[][];moneyCols:number[]};
export function financePdfContent(request:FinancePdfRequest){
  const d=request.doc;const firm={companyName:d.companyName,companyAddress:d.companyLine,contactName:d.companyOwner,logoUrl:d.logoUrl||undefined,brandColor:d.brandColor||undefined};
  const twoCols=(title:string,rows:string[][]):FinanceSection=>({title,header:["Bilgi","Değer"],rows,moneyCols:[]});
  if(request.kind==="receipt"){
    const r=request.doc;
    return {firm,title:"TAHSİLAT MAKBUZU",code:r.documentNo||"—",date:date(r.date),landscape:false,sections:[twoCols("TAHSİLAT BİLGİLERİ",[["Ödemeyi yapan",r.payer||"—"],["Tutar",money(r.amount)],["Yazıyla",amountInWords(r.amount)],["Ödeme şekli",r.method],["İş / teklif",r.jobRef||"—"],["Açıklama",r.description||"—"]]),twoCols("İMZA",[["Teslim eden","________________"],["Teslim alan (kaşe / imza)","________________"]]),twoCols("NOTLAR",[["Belge niteliği","Bu belge mali değeri olan fatura yerine geçmez; tahsilatın alındığını gösterir."]]) ]};
  }
  if(request.kind==="statement"){
    const s=request.doc;const period=s.from||s.to?`${s.from?date(s.from):"Başlangıç"} – ${s.to?date(s.to):"Bugün"}`:"Tüm hareketler";
    const sections:FinanceSection[]=[twoCols("CARİ HESAP ÖZETİ",[["Müşteri",s.customerName],["Dönem",period],["Devreden",money(s.opening)],["Borç (iş tutarı)",money(s.debit)],["Alacak (ödeme)",money(s.credit)],["Kalan bakiye",money(s.closing)]]),{title:"HESAP HAREKETLERİ",header:["Tarih","Açıklama","Ödeme şekli","Borç","Alacak","Bakiye"],rows:s.rows.map(r=>[date(r.date),[r.description,r.ref].filter(Boolean).join(" · "),r.method,r.debit?money(r.debit):"",r.credit?money(r.credit):"",money(r.balance)]),moneyCols:[3,4,5]},twoCols("NOTLAR",[["Bakiye","Pozitif bakiye müşterinin kalan borcunu gösterir. Tutarlar KDV dahildir."],["Düzenlenme",s.printedAt]])];
    return {firm,title:"CARİ HESAP EKSTRESİ",code:"",date:"",landscape:false,sections};
  }
  const t=request.doc, moneyCols=t.moneyCols||[];const sections:FinanceSection[]=[];
  if(t.subtitle||t.summary?.length)sections.push(twoCols("RAPOR ÖZETİ",[...(t.subtitle?[["Kapsam",t.subtitle]]:[]),...(t.summary||[])]));
  sections.push({title:"RAPOR DETAYI",header:t.header.length?t.header:["Kayıt"],rows:t.rows.map(row=>t.header.map((_,i)=>formatCell(row[i],moneyCols.includes(i)))),moneyCols});
  sections.push(twoCols("NOTLAR",[["Vergi bilgisi",t.taxBasis||"Tutarlar KDV dahildir."],...(t.note?[["Not",t.note]]:[]),["Düzenlenme",new Date().toLocaleString("tr-TR",{timeZone:"Europe/Istanbul"})]]));
  return {firm,title:t.title.toLocaleUpperCase("tr"),code:"",date:"",landscape:t.header.length>=10,sections};
}

/** Break on measured text and Unicode code points, never ellipsize or shorten
 * a business value. Long individual rows are continued on following pages. */
export function wrapFinanceCell(value:string,maxWidth:number,measure:(text:string)=>number):string[]{
  const result:string[]=[];
  for(const para of String(value??"").split(/\r?\n/)){
    if(para===""){result.push("");continue;}
    let current="";
    for(const ch of Array.from(para)){
      if(current&&measure(current+ch)>maxWidth){result.push(current);current="";}
      current+=ch;
    }
    if(current)result.push(current);
  }
  return result.length?result:[""];
}

type DrawRow={cells:string[][]; widths:number[];height:number;kind:"title"|"header"|"row";moneyCols:number[];stripe?:boolean};
export function financePdfPagePlan(sections:FinanceSection[],availableWidth:number,availableHeight:number,measure:(text:string)=>number,lineHeight=31){
  const pages:DrawRow[][]=[];let page:DrawRow[]=[],used=0;
  const flush=()=>{if(page.length){pages.push(page);page=[];used=0;}};
  const push=(r:DrawRow)=>{page.push(r);used+=r.height;};
  for(const s of sections){
    const count=Math.max(1,s.header.length);const weights=count===2?[0.28,0.72]:Array.from({length:count},(_,i)=>s.moneyCols.includes(i)?0.95:i===1?1.45:1);const weight=weights.reduce((a,b)=>a+b,0);const widths=weights.map(w=>availableWidth*w/weight);
    const wrap=(cells:string[])=>widths.map((w,i)=>wrapFinanceCell(String(cells[i]??""),Math.max(1,w-20),measure));
    const height=(cells:string[][])=>Math.max(1,...cells.map(x=>x.length))*lineHeight+16;
    const title:DrawRow={cells:[[s.title]],widths:[availableWidth],height:44,kind:"title",moneyCols:[]};
    const headers=wrap(s.header),head:DrawRow={cells:headers,widths,height:height(headers),kind:"header",moneyCols:s.moneyCols};
    if(title.height+head.height+lineHeight+16>availableHeight)throw new Error("Rapor başlıkları sayfaya sığmıyor; belge oluşturulmadı.");
    const repeat=()=>{push(title);push(head);};
    if(used+title.height+head.height+lineHeight+16>availableHeight)flush();repeat();
    if(!s.rows.length){const r:DrawRow={cells:[["Kayıt yok."]],widths:[availableWidth],height:lineHeight+16,kind:"row",moneyCols:[]};push(r);continue;}
    for(const [index,row] of s.rows.entries()){
      const cells=wrap(row), max=Math.max(...cells.map(x=>x.length),1);let offset=0;
      while(offset<max){
        const capacity=Math.floor((availableHeight-used-16)/lineHeight);
        if(capacity<1){flush();repeat();continue;}
        const n=Math.min(capacity,max-offset),segment=cells.map(x=>x.slice(offset,offset+n));
        push({cells:segment,widths,height:n*lineHeight+16,kind:"row",moneyCols:s.moneyCols,stripe:index%2===1});offset+=n;
        if(pages.length>100)throw new Error("Rapor çok uzun; tarih aralığını daraltın. Belge eksik oluşturulmadı.");
      }
    }
  }
  flush();return pages;
}

export type SectionPdfContent = {firm:DocumentFirm;title:string;code:string;date:string;landscape:boolean;sections:FinanceSection[]};
export async function generateFinancePdf(request:FinancePdfRequest):Promise<File>{
  return generateSectionPdf(financePdfContent(request),request.name);
}
/** Shared, branded, accessible-text table document generation. */
export async function generateSectionPdf(d:SectionPdfContent,filename:string):Promise<File>{
  const W=d.landscape?A4_CANVAS_HEIGHT:A4_CANVAS_WIDTH,H=d.landscape?A4_CANVAS_WIDTH:A4_CANVAS_HEIGHT,M=65,top=230,bottom=H-112;
  const measureCanvas=document.createElement("canvas"),measureCtx=measureCanvas.getContext("2d");if(!measureCtx)throw new Error("PDF çizilemedi.");
  measureCtx.font=`700 23px ${DOCUMENT_FONT}`;const plan=financePdfPagePlan(d.sections,W-2*M,bottom-top,t=>measureCtx.measureText(t).width);if(!plan.length||plan.length>100)throw new Error("Rapor aralığını daraltın; eksik belge oluşturulmadı.");
  const pages:JpegPdfPage[]=[],p=documentPalette(d.firm.brandColor),logo=await loadDocumentLogo(d.firm.logoUrl);
  for(const [index,rows] of plan.entries()){
    const canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;const ctx=canvas.getContext("2d");if(!ctx)throw new Error("PDF çizilemedi.");const runs=captureCanvasText(ctx);
    ctx.fillStyle="#fff";ctx.fillRect(0,0,W,H);drawDocumentAntet(ctx,{...d.firm,title:d.title,code:d.code,date:d.date||new Date().toLocaleDateString("tr-TR")},logo,p,W,M);
    let y=top;
    for(const row of rows){let x=M;for(const [i,cell] of row.cells.entries()){
      const w=row.widths[i];ctx.fillStyle=row.kind==="title"?p.band:row.kind==="header"?p.header:row.stripe?p.soft:"#fff";ctx.fillRect(x,y,w,row.height);ctx.strokeStyle=p.line;ctx.lineWidth=1;ctx.strokeRect(x,y,w,row.height);
      ctx.font=`${row.kind==="row"?500:800} 23px ${DOCUMENT_FONT}`;ctx.fillStyle=row.kind==="title"?p.bandText:p.ink;ctx.textAlign=row.moneyCols.includes(i)?"right":"left";ctx.textBaseline="middle";for(const [j,line] of cell.entries())ctx.fillText(line,ctx.textAlign==="right"?x+w-10:x+10,y+24+j*31,w-20);
      x+=w;}
      y+=row.height;
    }
    drawDocumentFooter(ctx,"Cametrik · "+d.firm.companyName,index+1,plan.length,p,W,H,M);
    const bytes=await new Promise<Uint8Array>((resolve,reject)=>canvas.toBlob(async b=>{if(!b)return reject(new Error("PDF sayfası hazırlanamadı."));try{resolve(new Uint8Array(await b.arrayBuffer()));}catch(e){reject(e);}},"image/jpeg",0.93));
    pages.push({bytes,width:W,height:H,landscape:d.landscape,textRuns:runs});canvas.width=0;canvas.height=0;
  }
  return new File([new Uint8Array(buildPdfFromJpegPages(pages))],safeName(filename)+".pdf",{type:"application/pdf"});
}
