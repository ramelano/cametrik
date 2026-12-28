import type { SectionPdfContent, FinanceSection } from "../finance/finance-pdf";
import type { DocumentFirm } from "./document-style";
import type { QuoteRecord } from "./quote-workflow";
import type { ProfitTotals, studioProfit } from "./studio-profit";
import { readQuoteDeliveryDate } from "./quote-schedule";

export type ProjectDocumentKind = "agreement"|"delivery"|"cost";
export type ProjectDocumentFields = {payment:string;deliveryDate:string;warranty:string;terms:string;measured:string;deliveryMethod:string;workDone:string;notes:string};
export const projectDocumentFields = (q:QuoteRecord,kind:ProjectDocumentKind):ProjectDocumentFields => ({
  payment:"", deliveryDate:kind==="agreement"?readQuoteDeliveryDate(q)||"":"", warranty:"", terms:"",
  measured:"", deliveryMethod:"", workDone:"", notes:"",
});
export const projectDocumentLabels:Record<ProjectDocumentKind,string>={agreement:"Sözleşme",delivery:"Teslim tutanağı",cost:"Özet maliyet analizi"};
export const projectDocumentFilename=(kind:ProjectDocumentKind,code:unknown)=>({agreement:"SOZLESME",delivery:"TESLIM_TUTANAGI",cost:"OZET_MALIYET"}[kind]+"_"+String(code||"PROJE"));
const val=(value:unknown)=>String(value??"").trim()||"—";
const blank=(value:unknown)=>String(value??"").trim()||"________________";
const num=(n:number)=>Number.isFinite(n)?n.toLocaleString("tr-TR",{maximumFractionDigits:4}):"—";
const money=(n:number)=>Number.isFinite(n)?n.toLocaleString("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2})+" TL":"Hesaplanmadı";
const dt=(v:unknown)=>String(v??"").replace(/^(\d{4})-(\d{2})-(\d{2})$/,"$3.$2.$1");
const two=(title:string,rows:string[][]):FinanceSection=>({title,header:["Bilgi","Değer"],rows,moneyCols:[]});
export function projectDocAccess(q:QuoteRecord,kind:ProjectDocumentKind){return Boolean(q.id)&&["pending","approved"].includes(q.status)&& (kind!=="delivery"||q.status==="approved")&&!q.isDeleted;}

/** These are document drafts, not accounting entries or approval/receipt actions.
 * Customer-facing documents never read the quote cost estimate. All amounts in a
 * cost document come from the exact current quote calculation/saved snapshot. */
export function projectDocumentContent(kind:ProjectDocumentKind,quote:QuoteRecord,firm:DocumentFirm,totals:ProfitTotals,fields:ProjectDocumentFields,profit?:ReturnType<typeof studioProfit>):SectionPdfContent{
  if(!projectDocAccess(quote,kind))throw new Error("Bu proje için belge açılamıyor.");
  const items=Array.isArray(quote.items)?quote.items:[];
  if(!items.length||!Object.values(totals).every(Number.isFinite))throw new Error("Proje ölçülerini ve tutarlarını kontrol edin.");
  const customer=two("MÜŞTERİ VE PROJE BİLGİLERİ",[
    ["Müşteri",val(quote.customerName)],["Telefon",val(quote.customerPhone)],["Adres",val(quote.customerAddress)],
    ["Proje",val(quote.projectTitle)],["Sipariş kodu",val(quote.orderCode)],
  ]);
  const details:FinanceSection={title:"İŞİN TANIMI",header:["Cephe / sistem","Ölçü (mm)","Adet","Toplam alan (m²)"],moneyCols:[],rows:items.map(it=>{
    const w=Number(it.widthCm),h=Number(it.heightCm),q=Number(it.quantity??1);
    if(![w,h,q].every(Number.isFinite)||w<=0||h<=0||q<1||!Number.isInteger(q))throw new Error("Geçersiz cephe ölçüsü veya adedi.");
    return [[it.facadeName,it.seriesName||it.seriesId,it.glassType,it.glassColor,it.aluminumColor].filter(Boolean).join("\n"),num(10*w)+" × "+num(10*h),num(q),num(w*h*q/10000)];
  })};
  const commercial=two("TUTARLAR",[
    ["Toplam alan",num(totals.totalArea)+" m²"],["Ara toplam",money(totals.subtotal)],["İskonto",money(totals.discountAmount)],
    ["Satış (KDV hariç)",money(totals.grandTotal-totals.vatAmount)],["KDV",money(totals.vatAmount)],["Teklif toplamı",money(totals.grandTotal)],
  ]);
  const signatures=(left:string,right:string):FinanceSection=>({title:"İMZA ALANLARI",header:[left,right],rows:[["Ad soyad / imza\n\n\n","Ad soyad / imza\n\n\n"]],moneyCols:[]});
  let sections:FinanceSection[],title:string;
  if(kind==="agreement"){
    title="SÖZLEŞME TASLAĞI";
    sections=[customer,details,commercial,two("ÖDEME, TESLİM VE GARANTİ ŞARTLARI",[
      ["Ödeme şekli / planı",blank(fields.payment)],["Planlanan teslim tarihi",blank(dt(fields.deliveryDate))],
      ["Garanti koşulları / süresi",blank(fields.warranty)],["Tarafların ek şartları",blank(fields.terms)],
    ]),two("BELGE DURUMU",[["Taslak","İmzalanmak üzere hazırlanan iş bilgileri. Taraflar eksik alanları ve şartları birlikte tamamlamalıdır."]]),signatures("Firma yetkilisi","Müşteri")];
  }else if(kind==="delivery"){
    title="TESLİM TUTANAĞI";
    sections=[customer,details,two("TESLİM BİLGİLERİ",[
      ["Toplam alan",num(totals.totalArea)+" m²"],["Saha ölçümü",blank(fields.measured)],["Teslim şekli",blank(fields.deliveryMethod)],["Teslim tarihi",blank(dt(fields.deliveryDate))],["Yapılan işlem",blank(fields.workDone)],["Kontrol / eksik / not",blank(fields.notes)],
    ]),two("BELGE DURUMU",[["İmza bekliyor","Teslim tespiti imza ile kayıt altına alınır; belge oluşturulması sistemde işi teslim edilmiş olarak işaretlemez."]]),signatures("Teslim eden","Teslim alan")];
  }else{
    title="ÖZET MALİYET ANALİZİ";
    const costRows:string[][]=[];
    if(profit?.costValid){
      const c=profit.catalogMaterial;
      if(c){
        costRows.push(["Cam",money(c.glass)],["Alüminyum (kullanılan)",money(c.aluminum)],["Fire",money(c.scrap)],["Aksesuar",money(c.accessories)]);
        if(c.motor!==undefined&&c.remote!==undefined){
          costRows.push(["Motor ("+num(c.motorQuantity??0)+" adet)",money(c.motor)],["Kumanda ("+num(c.remoteQuantity??0)+" adet)",money(c.remote)],["Alış vadesi",c.procurementTermMonths===12?"12 ay · profil/fire/aksesuar +%"+c.procurementUpliftPct:"Peşin"]);
        }else costRows.push(["Motor / kumanda","Eski maliyet kaydı: ayrı ekipman bedeli yok."]);

      }else costRows.push(["Malzeme (fire hariç)",money(profit.materialBase)],["Fire",money(profit.scrap)]);
      costRows.push(["Malzeme toplamı",money(profit.material)],["İşçilik / ekip",money(profit.team)],["Yol / saha ulaşımı",money(profit.travel)],["Toplam tahmini maliyet",money(profit.totalCost)],["1 m² tahmini maliyet",money(profit.totalCost/totals.totalArea)],["Tahmini kâr",money(profit.profit)],["Kâr oranı (maliyete göre)",profit.totalCost>0?num(profit.profit/profit.totalCost*100)+"%":"—"],["Kâr marjı (satışa göre)",num(profit.marginPct)+"%"],["Kaynak",profit.fromSavedEstimate?"Teklifte kayıtlı maliyet tahmini":"Mevcut hesap; tahmini"]);
    }else costRows.push(["Maliyet durumu","Geçerli maliyet kaydı bulunamadı."],["Tahmini kâr","Hesaplanmadı"]);
    const c=profit?.costValid?profit.catalogMaterial:undefined;
    const fullBar=c?.fullStockTotal!==undefined?[two("ALTERNATİF TAM BOY ALIM · KDV HARİÇ",[
      ["Kullanılan profil",num(c.netKg??NaN)+" kg"],["Hurda fire",num(c.wasteKg??NaN)+" kg"],["Kullanılabilir artan",num(c.reusableKg??NaN)+" kg"],["Satın alınan tam boy profil",num(c.purchasedKg??NaN)+" kg"],["Tam boy profil alımı",money(c.fullStockAluminum??NaN)],["Tam boy malzeme alım ihtiyacı",money(c.fullStockTotal)],["Kapsam","Alternatif alım bütçesidir; işçilik, yol ve KDV ayrı. Tüketim maliyetine tekrar eklenmez."]
    ])]:[];
    sections=[two("İÇ KULLANIM",[["Belge","Firma içi maliyet belgesidir. Müşteriye gönderilmez."]]),customer,details,commercial,two("MALİYET VE TAHMİNİ KÂR · KDV HARİÇ",costRows),...fullBar,two("NOT",[["Hesap kapsamı","Teklif maliyeti ve kârı KDV hariçtir. Malzeme tüketimi satın alım nakit ihtiyacı, gerçek gider veya muhasebe kaydı değildir."]])];
  }
  return {firm,title,code:val(quote.orderCode),date:new Date().toLocaleDateString("tr-TR"),landscape:false,sections};
}
