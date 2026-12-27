import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { X, Plus, Trash2 } from "lucide-react";
import { blankManualCutRow, manualCutListStatus, manualFacadeFingerprint, normalizeManualCutList, saveManualCutDraft, seedManualCutDraft, verifyManualCutList, MAX_MANUAL_CUT_ROWS, type ManualCutList, type ManualCutRow } from "../lib/manual-cut-list";
import { quoteGlassEstimates } from "../lib/glass-order";
import { profileCutPlans } from "../lib/system-opening";
import { documentStockMm, type ReferenceItem } from "../lib/document-reference";
import { PreparedPdfActions } from "./PreparedPdfActions";
import { optimizeProfileCuts } from "../lib/cutting";
import type { WorkshopSettings } from "../lib/workshop-settings";

type Item = ReferenceItem & Record<string,any> & {id:string};
type ManualQuote = {id:string;orderCode?:string;items?:Item[]};
type Draft = {list:ManualCutList;geometry:string;stored:string};
type Props = {
  quote:ManualQuote;
  workshop:WorkshopSettings;
  busy:boolean;
  readOnly:boolean;
  onClose:()=>void;
  onSave:(itemId:string,list:ManualCutList,expectedGeometry:string,expectedStored:string)=>boolean;
  onExport:(mode:"prepare"|"pdf"|"print")=>void;
  preparedFile:File|null;
};
const empty = ():ManualCutList => ({rows:[],source:"",verifiedBy:"",verification:null});
const storedSignature = (item:Item) => JSON.stringify(normalizeManualCutList(item.manualCutList)??null);
const fmt = (n: number) => n.toLocaleString("tr-TR",{maximumFractionDigits:3});
const inputClass="w-full min-h-[44px] rounded-lg border border-slate-600 bg-slate-950 px-2 py-2 text-sm text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-60";
const secondary="min-h-[44px] px-3 py-2 rounded-lg border border-slate-600 text-sm font-semibold text-slate-100 disabled:opacity-50 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300";
const primary="min-h-[44px] px-3 py-2 rounded-lg bg-sky-500 text-slate-950 text-sm font-bold hover:bg-sky-400 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300";
const labelClass="grid gap-1 text-xs font-semibold text-slate-200";
const numberInput = (value:string) => value==="" ? null : Number.isFinite(Number(value)) ? Number(value) : null;
const statusLabel={missing:"Profil listesi yok",draft:"Taslak · doğrulanmadı",stale:"Yapılandırma değişti · yeniden doğrula",verified:"Profil listesi doğrulandı"} as const;

export function ManualManufacturingPanel({quote,workshop,busy,readOnly,onSave,onClose,onExport,preparedFile}:Props) {
  const items=Array.isArray(quote.items)?quote.items:[];
  const [selected,setSelected]=useState(items[0]?.id||"");
  const [drafts,setDrafts]=useState<Record<string,Draft>>({});
  const [acknowledged,setAcknowledged]=useState(false);
  const [errors,setErrors]=useState<string[]>([]);
  const [message,setMessage]=useState("");
  const dialog=useRef<HTMLDivElement>(null), closeBtn=useRef<HTMLButtonElement>(null);
  const item=items.find(it=>it.id===selected)||items[0];
  const saved=item?manualCutListStatus(item):null;
  const active=item?drafts[item.id]:undefined;
  const list=active?.list||saved?.list||empty();
  const displayStatus=item?manualCutListStatus(active?{...item,manualCutList:list}:item):null;
  const changed=Boolean(item && active && (active.geometry!==manualFacadeFingerprint(item) || active.stored!==storedSignature(item)));
  const dirty=Object.keys(drafts).length>0;
  const seed=item&&!list.rows.length?seedManualCutDraft(item):undefined;
  const estimate=item?quoteGlassEstimates([item],workshop.cutAllowanceMm)[0]:undefined;
  const total=list.rows.reduce((sum,row)=>sum+(Number.isSafeInteger(row.quantity)&&Number(row.quantity)>0?Number(row.quantity):0),0);
  const verifiedCount=items.filter(it=>manualCutListStatus(it).state==="verified").length;
  const close = () => { if(!dirty || window.confirm("Kaydedilmemiş profil düzenlemeleri var. Taslak kaydedilmeden kapatılsın mı?"))onClose(); };
  useEffect(()=>{
    const previous=document.activeElement;
    closeBtn.current?.focus();
    return ()=>{ if(previous instanceof HTMLElement && previous.isConnected)previous.focus(); };
  },[]);
  const handleKeys=(event:KeyboardEvent)=>{
    if(event.key==="Escape"){event.preventDefault();event.stopPropagation();close();return;}
    if(event.key!=="Tab"||!dialog.current)return;
    const controls=[...dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex="0"]')].filter(el=>el.getClientRects().length>0);
    if(!controls.length)return;
    if(event.shiftKey&&document.activeElement===controls[0]){event.preventDefault();controls.at(-1)?.focus();}
    else if(!event.shiftKey&&document.activeElement===controls.at(-1)){event.preventDefault();controls[0].focus();}
  };
  const edit=(next:ManualCutList)=>{
    if(!item||readOnly||changed)return;
    setDrafts(prev=>({...prev,[item.id]:{list:{...next,verification:null,invalidated:false},geometry:prev[item.id]?.geometry??manualFacadeFingerprint(item),stored:prev[item.id]?.stored??storedSignature(item)}}));
    setAcknowledged(false);setErrors([]);setMessage("");
  };
  const editRow=(id:string,patch:Partial<ManualCutRow>)=>edit({...list,rows:list.rows.map(r=>r.id===id?{...r,...patch}:r)});
  const discard=()=>{
    if(!item)return;
    setDrafts(prev=>{const copy={...prev};delete copy[item.id];return copy;});
    setAcknowledged(false);setErrors([]);setMessage("Kaydedilmiş listeye dönüldü.");
  };
  const save=(verify:boolean)=>{
    if(!item||readOnly||changed)return;
    if(verify&&!acknowledged){setErrors(["Her satırı doğru üretici belgesi, uç açısı ve gerçek ölçüye göre teyit ettiğinizi işaretleyin."]);return;}
    const result=verify?verifyManualCutList(item,list):{ok:true,list:saveManualCutDraft(list),errors:[]};
    if(!result.ok){setErrors(result.errors);return;}
    if(!onSave(item.id,result.list,active?.geometry??manualFacadeFingerprint(item),active?.stored??storedSignature(item))){setErrors(["Cephe veya kayıt değişti; listeyi yeniden açıp kontrol edin."]);return;}
    setDrafts(prev=>{const copy={...prev};delete copy[item.id];return copy;});
    setAcknowledged(false);setErrors([]);setMessage(verify?"Profil listesi doğrulandı; bu cephe için kayıtlı kesin satırlar kullanılacak.":"Profil taslağı kaydedildi. Henüz kesim için doğrulanmadı.");
  };
  const blocked=readOnly||changed;
  const newRow=()=>edit({...list,rows:[...list.rows,blankManualCutRow(crypto.randomUUID?.()||"p-"+Date.now()+"-"+list.rows.length)]});
  return <div className="no-print fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
    <div ref={dialog} onKeyDown={handleKeys} role="dialog" aria-modal="true" aria-labelledby="manual-cut-title" className="bg-slate-900 border border-slate-700 rounded-2xl max-w-5xl w-full max-h-[94dvh] overflow-y-auto p-3 sm:p-5 space-y-4">
      <header className="flex justify-between gap-2 items-start">
        <div><h3 id="manual-cut-title" className="font-bold text-white text-lg">İmalat Formu &amp; Kesim Listesi</h3><p className="text-sm text-slate-300">{quote.orderCode||"Proje"} · {verifiedCount}/{items.length} cephe profil listesi doğrulandı</p></div>
        <button ref={closeBtn} type="button" onClick={close} aria-label="İmalat formunu kapat" className={secondary}><X className="w-5 h-5"/></button>
      </header>
      <p className="rounded-xl p-3 border border-amber-500/40 bg-amber-950/50 text-amber-100 text-sm" role="status">Üreticiye ait genel formül doğrulanmadı. Yalnızca gerçek katalog / üretim belgesinden girilmiş ve usta tarafından doğrulanmış profil satırları kesin olarak işaretlenir. Cam ölçülerini ayrıca doğrulayın; tahmin veya örnekle kesim yapmayın.</p>
      {readOnly&&<p className="text-sm text-amber-100">Salt okunur destek oturumu; imalat doğrulaması kaydedilemez.</p>}
      {item&&<>
        <label className={labelClass}>Cephe seçin
          <select className={inputClass} value={item.id} onChange={e=>{setSelected(e.target.value);setAcknowledged(false);setErrors([]);setMessage("");}}>
            {items.map(it=><option key={it.id} value={it.id}>{it.facadeName||"Cephe"} · {Number(it.widthCm)*10} × {Number(it.heightCm)*10} mm · {statusLabel[manualCutListStatus(it).state]}{drafts[it.id]?" (değişiklik var)":""}</option>)}
          </select>
        </label>
        <section className="rounded-xl border border-slate-700 p-3 space-y-2" aria-label="Cephe ve cam ölçüleri">
          <h4 className="text-sm font-bold text-white">{item.facadeName||"Cephe"} · {item.seriesName||item.seriesId}</h4>
          <p className="text-sm text-slate-200">{Number(item.widthCm)*10} × {Number(item.heightCm)*10} mm · {String(item.panels??"—")} kanat / sistem · {String(item.quantity??1)} sistem · {String(item.openingDirection||"Hareket belirtilmedi")}</p>
          <p className="text-xs font-bold text-amber-200">Cam kesimi · örnek / tahmin (henüz imalat doğrulaması değildir)</p>
          {estimate?.valid?estimate.rows.map((row,i)=><p key={i} className="text-sm text-slate-200">{row.position||"Genel eşit bölme"}: {row.widthMm} × {row.heightMm} mm × {row.quantity} adet</p>):<p className="text-sm text-amber-100">Cam ölçüsü kontrolü gerekli.</p>}
        </section>
        <section className="space-y-3" aria-label="Elle doğrulanan profil kesim listesi">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><h4 className="font-bold text-white">Kesin profil listesi</h4><p className="text-xs text-slate-300">{list.rows.length} satır · {fmt(total)} toplam parça · adetler bu cephedeki tüm sistemler içindir.</p></div><span className={"text-xs font-bold rounded-lg px-2 py-2 "+(displayStatus?.state==="verified"?"bg-emerald-950 text-emerald-200":"bg-amber-950 text-amber-100")}>{statusLabel[displayStatus?.state||"missing"]}</span></div>
          {changed&&<p role="alert" className="text-sm text-rose-200">Kayıt başka yerde değişti. Önce kaydedilmiş listeye dönün, sonra güncel ölçüleri kontrol edin.</p>}
          {displayStatus?.state==="stale"&&<p role="alert" className="text-sm text-amber-200">Ölçüler veya yapılandırma değişti. Eski profil değerleri yalnızca kontrol için saklanır. Yeni kesim bilgilerini tekrar doğrulayın.</p>}
          <label className={labelClass}>Teknik kaynak / katalog, belge ve sayfa numarası
            <textarea className={inputClass} rows={2} maxLength={500} value={list.source} disabled={blocked} onChange={e=>edit({...list,source:e.target.value})} placeholder="Örn. üretici imalat formu / katalog revizyonu ve sayfa"/>
          </label>
          {seed&&<button className={secondary} type="button" disabled={blocked} onClick={()=>edit(seed)}>{seed.source?"Eşleşen belgeyi taslak aktar":"Winnice örneklerinden tahmini taslak aktar"} ({seed.rows.length} satır)</button>}
          <p className="text-xs text-slate-300">Uç açılarını üretici çizimindeki gösterime göre girin. Sol/sağ uç açılarını tahmin etmeyin; delik, freze, montaj ve işleme detaylarını nota ekleyin.</p>
          <div className="overflow-x-auto rounded-xl border border-slate-700" tabIndex={0} role="region" aria-label="Profil satırları, yatay kaydırılabilir">
            <table className="w-full min-w-[1060px] text-left text-xs text-slate-200">
              <thead className="bg-slate-950"><tr>{["Poz","Katalog kodu","Profil adı","Kesin boy (mm)","Toplam adet","Sol uç (°)","Sağ uç (°)","Delik / detay notu","İşlem"].map(h=><th key={h} scope="col" className="px-2 py-3">{h}</th>)}</tr></thead>
              <tbody>{list.rows.map((row,i)=><tr key={row.id+"-"+i} className="border-t border-slate-700">
                <th scope="row" className="px-2 py-2">P{String(i+1).padStart(2,"0")}</th>
                <td className="px-1 py-1"><input aria-label={"P"+(i+1)+" katalog kodu"} className={inputClass} value={row.code} maxLength={100} disabled={blocked} onChange={e=>editRow(row.id,{code:e.target.value})}/></td>
                <td className="px-1 py-1"><input aria-label={"P"+(i+1)+" profil adı"} className={inputClass} value={row.name} maxLength={180} disabled={blocked} onChange={e=>editRow(row.id,{name:e.target.value})}/></td>
                {(["lengthMm","quantity","leftAngleDeg","rightAngleDeg"] as const).map((key,index)=><td key={key} className="px-1 py-1"><input aria-label={"P"+(i+1)+" "+["kesin boy mm","toplam adet","sol uç derece","sağ uç derece"][index]} type="number" inputMode={key==="quantity"?"numeric":"decimal"} className={inputClass} value={row[key]??""} min={index>1?0:key==="quantity"?1:0.001} max={index>1?180:100000} step={key==="quantity"?1:"any"} disabled={blocked} onChange={e=>editRow(row.id,{[key]:numberInput(e.target.value)})}/></td>)}
                <td className="px-1 py-1"><textarea rows={1} aria-label={"P"+(i+1)+" işleme notu"} className={inputClass} value={row.note} maxLength={500} disabled={blocked} onChange={e=>editRow(row.id,{note:e.target.value})}/></td>
                <td className="px-1 py-1"><button type="button" aria-label={"P"+(i+1)+" satırını sil"} className={secondary} disabled={blocked} onClick={()=>edit({...list,rows:list.rows.filter(r=>r.id!==row.id)})}><Trash2 className="w-4 h-4"/></button></td>
              </tr>)}</tbody>
            </table>
          </div>
          <button type="button" disabled={blocked||list.rows.length>=MAX_MANUAL_CUT_ROWS} className={secondary} onClick={newRow}><Plus className="inline w-4 h-4 mr-1"/>Profil satırı ekle</button>
          <label className={labelClass}>Doğrulayan usta / kontrol eden
            <input className={inputClass} maxLength={120} value={list.verifiedBy} disabled={blocked} onChange={e=>edit({...list,verifiedBy:e.target.value})}/>
          </label>
          {displayStatus?.state==="verified"&&<p className="text-xs text-emerald-200">Kaydedilmiş kullanıcı doğrulaması: {list.verification?.verifiedAt?new Date(list.verification.verifiedAt).toLocaleString("tr-TR"):"—"}. Üretici garantisi değil; kesim öncesi fiziksel kontrol gereklidir.</p>}
          <label className="flex items-start gap-3 min-h-[44px] text-sm text-slate-200"><input className="mt-1 w-5 h-5 shrink-0" type="checkbox" checked={acknowledged} disabled={blocked} onChange={e=>setAcknowledged(e.target.checked)}/>Bu cepheye ait kaynakla her katalog kodunu, kesin boyu, toplam adedi, iki uç açısını ve gerekli işleme detaylarını kontrol ettim.</label>
          {errors.length>0&&<div role="alert" className="rounded-xl border border-rose-500/60 bg-rose-950/50 p-3 text-sm text-rose-100"><strong>Doğrulama tamamlanmadı</strong><ul className="list-disc pl-5">{errors.map((e,i)=><li key={i}>{e}</li>)}</ul></div>}
          {message&&<p role="status" className="text-sm text-emerald-200">{message}</p>}
          <div className="flex flex-wrap gap-2">
            <button className={secondary} type="button" disabled={blocked||!active} onClick={()=>save(false)}>Taslağı kaydet</button>
            <button className={primary} type="button" disabled={blocked||!list.rows.length} onClick={()=>save(true)}>Profil listesini doğrula ve kaydet</button>
            {active&&<button className={secondary} type="button" onClick={discard}>Değişiklikleri bırak</button>}
          </div>
        </section>
        <details className="rounded-xl border border-slate-700 p-3 text-slate-200">
          <summary className="text-sm font-semibold min-h-[44px] cursor-pointer">Genel tahmini stok yerleşimi (kesim emri değil)</summary>
          {profileCutPlans(item).map(plan=>{
            const stockLength=documentStockMm(plan.name.split(" · ")[0])||6000;
            const result=optimizeProfileCuts(plan.lengths,{stockLength,kerfMm:workshop.sawKerfMm,trimTotalMm:workshop.profileTrimTotalMm??20,maxScrapLengthMm:workshop.maxScrapLengthMm});
            const counts=new Map<number,number>();plan.lengths.forEach(n=>counts.set(n,(counts.get(n)||0)+1));
            return <p key={plan.name} className="text-sm border-t border-slate-700 py-2"><strong>{plan.name}</strong> · {Array.from(counts,([mm,n])=>fmt(mm)+" mm × "+n).join(", ")} · {result.unplaced.length?"Stok boyu kontrolü gerekli":stockLength+" mm × "+result.bars.length} · {result.unplaced.length?"":fmt(result.wastePct)+"% tahmini fire · "+fmt(result.reusable)+" mm tekrar kullanılabilir artan"}</p>;
          })}
          <p className="text-xs text-amber-200">Bu yerleşim genel/örnek değerlerden hesaplanır. Kesin profil listesi ve gerçek stok boyu yerine kullanmayın.</p>
        </details>
      </>}
      {dirty&&<p role="status" className="text-sm text-amber-200">PDF hazırlamadan önce değiştirilen tüm cephe taslaklarını kaydedin veya bırakın.</p>}
      <footer className="flex flex-wrap gap-2 border-t border-slate-700 pt-3">
        {preparedFile&&!dirty?<PreparedPdfActions file={preparedFile} disabled={busy||!items.length} primaryClass={primary} secondaryClass={secondary}/>:<><button className={primary} type="button" disabled={busy||dirty||!items.length} onClick={()=>onExport("prepare")}>{busy?"Hazırlanıyor…":"İmalat PDF hazırla"}</button><button className={secondary} type="button" disabled={busy||dirty||!items.length} onClick={()=>onExport("pdf")}>İmalat PDF indir</button></>}
        <button className={secondary} type="button" disabled={busy||dirty||!items.length} onClick={()=>onExport("print")}>İmalat Formu Yazdır</button>
      </footer>
    </div>
  </div>;
}
