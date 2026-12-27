import { useMemo, useState } from "react";
import { gioSafeConsumptionPlan, parseExplicitNetRate, type GioSafeConsumption } from "../lib/giosafe-consumption-cost";
import { referenceMaterialNetCost } from "../lib/reference-material-report";
import { manualFacadeFingerprint } from "../lib/manual-cut-list";
import type { GioSafeReferenceItem } from "../lib/giosafe-reference";
import type { WorkshopSettings } from "../lib/workshop-settings";

type Props={items:readonly GioSafeReferenceItem[];workshop:WorkshopSettings;onUseMaterialCost:(total:number)=>void};
const fmt=(value:number,digits=2)=>value.toLocaleString("tr-TR",{minimumFractionDigits:digits,maximumFractionDigits:digits});
const fields=[["glass","Cam alış fiyatı / m²"],["aluminum","Alüminyum alış fiyatı / kg"],["accessories","Motor ve aksesuar · tüm proje"]] as const;
function CostFields({plan,onUseMaterialCost}:{plan:GioSafeConsumption;onUseMaterialCost:(total:number)=>void}){
  const [values,setValues]=useState({glass:"",aluminum:"",accessories:""});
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
      <p className="text-xs">{plan.facades} cephe · {plan.systems} sistem. Gerçek alış fiyatlarını girin.</p>
      <div className="space-y-1">
        <button type="button" className="cf-ghost min-h-[44px]" onClick={()=>{setValues(prev=>({...prev,glass:"1625",aluminum:"366,74"}));setApplied(false);}}>Belgedeki fiyatları doldur</button>
        <p className="text-xs">27.12.2026 örnek fiyatı; motor/aksesuarı siz girin.</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {fields.map(([key,label])=><label key={key} className="text-xs">{label} (₺, KDV hariç)
          <input type="text" inputMode="decimal" className="mt-1 block w-full min-h-[44px] rounded-lg border border-slate-600 bg-slate-950 text-white px-2" value={values[key]} aria-invalid={values[key].trim()!==""&&parseExplicitNetRate(values[key])===null||undefined} onChange={event=>{setValues(prev=>({...prev,[key]:event.target.value}));setApplied(false);}} placeholder="Gerçek alış tutarı"/>
        </label>)}
      </div>
      {cost&&<div className="space-y-1 text-sm" aria-label="Tahmini net malzeme sonucu">
        <p>Cam: ₺{fmt(cost.glass)} · profil: ₺{fmt(cost.aluminum)} · hurda: ₺{fmt(cost.scrap)}</p>
        <p>Motor ve aksesuar: ₺{fmt(cost.accessories)}</p>
        <p className="font-bold">Tahmini malzeme toplamı: ₺{fmt(cost.total)}</p>
      </div>}
      <details>
        <summary className="min-h-[44px] cursor-pointer text-xs font-semibold">Hesap kapsamı ve kaynak</summary>
        <div className="text-xs space-y-2">
          <p>7 WinNice örneğinden türetilen model (280–350 cm × 220–280 cm, 3 kanat, aynı sistem özellikleri). {extrapolated&&"200–219,9 cm yükseklik örneklerin dışındadır; yalnızca maliyet tahmini için sınırlı uzatma yapılır. "}153-15-03 Antrasit profil kg değerleri yaklaşık; üretim veya stok emri değildir. Eloksal listesi otomatik kullanılmaz.</p>
          <p>27.12.2026 tarihli 4+12+4 / Antrasit örneği: cam ₺1.625,00/m², profil ₺366,74/kg (KDV hariç). Bugünkü alış fiyatını doğrulayın. Ondalık virgül veya nokta, binlik ayracı olmadan; motor, fitil, conta ve aksesuar toplamı tüm proje için.</p>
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
export function GioSafeCostCalculator({items,workshop,onUseMaterialCost}:Props){
  const options={kerfMm:workshop.sawKerfMm,trimTotalMm:workshop.profileTrimTotalMm??20,maxScrapLengthMm:workshop.maxScrapLengthMm};
  const plan=useMemo(()=>gioSafeConsumptionPlan(items,options)??gioSafeConsumptionPlan(items,{...options,allowShortHeightExtrapolation:true}),[items,options.kerfMm,options.trimTotalMm,options.maxScrapLengthMm]);
  if(!plan)return null;
  const key=JSON.stringify([items.map(i=>manualFacadeFingerprint(i)),options,plan.source]);
  return <CostFields key={key} plan={plan} onUseMaterialCost={onUseMaterialCost}/>;
}
