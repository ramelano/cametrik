import { quoteGlassEstimates, quoteGlassSourceFingerprint, glassOrderMeasurementsVerified, lineM2, rawGlassAreaM2, summarizeGlassLines, type QuoteGlassSource, type QuoteGlassItem, type GlassOrder, type GlassOrderLine } from "./glass-order";
import { profileCutPlans } from "./system-opening";
import { fitFacadeDimensions } from "./document-layout";
import { documentReferenceProfiles, documentReferenceNote, documentPanelDetails, documentAccessoryRows } from "./document-reference";
import { A4_CANVAS_HEIGHT, A4_CANVAS_WIDTH, buildPdfFromJpegPages, type JpegPdfPage } from "./glass-order-pdf";
import { captureCanvasText } from "./pdf-text-layer";
import { DOCUMENT_FONT, documentPalette, loadDocumentLogo, drawDocumentAntet, drawDocumentFooter, type DocumentFirm } from "./document-style";
import { manualCutListStatus, type ManualCutState } from "./manual-cut-list";

export type ManufacturingQuote = Omit<QuoteGlassSource,"items"> & { items?: (QuoteGlassItem & {manualCutList?:unknown})[]; date?:string; deliveryDate?:string };
type ProfileRow = {code:string; name:string; mm:number|null; quantity:number|null; leftAngleDeg?:number|null; rightAngleDeg?:number|null; note?:string};
type GlassMeasurement = {position:string; widthMm:number; heightMm:number; quantity:number; actual?:GlassOrderLine};
type ControlLine = { text: string; kind: "section"|"title"|"detail"|"note"; profile?:ProfileRow };
type ManufacturingPage = Omit<ReturnType<typeof quoteGlassEstimates>[number],"rows"> & {
  index:number; rows:GlassMeasurement[]; profiles:ProfileRow[]; part:number; parts:number;
  kind:"legacy"|"control"; controlLines:ControlLine[]; profileVerified:boolean; glassVerified:boolean;
  productionReady:boolean; documentReady?:boolean; manualState:ManualCutState; withheld:boolean;
};

const fmtNullable=(v:number|null|undefined)=>v == null || !Number.isFinite(v) ? "—" : Number(v).toLocaleString("tr-TR",{maximumFractionDigits:6});
const technicalArea=(rows:GlassMeasurement[])=>rows.reduce((sum,r)=>sum+r.widthMm*r.heightMm*r.quantity/1e6,0);
const roundedBillableArea=(rows:GlassMeasurement[])=>Math.round(rows.reduce((sum,r)=>sum+lineM2(r),0)*100)/100;
const areaExact=(value:number)=>value.toLocaleString("tr-TR",{minimumFractionDigits:3,maximumFractionDigits:6});

/** Keep free-form commercial text out of the workshop copy. Dimensions,
 * quantities and catalog identifiers are structured fields and remain intact. */
const commercial = /[₺$€£¥]|(?:^|[^\p{L}])(?:TL|TRY|USD|EUR|GBP|KDV|fiyat|bedel|peşinat|ödeme|ücret|maliyet|borç|kar|k[âa]r|iskonto|kapora|tahsilat|price|cost|payment|deposit)(?=$|[^\p{L}])/iu;
const hiddenCommercial="Ticari metin çıkarıldı; ayrı kontrol edin.";
const docText=(value:unknown, fallback="—")=>{
  const text=String(value??"").trim();
  return !text ? fallback : commercial.test(text)?hiddenCommercial:text;
};

/** An issued historic order cannot certify changed current geometry. All current
 * rows must be reviewed against the exact source fingerprint, including count.
 * Match rows to facades conservatively; ambiguous free-form labels stay unverified. */
function verifiedGlassForFacades(quote:ManufacturingQuote,allowanceMm:number,order?:GlassOrder|null): Map<number,GlassOrderLine[]> {
  const result=new Map<number,GlassOrderLine[]>();
  const fingerprint=quoteGlassSourceFingerprint(quote,allowanceMm);
  if(!order || order.isDeleted || !fingerprint || order.quoteId!==quote.id || !glassOrderMeasurementsVerified(order,fingerprint))return result;
  const items=quote.items||[];
  const expected=items.reduce((sum,item)=>sum+Number(item.panels)*Number(item.quantity??1),0);
  if(!Number.isSafeInteger(expected)||expected<1||summarizeGlassLines(order.lines).totalQty!==expected)return result;
  if(items.length===1){result.set(0,order.lines);return result;}
  const labels=items.map(item=>String(item.facadeName||"").trim());
  if(labels.some(label=>!label)||new Set(labels).size!==labels.length)return result;
  for(const line of order.lines){
    const note=String(line.note||"").trim();
    const matches=labels.flatMap((label,index)=>note===label||note.startsWith(label+" · ")?[index]:[]);
    if(matches.length!==1)return new Map();
    const i=matches[0];result.set(i,[...(result.get(i)||[]),line]);
  }
  if(items.some((item,index)=>summarizeGlassLines(result.get(index)||[]).totalQty!==Number(item.panels)*Number(item.quantity??1)))return new Map();
  return result;
}

/** Bound every manual text line; preserve all text without ellipsizing names,
 * notes, document references or reviewer details. Each row's structured values
 * occur on its first line only so continuation pages never double quantities. */
function controlLines(text:string,kind:ControlLine["kind"],profile?:ProfileRow):ControlLine[]{
  const lines:ControlLine[]=[];
  for(const paragraph of text.split(/\r?\n/)){
    const chars=Array.from(paragraph);
    if(!chars.length){lines.push({text:"",kind});continue;}
    for(let i=0;i<chars.length;i+=66)lines.push({text:chars.slice(i,i+66).join(""),kind});
  }
  if(profile&&lines.length)lines[0].profile=profile;
  return lines;
}
function splitControlPages(blocks:ControlLine[][]):ControlLine[][]{
  const out:ControlLine[][]=[];let page:ControlLine[]=[];
  const push=()=>{if(page.length){out.push(page);page=[];}};
  for(const block of blocks){
    if(block.length<=36 && page.length+block.length>36)push();
    for(const row of block){if(page.length>=36)push();page.push(row);}
  }
  push();return out.length?out:[[]];
}

export function manufacturingPages(quote: ManufacturingQuote, allowanceMm: number, order?:GlassOrder|null) {
  const estimates=quoteGlassEstimates(quote.items,allowanceMm);
  const verifiedGlass=verifiedGlassForFacades(quote,allowanceMm,order);
  const plan=estimates.flatMap<ManufacturingPage>((estimate,index)=>{
    const {item,reference,calibrated,valid,copies,cut,reason}=estimate;
    const actual=verifiedGlass.get(index);
    const glassVerified=!!actual?.length;
    const rows:GlassMeasurement[]=actual?.map((line,i)=>({position:"Cam "+(i+1),widthMm:line.widthMm,heightMm:line.heightMm,quantity:line.quantity,actual:line}))||estimate.rows;
    const manual=manualCutListStatus(item);
    const profileVerified=manual.state==="verified";
    const legacyProfiles:ProfileRow[]=!valid?[]:reference?documentReferenceProfiles(item).map(([code,name,mm,perSystem])=>({code,name,mm,quantity:perSystem*copies}))
      :calibrated?calibrated.profiles.map(([code,name,mm,perSystem])=>({code,name,mm,quantity:perSystem*copies}))
      :profileCutPlans(item).flatMap(group=>{
        const counts=new Map<number,number>();
        for(const mm of group.lengths) counts.set(mm,(counts.get(mm)||0)+1);
        return Array.from(counts,([mm,quantity])=>({code:"—",name:group.name,mm,quantity}));
      });
    const profiles:ProfileRow[]=manual.list?manual.list.rows.map(row=>({code:row.code,name:row.name,mm:row.lengthMm,quantity:row.quantity,leftAngleDeg:row.leftAngleDeg,rightAngleDeg:row.rightAngleDeg,note:row.note})):legacyProfiles;
    const withheld=profiles.some(row=>commercial.test([row.code,row.name,row.note].join(" ")))||commercial.test([manual.list?.source,manual.list?.verifiedBy].join(" "))||
      rows.some(row=>row.actual&&commercial.test([row.actual.glassColor,row.actual.glassFeature,row.actual.holeNote,row.actual.measureReview?.evidence].join(" ")));
    const productionReady=valid&&profileVerified&&glassVerified&&!withheld;
    const common={item,index,reference,calibrated,valid,copies,cut,rows,reason,profileVerified,glassVerified,productionReady,manualState:manual.state as ManualCutState,withheld};
    if(manual.list||glassVerified){
      const blocks:ControlLine[][]=[];
      blocks.push(controlLines("CAM KESİM LİSTESİ (mm) · "+(glassVerified?"KAYITLI DOĞRULANMIŞ ÖLÇÜLER":reference?"BELGE ÖRNEĞİ · DOĞRULANMADI":calibrated?"BELGE ÖRNEKLERİNE DAYALI TAHMİN · DOĞRULANMADI":"TAHMİN · DOĞRULANMADI"),"section"));
      for(const [i,row] of rows.entries()){
        const detail=controlLines(`${row.position||"Cam "+(i+1)}: ${fmtNullable(row.widthMm)} × ${fmtNullable(row.heightMm)} mm · ${fmtNullable(row.quantity)} adet`,"title");
        if(row.actual){
          detail.push(...controlLines("Cam / işlem: "+docText(row.actual.glassColor)+" · "+docText(row.actual.glassFeature),"detail"));
          if(row.actual.holeNote)detail.push(...controlLines("Delik: "+docText(row.actual.holeNote),"detail"));
          if(row.actual.measureReview?.evidence)detail.push(...controlLines("Cam doğrulama kaynağı: "+docText(row.actual.measureReview.evidence),"note"));
        }
        blocks.push(detail);
      }
      if(!rows.length)blocks.push(controlLines(docText(reason,"Cam ölçüleri teyit edilmeli."),"note"));
      const area=technicalArea(rows),billable=roundedBillableArea(rows);
      blocks.push(controlLines(`Cam toplamı: ${rows.reduce((n,r)=>n+r.quantity,0)} adet · Teknik alan ${areaExact(area)} m²`,"title"));
      if(Math.abs(area-billable)>0.0000001)blocks.push(controlLines(`Satır yuvarlamalı hesap alanı: ${fmtNullable(billable)} m² (mali hesap değişmedi)`,"note"));
      if(calibrated)blocks.push(controlLines(calibrated.warning,"note"));
      blocks.push(controlLines("PROFİL KESİM LİSTESİ (mm) · "+(profileVerified?"KAYITLI DOĞRULANMIŞ":manual.list?"ELLE GİRİLEN TASLAK · TEYİT GEREKLİ":"TAHMİN / BELGE ÖRNEĞİ · TEYİT GEREKLİ"),"section"));
      if(manual.list){
        blocks.push(controlLines("Profil kaynağı: "+docText(manual.list.source),"detail"));
        blocks.push(controlLines("Doğrulayan: "+docText(manual.list.verifiedBy)+" · Tarih: "+(manual.list.verification?.verifiedAt?docText(manual.list.verification.verifiedAt):"—"),"detail"));
      }
      for(const [i,row] of profiles.entries()){
        const id="P"+String(i+1).padStart(2,"0");
        const detail=controlLines(id+" · "+docText(row.name)+" · Kod: "+docText(row.code),"title",row);
        detail.push(...controlLines(`Boy: ${fmtNullable(row.mm)} mm | Adet: ${fmtNullable(row.quantity)} | Sol: ${fmtNullable(row.leftAngleDeg)}° | Sağ: ${fmtNullable(row.rightAngleDeg)}°`,"detail"));
        if(row.note)detail.push(...controlLines(id+" Not: "+docText(row.note),"note"));
        blocks.push(detail);
      }
      if(!profiles.length)blocks.push(controlLines("Profil kesim satırı yok; üretici listesi ve usta doğrulaması gerekli.","note"));
      const content=splitControlPages(blocks);
      return content.map((lines,part)=>({...common,kind:"control" as const,profiles:lines.flatMap(line=>line.profile?[line.profile]:[]),controlLines:lines,part,parts:content.length}));
    }
    const count=Math.max(1,Math.ceil(profiles.length/17));
    return Array.from({length:count},(_,part)=>({...common,kind:"legacy" as const,profiles:profiles.slice(part*17,(part+1)*17),controlLines:[] as ControlLine[],part,parts:count}));
  });
  // Do not label any page of a mixed-readiness document as a completed production
  // form. Its per-facade status still displays independently.
  const documentReady=plan.length>0&&plan.every(page=>page.productionReady);
  return plan.map(page=>({...page,documentReady}));
}
export function manufacturingFilename(orderCode: unknown) {
  const safe=String(orderCode||"PROJE").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z0-9._-]+/g,"_").replace(/^_+|_+$/g,"").slice(0,48)||"PROJE";
  return `IMALAT_FORMU_${safe}.pdf`;
}
const fmt=(v:number)=>Number(v).toLocaleString("tr-TR",{maximumFractionDigits:2});
const FONT=DOCUMENT_FONT;
export async function renderManufacturingJpegPages(quote:ManufacturingQuote,companyName:string,allowanceMm:number,order?:GlassOrder|null,firm:DocumentFirm={}):Promise<JpegPdfPage[]>{
  const pages=manufacturingPages(quote,allowanceMm,order);
  if(!pages.length)throw new Error("İmalat formu için en az bir cephe gerekli.");
  const output:JpegPdfPage[]=[];
  const p=documentPalette(firm.brandColor),logo=await loadDocumentLogo(firm.logoUrl);
  const antetFirm={...firm,companyName:docText(companyName,"Cametrik"),companyPhone:docText(firm.companyPhone,""),contactName:docText(firm.contactName,""),companyEmail:docText(firm.companyEmail,""),companyAddress:docText(firm.companyAddress,"")};
  for(const [pageNo,page] of pages.entries()){
    const canvas=document.createElement("canvas");canvas.width=A4_CANVAS_WIDTH;canvas.height=A4_CANVAS_HEIGHT;
    const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Belge çizilemedi.");
    const textRuns=captureCanvasText(ctx);
    const W=canvas.width,H=canvas.height,M=65,R=W-M;
    const {ink,muted,accent:teal,line,band:soft,soft:light}=p;
    const rect=(x:number,y:number,w:number,h:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
    const txt=(value:unknown,x:number,y:number,size=27,color=ink,weight=500,max=1450,align:CanvasTextAlign="left")=>{
      ctx.font=`${weight} ${size}px ${FONT}`;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="middle";
      ctx.fillText(String(value??"—"),x,y,max);
    };
    const rule=(y:number)=>rect(M,y,R-M,2,line);
    const band=(title:string,y:number)=>{rect(M,y,R-M,50,soft);txt(title,W/2,y+25,28,p.bandText,800,R-M-36,"center");};
    const {item,cut,copies}=page;
    if(page.kind==="control"){
      rect(0,0,W,H,"#ffffff");
      drawDocumentAntet(ctx,{...antetFirm,title:"İMALAT FORMU",date:docText(quote.date,""),code:docText(quote.orderCode,"Proje"),badge:"ATÖLYE NÜSHASI · FİYATSIZ"},logo,p,W,M);
      rect(M,199,R-M,110,page.documentReady?soft:"#fff0df");
      txt(page.documentReady?"CAM VE PROFİL DOĞRULANDI · USTA KONTROLÜ":"ÖN KONTROL · KESİM YAPMAYIN",M+18,226,30,page.documentReady?teal:"#8b431a",800,R-M-36);
      txt(`CAM: ${page.glassVerified?"DOĞRULANDI":"DOĞRULANMADI"} · PROFİL: ${page.profileVerified?"DOĞRULANDI":page.manualState==="stale"?"GÜNCEL DEĞİL":"DOĞRULANMADI"}`,M+18,273,27,page.documentReady?teal:"#8b431a",800,R-M-36);
      txt(`CEPHE ${page.index+1} · ${docText(item.facadeName,"Cephe")} · Bölüm ${page.part+1}/${page.parts}`,M,341,30,ink,750,R-M);
      txt(docText(quote.projectTitle),M,389,27,muted,600,1060);
      txt(`Teslim: ${docText(quote.deliveryDate,"Belirtilmedi")}`,R,389,25,muted,600,440,"right");
      let y=430;page.controlLines.forEach((row,i)=>{
        if(row.kind==="section") { rect(M,y,R-M,40,soft);txt(row.text,W/2,y+20,26,p.bandText,800,R-M-30,"center"); }
        else { if(row.kind==="title")rect(M,y,R-M,40,i%2?light:p.header);txt(row.text,M+16,y+20,row.kind==="note"?23:26,row.kind==="note"?muted:ink,row.kind==="title"?750:550,R-M-32); }
        y+=44;
      });
      const status=page.documentReady?"Kayıtlı doğrulamalar mevcut; usta son fiziksel kontrolünü ve üretici talimatlarını uygular.":"Cam ve profil doğrulanmadan kesime başlanmaz; eksik açı, boy veya adet yerine tahmin kullanılmaz.";
      rule(H-235);txt(status,M,H-207,24,page.documentReady?teal:"#8b431a",750,R-M);
      if(page.withheld)txt("Ticari metin çıktıdan çıkarıldı; eksik özel notları usta ile ayrıca teyit edin.",M,H-173,23,"#8b431a",650,R-M);
      txt("Son kontrol eden: ____________________  Tarih: ______________  İmza: ______________",M,H-125,25,ink,550,R-M);
      drawDocumentFooter(ctx,"Cametrik · Atölye kontrol formu",pageNo+1,pages.length,p,W,H,M);
      const bytes=await new Promise<Uint8Array>((resolve,reject)=>canvas.toBlob(async blob=>{try{if(!blob)throw new Error("Sayfa oluşturulamadı.");resolve(new Uint8Array(await blob.arrayBuffer()));}catch(error){reject(error);}},"image/jpeg",.94));
      output.push({bytes,width:W,height:H,textRuns});canvas.width=0;canvas.height=0;continue;
    }
    rect(0,0,W,H,"#ffffff");
    drawDocumentAntet(ctx,{...antetFirm,title:"İMALAT FORMU",date:docText(quote.date,""),code:docText(quote.orderCode,"Proje"),badge:"ATÖLYE NÜSHASI · FİYATSIZ"},logo,p,W,M);
    rect(M,199,R-M,81,page.reference?soft:"#fff0df");
    txt(page.reference?"REFERANS BOYLARI · KESİM YAPMAYIN · ONAY BEKLENİYOR":page.calibrated?"BELGE ÖRNEKLERİNE DAYALI TAHMİN · KESİM YAPMAYIN":"TAHMİNİ ÖLÇÜLER · KESİM YAPMAYIN",M+18,226,30,page.reference?teal:"#8b431a",800,R-M-36);
    txt("CAM: DOĞRULANMADI · PROFİL: DOĞRULANMADI — usta onayı gerekli.",M+18,259,24,page.reference?teal:"#8b431a",600,R-M-36);
    txt(`CEPHE ${page.index+1}${page.parts>1? ` · ${page.part+1}/${page.parts}`:""}  |  ${docText(item.facadeName,"Cephe")}`,M,318,30,teal,800,R-M);
    txt(docText(quote.projectTitle),M,362,29,ink,750,980);
    txt(`Teslim: ${docText(quote.deliveryDate,"Belirtilmedi")}`,R,362,26,muted,600,480,"right");rule(389);
    // Proportional external dimensions; panels and profile locations are schematic, not cross sections.
    rect(M,405,R-M,330,light);
    txt("SİSTEM VE MALZEME",M+18,437,24,teal,800,900);
    txt(docText(item.seriesName,String(item.mechType||"Sistem belirtilmemiş")),M+18,475,29,ink,750,840);
    txt(`Profil rengi: ${item.aluminumColor||"—"}`,M+18,514,26,ink,550,840);
    txt(`Cam: ${item.glassColor||"—"} · ${item.glassShortLabel||item.glassFeature||item.glassType||"—"}`,M+18,551,26,ink,550,840);
    txt(page.valid?`Dış ölçü: ${fmt(cut.width)} × ${fmt(cut.height)} mm`:"Geçersiz ölçü / yapılandırma",M+18,592,30,ink,800,840);
    txt(page.valid?`${copies} sistem · ${cut.panels} cam/sistem · ${fmt(cut.width*cut.height*copies/1e6)} m² dış alan`:"Ölçüleri yeniden kontrol edin",M+18,632,26,ink,650,840);
    txt(`Hareket: ${item.openingDirection||"Belirtilmedi"}`,M+18,670,25,muted,550,840);
    txt("Ön görünüş · profil kesiti/bağlantı detayı değildir.",M+18,706,23,muted,550,840);
    if(page.valid){
      const fit=fitFacadeDimensions([cut.width],[cut.height],400,225);
      const w=fit.width,h=fit.height,cx=R-260,cy=565,x=cx-w/2,y=cy-h/2;
      rect(x,y,w,h,teal);
      const n=Math.min(14,cut.panels),b=Math.min(7,w/10,h/10),iw=w-2*b,ih=h-2*b;
      for(let i=0;i<n;i++){
        const horizontal=cut.horizontal,xx=x+b+(horizontal?0:i*iw/n),yy=y+b+(horizontal?i*ih/n:0);
        rect(xx,yy,horizontal?iw:Math.max(1,iw/n-2),horizontal?Math.max(1,ih/n-2):ih,"#d7e8e9");
        if((horizontal?ih/n:iw/n)>20)txt(`C${i+1}`,horizontal?cx:xx+iw/n/2,horizontal?yy+ih/n/2:cy,21,ink,700,horizontal?iw-3:iw/n-2,"center");
      }
      rect(x,y-13,w,2,teal);rect(x,y-19,2,13,teal);rect(x+w-2,y-19,2,13,teal);
      txt(`EN ${fmt(cut.width)} mm`,cx,y-29,23,teal,700,460,"center");
      txt(`BOY ${fmt(cut.height)} mm`,cx,y+h+20,23,teal,700,460,"center");
      txt("C1… = cam sırası (temsili)",cx,714,21,muted,550,450,"center");
    }
    band(page.reference?"CAM LİSTESİ · BELGE REFERANSI (mm)":page.calibrated?"CAM LİSTESİ · BELGE ÖRNEĞİ TAHMİNİ (mm)":"CAM LİSTESİ · TAHMİN (mm)",752);
    let rowY=802;
    for(const row of page.rows){
      rect(M,rowY,R-M,47,rowY%2?light:"#ffffff");
      txt(docText(row.position,"Eşit bölmeli genel tahmin"),M+15,rowY+24,25,ink,600,630);
      txt(`${row.widthMm} × ${row.heightMm} mm`,M+725,rowY+24,28,ink,750,400);
      txt(`${row.quantity} adet`,R-18,rowY+24,27,ink,750,220,"right");rowY+=47;
    }
    if(!page.rows.length){txt(page.reason||"Cam ölçüsü yok; elle kontrol edin.",M+15,rowY+24,25,"#8b431a",650,R-M-30);rowY+=47;}
    const area=technicalArea(page.rows),billable=roundedBillableArea(page.rows);
    txt(`Toplam: ${page.rows.reduce((sum,row)=>sum+row.quantity,0)} cam · Teknik ${areaExact(area)} m²`,R,rowY+19,25,teal,750,R-M,"right");
    if(Math.abs(area-billable)>0.0000001)txt(`Satır yuvarlamalı hesap alanı: ${fmtNullable(billable)} m²`,R,rowY+43,22,muted,550,R-M,"right");
    let py=rowY+65;
    band(page.reference?"PROFİL LİSTESİ · REFERANS BOYLARI":page.calibrated?"PROFİL LİSTESİ · BELGE ÖRNEĞİ TAHMİNİ":"PROFİL LİSTESİ · TAHMİNİ BOYLAR",py);py+=50;
    rect(M,py,R-M,49,p.header);
    txt("NO",M+14,py+25,21,teal,800,60);
    txt("PROFİL / KATALOG KODU",M+80,py+25,22,teal,800,650);
    txt(page.reference?"REF. mm":"TAHM. mm",M+820,py+25,21,teal,800,145,"right");
    txt("ADET",M+930,py+25,21,teal,800,100,"right");
    txt("KESİN mm / ADET",M+1150,py+25,20,teal,800,205,"right");
    txt("SOL / SAĞ °",M+1400,py+25,21,teal,800,220,"right");py+=49;
    for(const [i,profile] of page.profiles.entries()){
      rect(M,py,R-M,51,i%2?"#ffffff":light);
      txt(`P${String(page.part*17+i+1).padStart(2,"0")}`,M+12,py+24,21,muted,750,60);
      txt(profile.name,M+80,py+15,25,ink,700,625);
      txt(profile.code==="—"?"Katalog kodu: ______________":profile.code,M+80,py+38,20,muted,550,625);
      txt(fmt(profile.mm),M+820,py+25,27,ink,800,145,"right");
      txt(profile.quantity,M+930,py+25,27,ink,800,100,"right");
      txt("______ / ___",M+1150,py+25,25,muted,500,205,"right");
      txt("_____ / _____",M+1400,py+25,25,muted,500,220,"right");py+=51;
    }
    if(!page.profiles.length){txt("Profil kesimi oluşturulmadı; üretici listesi gereklidir.",M+15,py+25,25,"#8b431a",650,R-M-30);py+=50;}
    // Short draft lists leave room for a practical reading aid rather than an empty page.
    if(page.reference && page.item.seriesId!=="giosafe-giyotin" && py<1550){
      const panels=documentPanelDetails(item), accessories=documentAccessoryRows(item);
      txt(documentReferenceNote(item),M,py+22,24,muted,650,R-M);
      py+=51;
      if(panels.length){
        band("KANAT BAZASI / KAPAK · SOL - SAĞ",py);py+=50;
        for(const p of panels){txt(`K${p.panel}   Baza: ${fmt(p.base)} mm   Sol: ${p.left}   Sağ: ${p.right}`,M+16,py+18,24,ink,600,R-M-32);py+=36;}
      }
      band("AKSESUAR KONTROLÜ · ÖRNEK DAĞILIMI",py);py+=50;
      const colW=(R-M)/2;
      for(const [i,a] of accessories.entries()){
        const x=M+14+(i%2)*colW,y=py+Math.floor(i/2)*34+17;
        txt(`${a.name}${a.mm?` · ${fmt(a.mm)} mm`:""} × ${a.quantity}`,x,y,22,ink,550,colW-28);
      }
      py+=Math.ceil(accessories.length/2)*34;
    } else if(py < 1550){
      const sy=py+35;
      rect(M,sy,R-M,320,light);
      txt("USTA İÇİN · BİR SATIR NASIL OKUNUR?",M+18,sy+35,27,teal,800,R-M-36);
      txt("P01 = listedeki parça numarası. Boy ve adet sütununu aynı satırdan okuyun.",M+18,sy+78,25,ink,550,R-M-36);
      const ax=M+300,bx=R-300,ay=sy+160;
      rect(ax,ay,bx-ax,42,"#d3e6e0");rect(ax,ay,5,42,teal);rect(bx-5,ay,5,42,teal);
      rect(ax,ay-22,bx-ax,2,teal);rect(ax,ay-31,2,18,teal);rect(bx-2,ay-31,2,18,teal);
      txt("Nihai boy (mm) — katalogdan teyit",W/2,ay-39,26,ink,650,800,"center");
      txt("SOL UÇ: ___°",ax,ay+78,24,muted,700,390,"left");txt("SAĞ UÇ: ___°",bx,ay+78,24,muted,700,390,"right");
      txt("Çizim yalnızca ölçünün okunmasını gösterir; gerçek profil kesiti ve uç açıları bu örnekte gösterilmez.",M+18,sy+292,23,muted,550,R-M-36);
      py=sy+320;
    }
    const fy=page.profiles.length<=9?Math.min(2030,py+28):Math.min(H-300,Math.max(py+22,2030));
    rule(fy);
    txt("KESİM ÖNCESİ USTA KONTROLÜ",M,fy+29,26,teal,800,R-M);
    txt("1. Profil kodu ve stok doğrula  ·  2. Kesin boy ve adedi yaz  ·  3. Sol/sağ uç açısını yaz",M,fy+65,25,ink,600,R-M);
    txt("4. Testere payı, delik ve bağlantı detaylarını katalogdan doğrula.  5. İmzala.",M,fy+99,25,ink,600,R-M);
    txt("Kontrol eden: ____________________     Tarih: ______________     İmza: ______________",M,fy+139,25,ink,500,R-M);
    txt(page.reference?"Kaynak: aynı yapılandırmaya ait örnek; uç açıları verilmemiştir.":page.calibrated?"Kaynak: Winnice belge örneklerinden türetilen tahmin; uç açıları doğrulanmadı.":"Kaynak: genel tahmin; üretici profili, adetleri ve düşümleri doğrulanmadı.",M,fy+177,23,muted,550,R-M);
    if(page.calibrated && (!page.calibrated.insideObservedRange||!page.calibrated.remainderObserved))txt([!page.calibrated.insideObservedRange?"Gözlenen ölçü aralığı dışında.":"",!page.calibrated.remainderObserved?"Kanat yuvarlama durumu gözlenmedi.":""].filter(Boolean).join(" "),M,fy+203,22,"#8b431a",750,R-M);
    if(!page.calibrated && fy+240<H-105){
      txt("ATÖLYE NOTLARI / KATALOG VE İŞLEME DETAYI",M,fy+237,24,teal,750,R-M);
      for(let y=fy+285;y<H-95;y+=60)rule(y);
    }
    drawDocumentFooter(ctx,"Cametrik · Atölye kontrol formu",pageNo+1,pages.length,p,W,H,M);
    const bytes=await new Promise<Uint8Array>((resolve,reject)=>canvas.toBlob(async blob=>{try{if(!blob)throw new Error("Sayfa oluşturulamadı.");resolve(new Uint8Array(await blob.arrayBuffer()));}catch(error){reject(error);}},"image/jpeg",.94));
    output.push({bytes,width:W,height:H,textRuns});canvas.width=0;canvas.height=0;
  }
  return output;
}
export async function generateManufacturingPdf(quote:ManufacturingQuote,companyName:string,allowanceMm:number,order?:GlassOrder|null,firm:DocumentFirm={}){
  const pages=await renderManufacturingJpegPages(quote,companyName,allowanceMm,order,firm);
  const bytes=buildPdfFromJpegPages(pages);
  return new File([new Uint8Array(bytes)],manufacturingFilename(quote.orderCode),{type:"application/pdf"});
}
