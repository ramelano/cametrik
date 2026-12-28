import {DEFAULT_GIOSAFE_PROCUREMENT,GIOSAFE_12_MONTH_UPLIFT_PCT,GIOSAFE_EXCLUDED_MOTOR,gioSafeEquipmentChoices,type GioSafeProcurement} from "../lib/giosafe-procurement";
import type {GioSafePriceCatalog} from "../lib/giosafe-price-catalog";
import type {GioSafeReferenceItem} from "../lib/giosafe-reference";

type Props={items:readonly GioSafeReferenceItem[];catalog:GioSafePriceCatalog|null|undefined;value:GioSafeProcurement|undefined;onChange:(v:GioSafeProcurement)=>void};
export function GioSafeProcurementFields({items,catalog,value,onChange}:Props){
  const motors=gioSafeEquipmentChoices(items,catalog,"motor");
  const remotes=gioSafeEquipmentChoices(items,catalog,"remote");
  const systems=items.reduce((n,i)=>n+(i.motorized===true?Number(i.quantity)||0:0),0);
  const field="mt-1 block w-full min-h-[44px] rounded-lg border border-slate-600 bg-slate-950 text-white px-2";
  const unavailableMotor=value?.motorCode&&value.motorCode!==GIOSAFE_EXCLUDED_MOTOR&&!motors.some(r=>r.code===value.motorCode);
  const unavailableRemote=value?.remoteCode&&!remotes.some(r=>r.code===value.remoteCode);
  return <div className="rounded-xl border border-slate-700 p-3 text-xs space-y-2" aria-label="Gio-Safe alış seçenekleri">
    <strong>Motor, kumanda ve alış vadesi</strong>
    <div className="grid gap-2 sm:grid-cols-2">
      <label>Motor maliyeti ({systems} sistem)
        <select aria-label="Motor maliyeti" aria-invalid={!!catalog&&!!unavailableMotor||undefined} className={field} value={value?.motorCode??""} onChange={e=>onChange({...value||DEFAULT_GIOSAFE_PROCUREMENT,motorCode:e.target.value})}>
          {!value&&<option value="" disabled>Seçin · eski maliyet korunur</option>}
          <option value={GIOSAFE_EXCLUDED_MOTOR}>Motor hariç / ayrıca alınacak</option>
          {unavailableMotor&&<option value={value.motorCode}>{catalog?"Fiyatı bulunamadı":"Katalog bekleniyor"} · {value.motorCode}</option>}
          {motors.map(row=><option key={row.code} value={row.code}>{row.name}</option>)}
        </select>
      </label>
      <label>Kumanda modeli
        <select aria-label="Kumanda modeli" aria-invalid={!!catalog&&!!unavailableRemote||undefined} className={field} disabled={!value} value={value?.remoteCode??""} onChange={e=>{if(value)onChange({...value,remoteCode:e.target.value,remoteQuantity:e.target.value?Math.max(1,value.remoteQuantity):0})}}>
          <option value="">Kumanda hariç</option>
          {unavailableRemote&&<option value={value.remoteCode}>{catalog?"Fiyatı bulunamadı":"Katalog bekleniyor"} · {value.remoteCode}</option>}
          {remotes.map(row=><option key={row.code} value={row.code}>{row.name}</option>)}
        </select>
      </label>
      {value?.remoteCode&&<label>Kumanda toplam adedi (proje)
        <input type="number" min={1} max={500} step={1} inputMode="numeric" aria-label="Kumanda toplam adedi" aria-invalid={!Number.isSafeInteger(value.remoteQuantity)||value.remoteQuantity<1||value.remoteQuantity>500||undefined} className={field} value={value.remoteQuantity} onChange={e=>onChange({...value,remoteQuantity:Number(e.target.value)})}/>
      </label>}
      <label>Alış vadesi
        <select aria-label="Alış vadesi" className={field} disabled={!value} value={value?.termMonths??0} onChange={e=>{if(value)onChange({...value,termMonths:e.target.value==="12"?12:0})}}>
          <option value={0}>Peşin</option>
          <option value={12}>12 ay · +%{GIOSAFE_12_MONTH_UPLIFT_PCT}</option>
        </select>
      </label>
    </div>
    {value?.termMonths===12&&<p>Vade farkı alüminyum, fire ve aksesuara uygulanır. Cam, motor ve kumanda katalog fiyatı değişmez.</p>}
    {value&&<p>Motor ve kumanda hariç seçilirse bedelleri maliyete girmez. Uyumlu modelleri ve teklif şartlarıyla aynı kapsamı seçin.</p>}
  </div>;
}
