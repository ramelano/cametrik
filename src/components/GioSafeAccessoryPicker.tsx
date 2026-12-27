import { useState } from "react";
import { parseExplicitNetRate } from "../lib/giosafe-consumption-cost";

export type GioSafeAccessoryOption = {
  id: string;
  label: string;
  unit: string | null;
  netPrice: number | null;
};

/** Only explicit catalog units permit quantities. Do not infer package, length,
 * or bill-of-material quantities from an item's code or description. */
export function accessoryQuantityKind(unit: string | null): "integer" | "decimal" | null {
  const normalized = String(unit ?? "").trim().toLocaleLowerCase("tr-TR");
  if (["adet", "takım", "set", "çift"].includes(normalized)) return "integer";
  if (["m", "mt", "metre", "kg", "m²", "m2"].includes(normalized)) return "decimal";
  return null;
}

export type GioSafeAccessoryLine = GioSafeAccessoryOption & { quantity: string };

function validOption(option: GioSafeAccessoryOption) {
  return accessoryQuantityKind(option.unit) !== null && option.netPrice !== null &&
    Number.isFinite(option.netPrice) && option.netPrice >= 0;
}

export function accessorySelectionTotal(lines: readonly GioSafeAccessoryLine[]): number | null {
  if (!lines.length) return null;
  let cents = 0;
  for (const line of lines) {
    const quantity = parseExplicitNetRate(line.quantity);
    if (!validOption(line) || quantity === null || quantity <= 0 ||
      (accessoryQuantityKind(line.unit) === "integer" && !Number.isSafeInteger(quantity))) return null;
    const lineCents = Math.round(quantity * line.netPrice! * 100);
    if (!Number.isSafeInteger(lineCents) || !Number.isSafeInteger(cents + lineCents)) return null;
    cents += lineCents;
  }
  return cents / 100;
}

const money = (value: number) => value.toLocaleString("tr-TR", {minimumFractionDigits:2,maximumFractionDigits:2});

export function GioSafeAccessoryPicker({options,onUseTotal}:{
  options: readonly GioSafeAccessoryOption[];
  onUseTotal:(total:number)=>void;
}) {
  const eligible = options.filter(validOption);
  const excluded = options.length - eligible.length;
  const [selected,setSelected] = useState("");
  const [lines,setLines] = useState<GioSafeAccessoryLine[]>([]);
  const total = accessorySelectionTotal(lines);
  const pick = eligible.find(option=>option.id===selected && !lines.some(line=>line.id===option.id));
  return <details className="rounded-xl border border-slate-600 px-3 py-2">
    <summary className="min-h-[44px] cursor-pointer content-center font-semibold text-sm">Katalogdan motor ve aksesuar seç</summary>
    <div className="space-y-3">
      <p className="text-xs">Adet veya miktarı tüm proje için siz belirleyin. Otomatik malzeme listesi değildir.</p>
      <label className="block text-xs">Motor / aksesuar
        <select aria-label="Motor / aksesuar" className="mt-1 block w-full min-h-[44px] rounded-lg border border-slate-600 bg-slate-950 text-white px-2" value={selected} onChange={e=>setSelected(e.target.value)}>
          <option value="">Ürün seçin</option>
          {eligible.filter(option=>!lines.some(line=>line.id===option.id)).map(option=><option key={option.id} value={option.id}>{option.label} · ₺{money(option.netPrice!)} / {option.unit}</option>)}
        </select>
      </label>
      <button type="button" className="cf-ghost min-h-[44px]" disabled={!pick} onClick={()=>{if(pick){setLines(prev=>[...prev,{...pick,quantity:""}]);setSelected("");}}}>Ürünü ekle</button>
      {excluded>0&&<p className="text-xs" role="status">{excluded} ürünün fiyatı veya birimi belirsiz; bu ürünleri otomatik hesaplamaya eklemeyin. Gerekirse toplam motor/aksesuar tutarını elle girin.</p>}
      {lines.length>0&&<ul className="space-y-2">
        {lines.map(line=><li key={line.id} className="rounded-lg border border-slate-600 p-2 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap"><strong className="text-xs">{line.label}</strong><span className="text-xs">₺{money(line.netPrice!)} / {line.unit}</span></div>
          <div className="flex items-end gap-2">
            <label className="text-xs flex-1 min-w-0">{line.label} miktar ({line.unit})
              <input type="text" inputMode={accessoryQuantityKind(line.unit)==="integer"?"numeric":"decimal"} className="mt-1 block w-full min-h-[44px] rounded-lg border border-slate-600 bg-slate-950 text-white px-2" value={line.quantity} aria-invalid={line.quantity.trim()!==""&&accessorySelectionTotal([line])===null||undefined} onChange={e=>setLines(prev=>prev.map(row=>row.id===line.id?{...row,quantity:e.target.value}:row))}/>
            </label>
            <button type="button" className="cf-ghost min-h-[44px]" aria-label={line.label+" kaldır"} onClick={()=>setLines(prev=>prev.filter(row=>row.id!==line.id))}>Kaldır</button>
          </div>
        </li>)}
      </ul>}
      {total!==null&&<p role="status" className="text-sm font-bold">Proje aksesuar toplamı: ₺{money(total)}</p>}
      <button type="button" className="cf-ghost min-h-[44px]" disabled={total===null} onClick={()=>{if(total!==null)onUseTotal(total);}}>Aksesuar toplamını kullan</button>
    </div>
  </details>;
}
