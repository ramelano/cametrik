import { useRef, useState } from "react";
import { Download, CheckSquare2 } from "lucide-react";
import { referenceCostAnalysis, referenceMaterialNetCost, generateReferenceReportPdf, type ReferencePlan, type ReferenceReportKind, type CostInput } from "../lib/reference-material-report";
import { PreparedPdfActions } from "./PreparedPdfActions";
import type { DocumentFirm } from "../lib/document-style";
import type { WorkshopSettings } from "../lib/workshop-settings";

const fmt=(n:number,d=2)=>n.toLocaleString("tr-TR",{minimumFractionDigits:d,maximumFractionDigits:d});
const labels = {material:"Malzeme listesi",purchase:"Alüminyum alım planı",optimization:"Kesim optimizasyonu",cost:"İç maliyet analizi"};
const fields = [["glass","Cam / m²"],["aluminum","Alüminyum / kg"],["accessories","Aksesuar + motor toplamı"],["labor","İşçilik + yol toplamı"],["other","Diğer gider toplamı"]] as const;
export function ReferenceMaterialPanel({plan,firm,code,workshop,netSales,suggestedGlass,suggestedAluminum,onUseMaterialCost}:{plan:ReferencePlan;firm:DocumentFirm;code:string;workshop:WorkshopSettings;netSales:number;suggestedGlass?:number;suggestedAluminum?:number;onUseMaterialCost?:(total:number)=>void}){
  const [excluded,setExcluded]=useState<string[]>([]),[glass,setGlass]=useState(true),[accessories,setAccessories]=useState(true);
  const [inputs,setInputs]=useState<Record<(typeof fields)[number][0],string>>({glass:"",aluminum:"",accessories:"",labor:"",other:""});
  const [busy,setBusy]=useState(false),[status,setStatus]=useState("");
  const [prepared,setPrepared]=useState<{kind:ReferenceReportKind;key:string;file:File}|null>(null);const contextRef=useRef("");
  const codes=plan.profiles.map(p=>p.code).filter(code=>!excluded.includes(code));
  const settings={trim:workshop.profileTrimTotalMm??20,kerf:workshop.sawKerfMm,threshold:workshop.maxScrapLengthMm};
  const input:CostInput|undefined=fields.every(([k])=>inputs[k].trim()!==""&&Number.isFinite(Number(inputs[k]))&&Number(inputs[k])>=0)?{...Object.fromEntries(fields.map(([k])=>[k,Number(inputs[k])])) as Pick<CostInput,"glass"|"aluminum"|"accessories"|"labor"|"other">,netSales,vatRate:workshop.vatRate,vatGlass:workshop.vatOnGlass,vatAluminum:workshop.vatOnAluminum,vatAccessories:workshop.vatOnAccessory}:undefined;
  const cost=input?referenceCostAnalysis(plan,input):null;
  const materialKeys=["glass","aluminum","accessories"] as const;
  const materialCost=materialKeys.every(k=>inputs[k].trim()!==""&&Number.isFinite(Number(inputs[k]))&&Number(inputs[k])>=0)
    ? referenceMaterialNetCost(plan,{glass:Number(inputs.glass),aluminum:Number(inputs.aluminum),accessories:Number(inputs.accessories)}) : null;
  const key=JSON.stringify([plan,firm,code,settings,codes,glass,accessories,input]);contextRef.current=key;
  const ready=prepared?.key===key?prepared:null;
  const prepare=async(kind:ReferenceReportKind)=>{if(busy)return;setBusy(true);setStatus("");try{const file=await generateReferenceReportPdf(plan,kind,{codes,glass,accessories},firm,code,settings,input);if(contextRef.current!==key){setStatus("Seçenekler değişti; PDF’yi yeniden hazırlayın.");return;}setPrepared({kind,key,file});setStatus("PDF hazır: "+labels[kind]);}catch(e){setStatus(e instanceof Error?e.message:"PDF hazırlanamadı.");}finally{setBusy(false);}};

  return <section className="ml-measure-review space-y-3" aria-label="Referanslı malzeme ve kesim planı">
    <h3 className="text-sm font-bold">Referanslı malzeme &amp; kesim planı</h3>
    <p className="text-xs">Sadece birebir seçilmiş belge örnekleri. Üretim veya alım emri değildir; profil kg tahmini, uç açıları ve gerçek stok kontrol edilmelidir.</p>
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-sm">
      <div><small>Cam · {plan.glassQty} adet</small><p><b>{fmt(plan.glassM2)} m²</b></p></div>
      <div><small>Kullanılan profil</small><p><b>{fmt(plan.netKg)} kg</b> · {fmt(plan.usedMm,0)} mm</p></div>
      <div><small>Tam stok · {plan.bars} boy</small><p><b>{fmt(plan.purchaseKg)} kg</b></p></div>
      <div><small>Fire (hurda)</small><p><b>{fmt(plan.wasteKg)} kg</b> · {fmt(plan.wasteMm,0)} mm</p></div>
      <div><small>Tekrar kullanılabilir artan</small><p><b>{fmt(plan.reusableKg)} kg</b> · {fmt(plan.reusableMm,0)} mm</p></div>
    </div>
    <p className="text-xs">Testere {settings.kerf} mm · başlangıç+bitiş toplam {settings.trim} mm · fire sınırı {settings.threshold} mm. Artan parçalar yalnızca hesaplanır; gerçek stok havuzuna kayıt yapılmaz.</p>
    <details><summary className="min-h-[44px] cursor-pointer font-semibold">PDF malzemelerini seç · {codes.length}/{plan.profiles.length} profil</summary>
      <button type="button" className="cf-ghost min-h-[44px]" onClick={()=>{setExcluded([]);setGlass(true);setAccessories(true);}}><CheckSquare2 className="inline w-4 h-4 mr-1"/>Tümünü seç</button>
      <div className="grid gap-1"><label className="min-h-[44px] flex items-center gap-2"><input type="checkbox" checked={glass} onChange={e=>setGlass(e.target.checked)}/>Camlar</label><label className="min-h-[44px] flex items-center gap-2"><input type="checkbox" checked={accessories} onChange={e=>setAccessories(e.target.checked)}/>Aksesuar / fitil / conta</label>
      {plan.profiles.map(p=><label key={p.code} className="min-h-[44px] flex items-center gap-2"><input type="checkbox" checked={codes.includes(p.code)} onChange={e=>setExcluded(prev=>e.target.checked?prev.filter(c=>c!==p.code):[...prev,p.code])}/><span>{p.code} · {p.name}<small className="block">{p.stockMm} mm × {p.bars} boy · ≈ {fmt(p.purchaseKg)} kg</small></span></label>)}</div>
    </details>
    <div className="flex flex-wrap gap-2">{(["material","purchase","optimization"] as const).map(kind=><button type="button" key={kind} className="cf-ghost min-h-[44px]" disabled={busy||(!codes.length&&(kind!=="material"||!glass&&!accessories))} onClick={()=>void prepare(kind)}><Download className="inline w-4 h-4 mr-1"/>{labels[kind]} PDF hazırla</button>)}</div>
    <details><summary className="min-h-[44px] cursor-pointer font-semibold">İç maliyet analizi · isteğe bağlı</summary>
      <p className="text-xs">Tüm proje için gerçek KDV hariç alış fiyatlarını girin. Sıfır da açıkça girilmelidir. Motor/aksesuar eksikse maliyeti sıfır kabul etmeyin; bu hesap teklif fiyatını veya muhasebeyi değiştirmez.</p>
      <p className="text-xs">Kayıtlı tarife: cam {suggestedGlass==null?"eşleşme yok":"₺"+fmt(suggestedGlass)+"/m²"}, profil {suggestedAluminum==null?"—":"₺"+fmt(suggestedAluminum)+"/kg"}. Vergi dahil/hariç durumunu doğrulayarak aşağıya girin.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{fields.map(([key,label])=><label key={key} className="text-xs">{label} (₺, KDV hariç)<input className="block w-full min-h-[44px] rounded-lg border border-slate-600 bg-slate-950 text-white px-2" type="number" min="0" step="0.01" inputMode="decimal" value={inputs[key]} onChange={e=>setInputs(prev=>({...prev,[key]:e.target.value}))}/></label>)}</div>
      {onUseMaterialCost&&<div className="rounded-xl border border-slate-500/40 p-3 space-y-2 text-sm" aria-label="Net malzeme maliyetini teklife aktar">
        <p className="font-semibold">Belgeye dayalı net malzeme tahmini{materialCost?": ₺"+fmt(materialCost.total):""}</p>
        <p className="text-xs">Cam, kullanılan profil, hesaplanan hurda ve aksesuar toplamı. KDV, işçilik, yol, diğer giderler ve kullanılabilir kalan stok dahil değildir. Profil kg tahminidir; girilen tarifeleri doğrulayın.</p>
        <button type="button" className="cf-ghost min-h-[44px]" disabled={busy||!materialCost} onClick={()=>{if(materialCost){onUseMaterialCost(materialCost.total);setStatus("Net malzeme tahmini teklife aktarıldı; işçilik/yol ayrıca hesaplanır.");}}}>Malzeme maliyetine aktar</button>
        {!materialCost&&<p className="text-xs">Aktarmak için KDV hariç cam, alüminyum ve aksesuar değerlerini ayrı ayrı girin (sıfır dahil).</p>}
      </div>}
      {cost&&<div className="space-y-1 mt-3 text-sm" aria-label="Maliyet analizi sonucu"><p>Toplam tüketim maliyeti (KDV hariç): <b>₺{fmt(cost.cost)}</b></p><p>Malzeme KDV: ₺{fmt(cost.materialVat)} · toplam: ₺{fmt(cost.costWithMaterialVat)}</p><p>Tam stok alımı nakit ihtiyacı: ₺{fmt(cost.procurementCash)}</p><p>Net satış: ₺{fmt(netSales)} · tahmini kâr: <b>₺{fmt(cost.profit)}</b></p><p>Kâr oranı: {cost.markup===null?"—":fmt(cost.markup)+"%"} · kâr marjı: {cost.margin===null?"—":fmt(cost.margin)+"%"}</p><p className="text-xs">Tam stok satın alımı tüketim maliyetine eklenmez; malzeme KDV'si atölye ayarlarına göre ayrıca gösterilir.</p></div>}
      <button type="button" className="cf-ghost min-h-[44px]" disabled={busy||!cost} onClick={()=>void prepare("cost")}><Download className="inline w-4 h-4 mr-1"/>İç maliyet analizi PDF hazırla</button>
    </details>
    {ready&&<section className="rounded-xl border border-slate-500/40 p-3" aria-label="Hazır referans PDF"><p className="font-bold text-xs mb-2">{labels[ready.kind]} PDF hazır{ready.kind==="cost"?" · İç kullanım; müşteriye göndermeyin":""}</p><PreparedPdfActions key={ready.kind+ready.file.name} file={ready.file} internalOnly={ready.kind==="cost"} disabled={busy}/></section>}
    {status&&<p role="status" className="text-sm">{status}</p>}
  </section>;
}
