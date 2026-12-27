import type { referenceMaterialPlan } from "./giosafe-materials";
import type { DocumentFirm } from "./document-style";
import { DOCUMENT_FONT, documentPalette, drawDocumentAntet, drawDocumentFooter, loadDocumentLogo } from "./document-style";
import { A4_CANVAS_WIDTH, A4_CANVAS_HEIGHT, buildPdfFromJpegPages, type JpegPdfPage } from "./glass-order-pdf";
import { captureCanvasText } from "./pdf-text-layer";

export type ReferencePlan = NonNullable<ReturnType<typeof referenceMaterialPlan>>;
export type ReferenceReportKind = "material" | "purchase" | "optimization" | "cost";
export const referenceReportTitles: Record<ReferenceReportKind,string> = {material:"MALZEME LİSTESİ",purchase:"ALÜMİNYUM ALIM PLANI",optimization:"KESİM OPTİMİZASYONU",cost:"İÇ MALİYET ANALİZİ"};
export type ReportSelection = {codes:string[];glass:boolean;accessories:boolean};
export type CostInput = {glass:number;aluminum:number;accessories:number;labor:number;other:number;netSales:number;vatRate:number;vatGlass:boolean;vatAluminum:boolean;vatAccessories:boolean};
const money = (n:number) => Math.round((n + Number.EPSILON) * 100) / 100;
const fmt = (n:number, digits=2) => n.toLocaleString("tr-TR",{minimumFractionDigits:digits,maximumFractionDigits:digits});
const currency = (n:number) => "₺"+fmt(n);

/** Compare like-for-like net values; procurement cash is not consumed material cost. No ledger writes. */
export function referenceCostAnalysis(plan:ReferencePlan, input:CostInput){
  if([input.glass,input.aluminum,input.accessories,input.labor,input.other,input.netSales,input.vatRate].some(n=>!Number.isFinite(n)||n<0)||input.vatRate>100)return null;
  const glass=money(plan.glassM2*input.glass),aluminum=money(plan.netKg*input.aluminum),scrap=money(plan.wasteKg*input.aluminum),purchase=money(plan.purchaseKg*input.aluminum);
  const vat=(amount:number,enabled:boolean)=>enabled?money(amount*input.vatRate/100):0;
  const cost=money(glass+aluminum+scrap+input.accessories+input.labor+input.other);
  const materialVat=money(vat(glass,input.vatGlass)+vat(aluminum+scrap,input.vatAluminum)+vat(input.accessories,input.vatAccessories));
  const procurement=money(glass+purchase+input.accessories+input.labor+input.other);
  const procurementVat=money(vat(glass,input.vatGlass)+vat(purchase,input.vatAluminum)+vat(input.accessories,input.vatAccessories));
  const profit=money(input.netSales-cost);
  const result={glass,aluminum,scrap,purchase,cost,materialVat,costWithMaterialVat:money(cost+materialVat),procurement,procurementVat,procurementCash:money(procurement+procurementVat),profit,markup:cost>0?profit/cost*100:null,margin:input.netSales>0?profit/input.netSales*100:null};
  if(Object.values(result).some(n=>n!==null&&(!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER/100)))return null;
  return result;
}

/** Transfer ONLY net consumed material into Studio. Crew, transport, other
 * expenses, VAT and full-bar procurement cash stay outside this override. */
export type MaterialConsumption = Pick<ReferencePlan,"glassM2"|"netKg"|"wasteKg">;
export function referenceMaterialNetCost(plan:MaterialConsumption,input:Pick<CostInput,"glass"|"aluminum"|"accessories">) {
  if([plan.glassM2,plan.netKg,plan.wasteKg,input.glass,input.aluminum,input.accessories].some(n=>!Number.isFinite(n)||n<0))return null;
  const glass=money(plan.glassM2*input.glass),aluminum=money(plan.netKg*input.aluminum),scrap=money(plan.wasteKg*input.aluminum);
  const total=money(glass+aluminum+scrap+input.accessories);
  return total>0&&[total,glass,aluminum,scrap].every(n=>Number.isFinite(n)&&n<=Number.MAX_SAFE_INTEGER/100)?{total,glass,aluminum,scrap,accessories:input.accessories}:null;
}

type Row={heading?:boolean;label:string;value:string};
export function referenceReportRows(plan:ReferencePlan,kind:ReferenceReportKind,selection:ReportSelection,costInput?:CostInput):Row[]{
  const row=(label:string,value="")=>({label,value});
  const heading=(label:string)=>({heading:true,label,value:""});
  if(kind==="cost"){
    const c=costInput&&referenceCostAnalysis(plan,costInput);if(!c||!costInput)return [];
    return [heading("TÜKETİLEN MALZEME VE GİDER · KDV HARİÇ"),row("Net cam alanı",fmt(plan.glassM2,3)+" m²"),row("Cam",currency(c.glass)),row("Kullanılan alüminyum (yaklaşık)",currency(c.aluminum)),row("Hurda / testere / uç payı (yaklaşık)",currency(c.scrap)),row("Aksesuar / motor · girilen toplam",currency(costInput.accessories)),row("İşçilik / yol · girilen toplam",currency(costInput.labor)),row("Diğer gider · girilen toplam",currency(costInput.other)),row("Toplam iç maliyet (KDV hariç)",currency(c.cost)),row("Malzemelerin KDV'si (girdi)",currency(c.materialVat)),row("Maliyet + malzeme KDV'si",currency(c.costWithMaterialVat)),heading("SATIŞ VE TAHMİNİ KÂR · KDV HARİÇ"),row("İskonto sonrası satış",currency(costInput.netSales)),row("Tahmini kâr",currency(c.profit)),row("Maliyet üzerinden kâr oranı",c.markup===null?"—":fmt(c.markup)+"%"),row("Satış üzerinden kâr marjı",c.margin===null?"—":fmt(c.margin)+"%"),heading("TAM STOK ALIMI · ALTERNATİF NAKİT İHTİYACI"),row("Tam boy alüminyum (yaklaşık)",currency(c.purchase)),row("Tam alım + diğer giderler (KDV hariç)",currency(c.procurement)),row("Alım malzemelerinin KDV'si",currency(c.procurementVat)),row("Toplam alım nakit ihtiyacı",currency(c.procurementCash)),row("Not","Net tüketim ile tam alım maliyeti toplanmaz.")];
  }
  const chosen=plan.profiles.filter(p=>selection.codes.includes(p.code));
  if(!chosen.length && (kind!=="material"||!selection.glass&&!selection.accessories))return [];
  const rows:Row[]=[heading("BELGE REFERANSLI ÖN KONTROL · KESİM / SİPARİŞ EMRİ DEĞİL"),row("PDF kapsamı",`${chosen.length}/${plan.profiles.length} profil kodu${kind==="material"?" · cam "+(selection.glass?"var":"yok")+" · aksesuar "+(selection.accessories?"var":"yok"):""}`)];
  if(kind==="material"&&selection.glass){rows.push(heading("CAMLAR · MM"));for(const g of plan.glassRows)rows.push(row(`${g.position} · ${g.color} · ${g.feature}`,`${g.widthMm} × ${g.heightMm} × ${g.quantity} adet`));rows.push(row("Toplam teknik cam alanı",fmt(plan.glassM2,3)+" m²"));}
  if(chosen.length)rows.push(heading(kind==="purchase"?"TAM STOK BOYLARI":kind==="optimization"?"STOK BOYU / KESİM YERLEŞİMİ":"PROFİL MALZEME LİSTESİ"));
  for(const p of chosen){
    rows.push(row(`${p.code} · ${p.name}`,`${p.stockMm} mm × ${p.bars} boy · ≈ ${fmt(p.purchaseKg)} kg`));
    if(kind!=="purchase"){
      rows.push(row("  Kesilecek toplam / fire / artan",`${p.usedMm} / ${p.wasteMm} / ${p.reusableMm} mm`));
      if(kind==="optimization")for(const [i,b] of p.barLayout.entries()){
        // Wrap by piece count, never discard rows or hide additional cuts.
        for(let j=0;j<b.pieces.length;j+=10)rows.push(row(`  Boy ${i+1}${j?" · devam":""} · kesimler (mm)`,b.pieces.slice(j,j+10).join(" + ")));
        rows.push(row("  Kalan",`${b.remaining} mm`));
      }
    }
  }
  if(chosen.length){const sum=(key:"bars"|"purchaseKg"|"usedMm"|"wasteMm"|"reusableMm")=>chosen.reduce((n,p)=>n+p[key],0);rows.push(heading("SEÇİLEN PROFİLLER TOPLAMI"),row("Tam boy / yaklaşık kg",`${sum("bars")} boy · ${fmt(sum("purchaseKg"))} kg`));if(kind!=="purchase")rows.push(row("Net / fire / tekrar kullanılabilir artan",`${sum("usedMm")} / ${sum("wasteMm")} / ${sum("reusableMm")} mm`));}
  if(kind==="material"&&selection.accessories){rows.push(heading("AKSESUAR / FİTİL / CONTA · ÖRNEKLER"));for(const a of plan.accessories)rows.push(row(a.name,`${a.mm==null?"":a.mm+" mm × "}${a.quantity} adet`));if(!plan.hasAccessoryEvidence)rows.push(row("Eksik kaynak","Tüm cepheler için aksesuar listesi doğrulanmadı."));}
  return rows;
}

export async function generateReferenceReportPdf(plan:ReferencePlan,kind:ReferenceReportKind,selection:ReportSelection,firm:DocumentFirm,orderCode:string,settings:{trim:number;kerf:number;threshold:number},cost?:CostInput){
  const rows=referenceReportRows(plan,kind,selection,cost);if(!rows.length)throw new Error("Belge için seçim ve doğrulanabilir veri gerekli.");
  const p=documentPalette(firm.brandColor),logo=await loadDocumentLogo(firm.logoUrl);const pages:JpegPdfPage[]=[];
  const chunk=31,total=Math.ceil(rows.length/chunk);if(total>60)throw new Error("Belge 60 sayfayı aşıyor; profil seçimini veya proje kapsamını bölün.");
  for(let page=0;page<total;page++){
    const canvas=document.createElement("canvas");canvas.width=A4_CANVAS_WIDTH;canvas.height=A4_CANVAS_HEIGHT;const ctx=canvas.getContext("2d");if(!ctx)throw new Error("PDF çizilemedi.");
    const runs=captureCanvasText(ctx),W=canvas.width,H=canvas.height,M=65,R=W-M;
    const txt=(text:string,x:number,y:number,size:number,color:string,weight=500,max=R-M,align:CanvasTextAlign="left")=>{ctx.font=`${weight} ${size}px ${DOCUMENT_FONT}`;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="middle";ctx.fillText(text,x,y,max);};
    ctx.fillStyle="#fff";ctx.fillRect(0,0,W,H);
    drawDocumentAntet(ctx,{...firm,title:referenceReportTitles[kind],date:new Date().toLocaleDateString("tr-TR"),code:orderCode,badge:kind==="cost"?"İÇ KULLANIM · MÜŞTERİYLE PAYLAŞMAYIN":"ÖN KONTROL · TEKNİK TEYİT GEREKLİ"},logo,p,W,M);
    txt(kind==="cost"?"Fiyatlar kullanıcı tarafından girilen KDV hariç tahminlerdir.":`Testere: ${settings.kerf} mm · iki uç toplam: ${settings.trim} mm · fire sınırı: ${settings.threshold} mm`,M,226,26,p.muted,600);
    txt(kind==="cost"?"Muhasebe fişi değildir; maliyeti ve fiyatı değiştirmez.":"Profil ağırlığı yaklaşık; ölçüler / uç açıları / stok ustaca teyit edilmelidir.",M,264,25,p.muted,600);
    const shown=rows.slice(page*chunk,(page+1)*chunk);
    shown.forEach((r,i)=>{const y=310+i*53;ctx.fillStyle=r.heading?p.band:i%2?p.soft:"#fff";ctx.fillRect(M,y,R-M,53);txt(r.label,M+14,y+26,r.heading?26:24,r.heading?p.bandText:p.ink,r.heading?800:600,r.heading?R-M-28: (R-M)*.53);if(r.value)txt(r.value,R-14,y+26,24,p.ink,650,(R-M)*.43,"right");});
    drawDocumentFooter(ctx,"Cametrik · Referanslı ön hesap · Üretici teyidi zorunludur",page+1,total,p,W,H,M);
    const bytes=await new Promise<Uint8Array>((resolve,reject)=>canvas.toBlob(async b=>{if(!b)return reject(new Error("PDF görüntüsü oluşturulamadı."));try{resolve(new Uint8Array(await b.arrayBuffer()));}catch(e){reject(e);}},"image/jpeg",0.92));
    pages.push({bytes,width:W,height:H,textRuns:runs});canvas.width=0;canvas.height=0;
  }
  return new File([new Uint8Array(buildPdfFromJpegPages(pages))],`ON_KONTROL_${kind.toUpperCase()}_${String(orderCode||"PROJE").replace(/[^a-zA-Z0-9_-]/g,"_").slice(0,48)}.pdf`,{type:"application/pdf"});
}
