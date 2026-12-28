import { useEffect, useMemo, useState } from "react";
import { estimateGioSafeAccessories } from "../lib/giosafe-automatic-cost";
import {gioSafeEquipmentCost,procurementUpliftPct,type GioSafeProcurement} from "../lib/giosafe-procurement";
import { gioSafeConsumptionPlan, gioSafeUnsupportedDimensions, parseExplicitNetRate, type GioSafeConsumption } from "../lib/giosafe-consumption-cost";
import { referenceMaterialNetCost } from "../lib/reference-material-report";
import { manualFacadeFingerprint } from "../lib/manual-cut-list";
import { type GioSafeReferenceItem } from "../lib/giosafe-reference";
import { getGioSafeCalibratedProfileRate, getGioSafeGlassRate, isGioSafeFinish, type GioSafeFinish, type GioSafePriceCatalog } from "../lib/giosafe-price-catalog";
import { GioSafeAccessoryPicker, type GioSafeAccessoryOption } from "./GioSafeAccessoryPicker";
import type { WorkshopSettings } from "../lib/workshop-settings";

type Props={items:readonly GioSafeReferenceItem[];workshop:WorkshopSettings;catalog?:GioSafePriceCatalog|null;procurement?:GioSafeProcurement;onUseMaterialCost:(total:number)=>void};
const fmt=(value:number,digits=2)=>value.toLocaleString("tr-TR",{minimumFractionDigits:digits,maximumFractionDigits:digits});
const fields=[["glass","Cam alış fiyatı / m²"],["aluminum","Alüminyum alış fiyatı / kg"],["accessories","Motor ve aksesuar · tüm proje"]] as const;
type CostValues = {glass:string;aluminum:string;accessories:string};
const inputRate=(rate:number|undefined)=>rate===undefined?"":String(rate).replace(".",",");

/** Only one common, exact glass layer order and separately documented
 * calibrated 153-15-03 Antrasit tariff may prefill this estimate. Retail
 * 153-15-01 SKU prices do not establish a 153-15-03 rate or density. */
export function catalogCostDefaults(items:readonly GioSafeReferenceItem[],catalog:GioSafePriceCatalog|null|undefined) {
  const supported=items.length>0&&items.every(item=>item.seriesId==="giosafe-giyotin"&&item.glassType==="4+12+4"&&item.aluminumColor==="Antrasit Gri");
  if(!supported || !catalog)return {glass:"",aluminum:""};
  const color=String(items[0].glassColor);
  const glass=items.every(item=>item.glassColor===color)?getGioSafeGlassRate(catalog,"4+12+4",color)?.netUnitPrice:undefined;
  const aluminum=getGioSafeCalibratedProfileRate(catalog,"Antrasit Gri")?.netUnitPrice;
  return {glass:inputRate(glass),aluminum:inputRate(aluminum)};
}

export function catalogAccessoryOptions(catalog:GioSafePriceCatalog|null|undefined,finish:GioSafeFinish="Antrasit Gri"):GioSafeAccessoryOption[] {
  return (catalog?.finishes[finish]||[]).filter(row=>["accessory","motor","remote","other"].includes(row.kind)).map(row=>({
    id:row.code,label:row.name+" · "+row.code,unit:row.unit==="piece"?"adet":row.unit==="m"?"m":row.unit==="kg"?"kg":null,netPrice:row.netUnitPrice
  }));
}

function CostFields({plan,items,catalog,procurement,onUseMaterialCost}:{plan:GioSafeConsumption;items:readonly GioSafeReferenceItem[];catalog?:GioSafePriceCatalog|null;procurement?:GioSafeProcurement;onUseMaterialCost:(total:number)=>void}){
  const factor=1+procurementUpliftPct(procurement)/100;
  const defaults=useMemo(()=>{
    const base=catalogCostDefaults(items,catalog);
    const kg=parseExplicitNetRate(base.aluminum);
    return {...base,aluminum:kg===null?"":inputRate(Math.round(kg*factor*100)/100)};
  },[items,catalog,factor]);
  const allowance=catalog?.accessoryMotorAllowance;
  const accessoryEstimate=useMemo(()=>estimateGioSafeAccessories(items,catalog,allowance?.netPerSystem),[items,catalog,allowance?.netPerSystem]);
  const equipment=procurement&&catalog?gioSafeEquipmentCost(items,catalog,procurement):undefined;
  const defaultAccessories=accessoryEstimate&&(!procurement||equipment)
    ?inputRate(Math.round((accessoryEstimate.total*factor+(equipment?.motor??0)+(equipment?.remote??0))*100)/100):"";
  const [values,setValues]=useState<CostValues>({...defaults,accessories:defaultAccessories});
  const [touched,setTouched]=useState({glass:false,aluminum:false,accessories:false});
  // Asynchronous tenant catalog loading or updates must not erase a value
  // the user explicitly changed for this project (including intentional blank).
  useEffect(()=>{
    setValues(prev=>({...prev,glass:touched.glass?prev.glass:defaults.glass,aluminum:touched.aluminum?prev.aluminum:defaults.aluminum,accessories:touched.accessories?prev.accessories:defaultAccessories}));
    setApplied(false);
  },[defaults.glass,defaults.aluminum,defaultAccessories,touched.glass,touched.aluminum,touched.accessories]);
  const finish=items[0]?.aluminumColor;
  const accessoryOptions=useMemo(()=>isGioSafeFinish(finish)&&items.every(item=>item.aluminumColor===finish)?catalogAccessoryOptions(catalog,finish):[],[catalog,items,finish]);
  const [applied,setApplied]=useState(false);
  const [allowEstimate,setAllowEstimate]=useState(false);
  const extrapolated=plan.source==="giosafe-extrapolated";
  const canUse=!extrapolated||allowEstimate;
  const glass=parseExplicitNetRate(values.glass),aluminum=parseExplicitNetRate(values.aluminum),accessories=parseExplicitNetRate(values.accessories);
  const cost=canUse&&glass!==null&&aluminum!==null&&accessories!==null?referenceMaterialNetCost(plan,{glass,aluminum,accessories}):null;
  return <details className="ml-disclosure ml-measure-review" aria-label="Gio-Safe tahmini tüketim maliyeti">
    <summary className="min-h-[44px] cursor-pointer font-semibold">Gio-Safe malzeme maliyetini hesapla · {extrapolated?"ölçü aralığı dışında · tahmin":"tahmin"}</summary>
    <div className="space-y-3 pt-2">
      <p className="text-xs font-semibold">Tahmini · KDV hariç · WinNice / Antrasit örnekleri</p>
      {extrapolated&&<div className="space-y-2 rounded-xl border border-amber-500/40 px-3 py-2">
        <p className="text-xs font-bold text-amber-200">Ölçü aralığı dışında · tahmin. Kesim veya sipariş için kullanmayın.</p>
        <label className="flex items-center gap-2 min-h-[44px] text-sm"><input type="checkbox" className="w-5 h-5 shrink-0" checked={allowEstimate} onChange={e=>{setAllowEstimate(e.target.checked);setApplied(false);}}/>Aralık dışı maliyet tahminini kullan</label>
      </div>}
      {canUse&&<>
      <div className="grid grid-cols-3 gap-2 text-xs">
        <div><small>Tahmini cam</small><p className="font-bold text-sm">{fmt(plan.glassM2,3)} m²</p></div>
        <div><small>Net profil</small><p className="font-bold text-sm">≈ {fmt(plan.netKg)} kg</p></div>
        <div><small>Hurda / testere</small><p className="font-bold text-sm">≈ {fmt(plan.wasteKg)} kg</p></div>
      </div>
      <p className="text-xs">{plan.facades} cephe · {plan.systems} sistem. Gerçek alış fiyatlarını kontrol edin.</p>
      {catalog ? <div className="space-y-1">
        <button type="button" className="cf-ghost min-h-[44px]" onClick={()=>{setValues(prev=>({...prev,...defaults}));setTouched({glass:false,aluminum:false,accessories:false});setValues(prev=>({...prev,accessories:defaultAccessories}));setApplied(false);}}>Katalog fiyatlarını yeniden uygula</button>
        <p className="text-xs" role="status">Katalog: {catalog.sourceDate} · Bu teklif için fiyatları değiştirebilirsiniz.</p>
        {!defaults.glass&&<p className="text-xs" role="status">Tam eşleşen tek cam fiyatı bulunamadı; alış fiyatını elle girin.</p>}
        {defaults.aluminum&&<p className="text-xs">153-15-03 Antrasit proje kg tarifesi · yaklaşık profil tüketimi.</p>}
        {!defaults.aluminum&&<p className="text-xs" role="status">153-15-03 Antrasit kg tarifesi bulunamadı; alış fiyatını elle girin.</p>}
        {accessoryEstimate?.basis==="catalog-rows"?<p className="text-xs">Aksesuar: ölçü × katalogdaki örnek takım, fitil ve conta tarifeleri. Seçilen motor ve kumanda ayrıca eklenir.</p>:allowance&&<p className="text-xs">Aksesuar yedek bütçesi: ₺{fmt(allowance.netPerSystem)} / sistem × {plan.systems} adet · {allowance.sourceDate} örneği. Gerçek parça fiyatları değişebilir.</p>}
      </div> : <div className="space-y-1">
        <button type="button" className="cf-ghost min-h-[44px]" onClick={()=>{setValues(prev=>({...prev,glass:"1625",aluminum:inputRate(Math.round(366.74*factor*100)/100)}));setTouched(prev=>({...prev,glass:true,aluminum:true}));setApplied(false);}}>Belgedeki fiyatları doldur</button>
        <p className="text-xs">Katalog mevcut değil. Yalnız doğrulamanız gereken eski örnek fiyatlar; motor/aksesuarı siz girin.</p>
      </div>}
      {procurement?.termMonths===12&&<p className="text-xs">Alüminyum ve aksesuar için vadeli nihai alış fiyatını girin; vade farkı tekrar eklenmez. Motor/kumanda da dahilse tüm proje toplamına alın.</p>}
      <div className="grid gap-2 sm:grid-cols-3">
        {fields.map(([key,label])=><label key={key} className="text-xs">{label} (₺, KDV hariç)
          <input type="text" inputMode="decimal" className="mt-1 block w-full min-h-[44px] rounded-lg border border-slate-600 bg-slate-950 text-white px-2" value={values[key]} aria-invalid={values[key].trim()!==""&&parseExplicitNetRate(values[key])===null||undefined} onChange={event=>{setValues(prev=>({...prev,[key]:event.target.value}));setTouched(prev=>({...prev,[key]:true}));setApplied(false);}} placeholder="Gerçek alış tutarı"/>
        </label>)}
      </div>
      {catalog&&<GioSafeAccessoryPicker options={accessoryOptions} onUseTotal={total=>{setValues(prev=>({...prev,accessories:inputRate(total)}));setTouched(prev=>({...prev,accessories:true}));setApplied(false);}}/>}
      {cost&&<div className="space-y-1 text-sm" aria-label="Tahmini net malzeme sonucu">
        <p>Cam: ₺{fmt(cost.glass)} · profil: ₺{fmt(cost.aluminum)} · hurda: ₺{fmt(cost.scrap)}</p>
        <p>Motor ve aksesuar: ₺{fmt(cost.accessories)}</p>
        <p className="font-bold">Tahmini malzeme toplamı: ₺{fmt(cost.total)}</p>
      </div>}
      <details>
        <summary className="min-h-[44px] cursor-pointer text-xs font-semibold">Hesap kapsamı ve kaynak</summary>
        <div className="text-xs space-y-2">
          <p>9 WinNice örneğinden türetilen model (280–350 cm × 220–280 cm ve belgelenen 400 × 270 cm, 3 kanat, aynı sistem özellikleri). {extrapolated&&"Örnek ölçü aralığı dışında yalnız maliyet tahmini yapılır; üretim veya kesim için kullanılamaz. "}153-15-03 Antrasit profil kg değerleri yaklaşık; üretim veya stok emri değildir. Eloksal listesi otomatik kullanılmaz.</p>
          <p>Bugünkü alış fiyatını doğrulayın. Ondalık virgül veya nokta, binlik ayracı olmadan; motor, fitil, conta ve aksesuar toplamı tüm proje için. Katalog yalnız eşleşen kalemlerin net fiyatını doldurur; yaklaşık profil ağırlığı değiştirilmez.</p>
          <p>KDV, işçilik, yol, diğer gider ve tekrar kullanılabilir kalan stok dahil değildir. Aktarım genel fireyi ikinci kez eklemez; mevcut malzeme tahmininin yerine geçer.</p>
        </div>
      </details>
      <button type="button" className="cf-ghost min-h-[44px]" disabled={!cost} onClick={()=>{if(cost){onUseMaterialCost(cost.total);setApplied(true);}}}>Malzeme maliyetine aktar</button>
      {applied&&<p role="status" className="text-xs">Tahmini malzeme tutarı teklife aktarıldı.</p>}
      </>}
    </div>
  </details>;
}
/** No partial computation when some facade is unsupported. Geometry/options
 * change resets the manually entered project accessory total as well as rates. */
export function GioSafeCostCalculator({items,workshop,catalog,procurement,onUseMaterialCost}:Props){
  const options={kerfMm:workshop.sawKerfMm,trimTotalMm:workshop.profileTrimTotalMm??20,maxScrapLengthMm:workshop.maxScrapLengthMm};
  const plan=useMemo(()=>!catalog&&items.some(i=>i.seriesId==="giosafe-giyotin"&&Number(i.widthCm)>350)?null:gioSafeConsumptionPlan(items,options)??gioSafeConsumptionPlan(items,{...options,allowShortHeightExtrapolation:true,allowBroadFinancialEstimate:!!catalog}),[items,options.kerfMm,options.trimTotalMm,options.maxScrapLengthMm,!!catalog]);
  if(!plan){
    if(!items.some(item=>item.seriesId==="giosafe-giyotin"))return null;
    const sizes=gioSafeUnsupportedDimensions(items);
    return <div className="rounded-xl border border-amber-500/40 px-3 py-2 space-y-1" role="status" aria-label="Gio-Safe malzeme hesabı mevcut değil">
      <strong className="text-sm">Otomatik malzeme tüketimi hesaplanamıyor</strong>
      {sizes.length>0&&<p className="text-xs">Katalog veya gerçek proje maliyeti gerekli: {sizes.join("; ")}.</p>}
      <p className="text-xs">Katalog fiyatı tek başına tüketim miktarını göstermez. Tüm projenin gerçek malzeme toplamını yukarıya girin veya yalnız satış fiyatıyla ilerleyin.</p>
    </div>;
  }
  const key=JSON.stringify([items.map(i=>manualFacadeFingerprint(i)),options,plan.source,procurement]);
  return <CostFields key={key} plan={plan} items={items} catalog={catalog} procurement={procurement} onUseMaterialCost={onUseMaterialCost}/>;
}
