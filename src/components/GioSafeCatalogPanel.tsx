import { useEffect, useMemo, useState } from "react";
import {
  GIOSAFE_FINISHES,
  setGioSafeCatalogPrice,
  setGioSafeGlassRate,
  setGioSafeCalibratedProfileRate,
  setGioSafeAccessoryMotorAllowance,
  getGioSafeCalibratedProfileRate,
  getGioSafeCatalogRow,
  getGioSafeGlassRate,
  type GioSafePriceCatalog,
  type GioSafeCatalogRow,
  type GioSafeFinish,
} from "../lib/giosafe-price-catalog";
import "./giosafe-catalog-panel.css";

type Props = {
  catalog:GioSafePriceCatalog|null;
  defaults:GioSafePriceCatalog|null;
  loading:boolean;
  error:string;
  onSave:(catalog:GioSafePriceCatalog)=>Promise<boolean>;
  onReset:()=>Promise<boolean>;
  readOnly?:boolean;
};
type Rate = Pick<GioSafeCatalogRow,"netUnitPrice"|"vatRate"|"grossUnitPrice">;
type Rates = { net:string; vat:string; gross:string; last:"net"|"vat"|"gross" };
const EMPTY_RATES:Rates = {net:"",vat:"",gross:"",last:"net"};
type Edit = { kind:"material"; finish:GioSafeFinish; code:string; rates:Rates }
  | { kind:"glass"; glassType:string; glassColor:string; sourceDate?:string; rates:Rates }
  | { kind:"calibrated"; finish:GioSafeFinish; sourceDate?:string; rates:Rates };
type Drafts = Record<string,Edit>;
const categoryLabels:Record<GioSafeCatalogRow["kind"],string> = { profile:"Profil", accessory:"Aksesuar", motor:"Motor", remote:"Kumanda", other:"Diğer" };
const unitLabels:Record<GioSafeCatalogRow["unit"],string> = { kg:"kg", m:"metre", piece:"adet", unknown:"Birim doğrulanmadı" };
const PAGE_SIZE = 8;
const materialKey = (finish:GioSafeFinish, code:string) => JSON.stringify(["material",finish,code]);
const calibratedKey = (finish:GioSafeFinish) => JSON.stringify(["calibrated",finish]);
const glassKey = (glassType:string, glassColor:string) => JSON.stringify(["glass",glassType,glassColor]);
const textNumber = (value:number) => String(value).replace(".",",");
const numberLabel = (value:number) => value.toLocaleString("tr-TR",{maximumFractionDigits:4});
const cents = (value:number) => Math.round((value + Number.EPSILON)*100)/100;
const rateStrings = (value:Rate):Rates => ({net:textNumber(value.netUnitPrice),vat:textNumber(value.vatRate),gross:textNumber(value.grossUnitPrice),last:"net"});
/** No thousands separators or negative/implicit zero values. */
export function parseCatalogRate(value:string):number|null {
  const trimmed=value.trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(trimmed)) return null;
  const parsed=Number(trimmed.replace(",","."));
  return Number.isFinite(parsed) && parsed>=0 && parsed<=Number.MAX_SAFE_INTEGER/100 ? parsed : null;
}
export function changeCatalogRate(previous:Rates, field:"net"|"vat"|"gross", value:string):Rates {
  const next={...previous,[field]:value,last:field};
  const vat=parseCatalogRate(next.vat);
  if (field==="gross" || (field==="vat" && previous.last==="gross" && parseCatalogRate(next.net)===null)) {
    const gross=parseCatalogRate(next.gross);
    next.net=gross!==null&&vat!==null&&vat<=100 ? textNumber(cents(gross/(1+vat/100))) : "";
  } else {
    const net=parseCatalogRate(next.net);
    next.gross=net!==null&&vat!==null&&vat<=100 ? textNumber(cents(net*(1+vat/100))) : "";
  }
  return next;
}

function RateInputs({id, rates, disabled, onChange, optional=false}: {id:string;rates:Rates;disabled:boolean;optional?:boolean;onChange:(field:"net"|"vat"|"gross",value:string)=>void}) {
  const labels=[["net","Net fiyat (₺)"],["vat","KDV (%)"],["gross","KDV dahil (₺)"]] as const;
  return <div className="gs-catalog-rates">
    {labels.map(([field,label])=>{
      const value=parseCatalogRate(rates[field]);
      const invalid=(!optional || rates[field]!=="") && (value===null || (field==="vat" && value>100));
      return <label key={field} className="gs-catalog-field" htmlFor={`${id}-${field}`}>
        <span>{label}</span>
        <input id={`${id}-${field}`} type="text" inputMode="decimal" autoComplete="off" value={rates[field]} disabled={disabled}
          aria-invalid={invalid||undefined} onChange={e=>onChange(field,e.target.value)} />
      </label>;
    })}
  </div>;
}

export function GioSafeCatalogPanel({ catalog, defaults, loading, error, onSave, onReset, readOnly=false }:Props) {
  const [mode,setMode]=useState<"material"|"glass"|"calibrated">("material");
  const [finish,setFinish]=useState<GioSafeFinish>("Antrasit Gri");
  const [category,setCategory]=useState<"all"|GioSafeCatalogRow["kind"]>("all");
  const [search,setSearch]=useState("");
  const [page,setPage]=useState(0);
  const [edits,setEdits]=useState<Drafts>({});
  const [baseSignature,setBaseSignature]=useState("");
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState("");
  const [localError,setLocalError]=useState("");
  const [confirm,setConfirm]=useState<null|"reset"|"discard">(null);
  const [addOpen,setAddOpen]=useState(false);
  const [glassType,setGlassType]=useState("");
  const [glassColor,setGlassColor]=useState("");
  const [newSourceDate,setNewSourceDate]=useState(()=>new Date().toISOString().slice(0,10));
  const [newRates,setNewRates]=useState<Rates>({net:"",vat:"",gross:"",last:"net"});
  const [allowanceDraft,setAllowanceDraft]=useState<string|null>(null);
  const signature=useMemo(()=>catalog?JSON.stringify(catalog):"",[catalog]);
  const dirtyCount=Object.keys(edits).length+(allowanceDraft!==null?1:0);
  const dirty=dirtyCount>0;
  const stale=dirty && baseSignature!==signature;
  useEffect(()=>{if(!dirty)setBaseSignature(signature);},[dirty,signature]);
  const materialRows=catalog?.finishes[finish]||[];
  const glassRows=useMemo(()=>{
    const current=catalog?.glass||[];
    // Only explicitly entered glass types/colors can be added. Do not generate combinations.
    const added=Object.values(edits).filter((e):e is Extract<Edit,{kind:"glass"}>=>e.kind==="glass" && !current.some(row=>row.glassType===e.glassType&&row.glassColor===e.glassColor));
    return [...current,...added.map(e=>({
      glassType:e.glassType,glassColor:e.glassColor,unit:"m2" as const,sourceDate:e.sourceDate||"",
      netUnitPrice:parseCatalogRate(e.rates.net)||0,vatRate:parseCatalogRate(e.rates.vat)||0,grossUnitPrice:parseCatalogRate(e.rates.gross)||0,
    }))];
  },[catalog,edits]);
  const query=search.trim().toLocaleLowerCase("tr-TR");
  const filteredMaterial=materialRows.filter(row=>(category==="all"||row.kind===category)&&(!query||`${row.code} ${row.name}`.toLocaleLowerCase("tr-TR").includes(query)));
  const filteredGlass=glassRows.filter(row=>!query||`${row.glassType} ${row.glassColor}`.toLocaleLowerCase("tr-TR").includes(query));
  const count=mode==="material"?filteredMaterial.length:mode==="glass"?filteredGlass.length:GIOSAFE_FINISHES.length;
  const pageCount=Math.max(1,Math.ceil(count/PAGE_SIZE));
  const actualPage=Math.min(page,pageCount-1);
  const disabled=busy||loading||readOnly||stale;
  const changeFilter=(fn:()=>void)=>{fn();setPage(0);};
  const editRow=(key:string, entry:Edit, field:"net"|"vat"|"gross", value:string)=>{
    if(disabled)return;
    if(!dirty)setBaseSignature(signature);
    setEdits(old=>{
      const rates=changeCatalogRate(old[key]?.rates||entry.rates,field,value);
      const original=entry.kind==="material"?getGioSafeCatalogRow(catalog,entry.finish,entry.code)
        :entry.kind==="glass"?getGioSafeGlassRate(catalog,entry.glassType,entry.glassColor)
        :getGioSafeCalibratedProfileRate(catalog,entry.finish);
      const unchanged=original&&parseCatalogRate(rates.net)===original.netUnitPrice&&parseCatalogRate(rates.vat)===original.vatRate&&
        (field!=="gross"||parseCatalogRate(rates.gross)===original.grossUnitPrice);
      if(unchanged){const next={...old};delete next[key];return next;}
      return {...old,[key]:{...entry,rates}};
    });
    setStatus("");setLocalError("");
  };
  const clearDraft=()=>{
    setEdits({});setAllowanceDraft(null);setConfirm(null);setAddOpen(false);setGlassType("");setGlassColor("");
    setNewRates({net:"",vat:"",gross:"",last:"net"});setNewSourceDate(new Date().toISOString().slice(0,10));setLocalError("");setBaseSignature(signature);setStatus("Kaydedilmemiş değişiklikler kaldırıldı.");
  };
  const reset=async()=>{
    if(busy||loading||readOnly||!defaults)return;
    setBusy(true);setLocalError("");setStatus("");setConfirm(null);
    try{
      if(await onReset()){clearDraft();setStatus("Kaynak fiyat listesi geri yüklendi.");}
      else setLocalError("Varsayılan fiyat listesi geri yüklenemedi.");
    }catch{setLocalError("Varsayılan fiyat listesi geri yüklenemedi.");}
    finally{setBusy(false);}
  };
  const buildDraft=():{value:GioSafePriceCatalog|null;problem:string}=>{
    if(!catalog)return {value:null,problem:"Fiyat listesi hazır değil."};
    let value=catalog;
    for(const edit of Object.values(edits)){
      const {rates}=edit;
      const net=parseCatalogRate(rates.net),vat=parseCatalogRate(rates.vat),gross=parseCatalogRate(rates.gross);
      const label=edit.kind==="material"?`${edit.finish} · ${edit.code}`:edit.kind==="glass"?`${edit.glassType} · ${edit.glassColor}`:`03 profil kg · ${edit.finish}`;
      if(net===null||vat===null||vat>100||gross===null)return {value:null,problem:`${label}: fiyat ve KDV alanlarını kontrol edin.`};
      const next=edit.kind==="material"
        ? setGioSafeCatalogPrice(value,edit.finish,edit.code,net,vat)
        : edit.kind==="glass"?setGioSafeGlassRate(value,edit.glassType,edit.glassColor,net,vat,edit.sourceDate)
          : setGioSafeCalibratedProfileRate(value,edit.finish,net,vat,edit.sourceDate);
      if(!next)return {value:null,problem:`${label}: geçerli bir fiyat ve KDV oranı girin.`};
      const result=edit.kind==="material"?next.finishes[edit.finish].find(row=>row.code===edit.code):edit.kind==="glass"?next.glass.find(row=>row.glassType===edit.glassType&&row.glassColor===edit.glassColor):getGioSafeCalibratedProfileRate(next,edit.finish);
      if(!result||Math.abs(result.grossUnitPrice-gross)>0.005)return {value:null,problem:`${label}: KDV dahil fiyat net tutarla uyuşmuyor. Net fiyat veya KDV'yi düzeltin.`};
      value=next;
    }
    if(allowanceDraft!==null){
      const net=parseCatalogRate(allowanceDraft);
      const next=net===null?null:setGioSafeAccessoryMotorAllowance(value,net);
      if(!next)return {value:null,problem:"Motor ve aksesuar tahmini: pozitif net fiyat girin."};
      value=next;
    }
    return {value,problem:""};
  };
  const save=async()=>{
    if(disabled||!dirty)return;
    const draft=buildDraft();
    if(!draft.value){setLocalError(draft.problem);return;}
    setBusy(true);setLocalError("");setStatus("");
    try {
      if(await onSave(draft.value)){setEdits({});setAllowanceDraft(null);setStatus("Fiyat listesi kaydedildi.");}
      else setLocalError("Fiyat listesi kaydedilemedi; değişiklikleriniz korunuyor.");
    }catch{setLocalError("Fiyat listesi kaydedilemedi; değişiklikleriniz korunuyor.");}
    finally{setBusy(false);}
  };
  const addGlass=()=>{
    if(disabled||!catalog)return;
    const type=glassType.trim(),color=glassColor.trim();
    const key=glassKey(type,color);
    const net=parseCatalogRate(newRates.net),vat=parseCatalogRate(newRates.vat),gross=parseCatalogRate(newRates.gross);
    if(!type||!color||net===null||vat===null||vat>100||gross===null){setLocalError("Cam türü, rengi, net fiyat ve KDV oranı gerekli.");return;}
    if(glassRows.some(row=>row.glassType.toLocaleLowerCase("tr-TR")===type.toLocaleLowerCase("tr-TR")&&row.glassColor.toLocaleLowerCase("tr-TR")===color.toLocaleLowerCase("tr-TR"))){setLocalError("Bu cam türü ve rengi zaten listede. Mevcut satırı düzenleyin.");return;}
    if(!setGioSafeGlassRate(catalog,type,color,net,vat,newSourceDate)){setLocalError("Cam fiyatı veya türü geçersiz.");return;}
    if(!dirty)setBaseSignature(signature);
    setEdits(old=>({...old,[key]:{kind:"glass",glassType:type,glassColor:color,sourceDate:newSourceDate,rates:newRates}}));
    setAddOpen(false);setGlassType("");setGlassColor("");setNewRates({net:"",vat:"",gross:"",last:"net"});setNewSourceDate(new Date().toISOString().slice(0,10));setSearch("");setPage(Math.floor(glassRows.length/PAGE_SIZE));
    setLocalError("");setStatus("Cam satırı taslağa eklendi. Kalıcı olması için fiyat listesini kaydedin.");
  };
  return <section className="gs-catalog" aria-label="Gio-Safe fiyat listesi" aria-busy={loading||busy}>
    <header className="gs-catalog-heading">
      <div><h3>Gio-Safe fiyat listesi</h3><p>Winnice alış fiyatları · TRY (₺)</p>{catalog&&<small>Kaynak liste tarihi: {catalog.sourceDate}</small>}</div>
      {catalog&&<span className="gs-catalog-count">{Object.values(catalog.finishes).reduce((sum,rows)=>sum+rows.length,0)} malzeme satırı · {catalog.glass.length} cam fiyatı</span>}
    </header>
    <p className="gs-catalog-help">Net fiyat, KDV veya KDV dahil fiyatı düzenleyebilirsiniz. Değişiklikler yalnızca Kaydet ile uygulanır. Ondalık virgül veya nokta kullanın; binlik ayracı girmeyin. Birimi doğrulanmamış malzemeler için tahminde bulunulmaz.</p>
    {readOnly&&<p role="status" className="gs-catalog-help">Salt okunur fiyat listesi.</p>}
    {loading&&<p role="status">Fiyat listesi yükleniyor…</p>}
    {error&&<p role="alert" className="gs-catalog-alert">{error}</p>}
    {localError&&<p role="alert" className="gs-catalog-alert">{localError}</p>}
    {status&&<p role="status" className="gs-catalog-status">{status}</p>}
    {stale&&<p role="alert" className="gs-catalog-alert">Kayıtlı fiyat listesi değişti. Yeni listeyi görmek için taslağı kaldırın; eski taslak kaydedilemez.</p>}
    {!catalog&&!loading&&<p>Fiyat listesi bulunamadı. Eksik fiyatlar otomatik olarak sıfır kabul edilmez.</p>}
    {catalog&&<>
      <div className="gs-catalog-mode" role="group" aria-label="Fiyat listesi türü">
        <button type="button" aria-pressed={mode==="material"} onClick={()=>changeFilter(()=>{setMode("material");setSearch("");})}>Malzemeler</button>
        <button type="button" aria-pressed={mode==="glass"} onClick={()=>changeFilter(()=>{setMode("glass");setSearch("");})}>Cam fiyatları</button>
        <button type="button" aria-pressed={mode==="calibrated"} onClick={()=>changeFilter(()=>{setMode("calibrated");setSearch("");})}>03 profil kg tarifesi</button>
      </div>
      {mode==="material"&&<div className="gs-catalog-finishes" role="group" aria-label="Alüminyum renk listeleri">
        {GIOSAFE_FINISHES.map(item=><button key={item} type="button" aria-pressed={finish===item} onClick={()=>changeFilter(()=>setFinish(item))}>{item}<small>{catalog.finishes[item]?.length||0}</small></button>)}
      </div>}
      {mode!=="calibrated"&&<div className="gs-catalog-filters">
        <label className="gs-catalog-field"><span>{mode==="material"?"Kod veya ürün adı ara":"Cam türü veya rengi ara"}</span><input type="search" value={search} onChange={e=>changeFilter(()=>setSearch(e.target.value))} placeholder={mode==="material"?"Kod / malzeme":"Tür / renk"} /></label>
        {mode==="material"?<label className="gs-catalog-field"><span>Kategori</span><select value={category} onChange={e=>changeFilter(()=>setCategory(e.target.value as typeof category))}><option value="all">Tümü</option>{Object.entries(categoryLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
          : !readOnly&&<button type="button" className="gs-catalog-button" disabled={disabled} aria-expanded={addOpen} onClick={()=>setAddOpen(v=>!v)}>+ Cam fiyatı ekle</button>}
      </div>}
      {mode==="calibrated"&&<p className="gs-catalog-help">Gio-Safe 03 profil kg tarifesi · yalnızca maliyet tahmini için. 01 serisi yazılı fiyatları bu tarifeye otomatik taşınmaz. Eksik tarifelere açıkça doğrulanmış net fiyat ve KDV girin.</p>}
      {mode==="glass"&&addOpen&&<div className="gs-catalog-row gs-catalog-new" aria-label="Yeni cam fiyatı">
        <div className="gs-catalog-glass-new">
          <label className="gs-catalog-field"><span>Cam türü</span><input value={glassType} onChange={e=>setGlassType(e.target.value)} disabled={disabled} maxLength={80} placeholder="Örn. 4+12+4"/></label>
          <label className="gs-catalog-field"><span>Cam rengi</span><input value={glassColor} onChange={e=>setGlassColor(e.target.value)} disabled={disabled} maxLength={80} placeholder="Örn. Şeffaf"/></label>
        </div>
        <label className="gs-catalog-field"><span>Fiyat tarihi</span><input type="date" value={newSourceDate} onChange={e=>setNewSourceDate(e.target.value)} disabled={disabled} /></label>
        <p className="gs-catalog-help">Cam türü ve rengi teklifteki seçimle birebir aynı olmalıdır; iki camlı ürünlerde renk sırası önemlidir.</p>
        <RateInputs id="gs-new-glass" rates={newRates} disabled={disabled} onChange={(field,value)=>setNewRates(old=>changeCatalogRate(old,field,value))}/>
        <button type="button" className="gs-catalog-button" disabled={disabled} onClick={addGlass}>Taslağa ekle</button>
      </div>}
      {mode!=="calibrated"&&<p className="gs-catalog-help" role="status">{count} satır · Sayfa {actualPage+1}/{pageCount}</p>}
      <div className="gs-catalog-rows">
        {mode==="material"?filteredMaterial.slice(actualPage*PAGE_SIZE,(actualPage+1)*PAGE_SIZE).map((row,index)=>{
          const key=materialKey(finish,row.code),rates=edits[key]?.rates||rateStrings(row);
          return <article key={key} className="gs-catalog-row" aria-label={`${row.name} · ${row.code}`}>
            <div className="gs-catalog-row-name"><strong>{row.name}</strong><small>{row.code} · {categoryLabels[row.kind]}</small><small>{unitLabels[row.unit]}{row.kgPerM>0?` · ${numberLabel(row.kgPerM)} kg/m`:""}{row.stockMm>0?` · Profil boyu: ${numberLabel(row.stockMm)} mm`:""}</small>{edits[key]&&<span className="gs-catalog-edited">Taslak</span>}</div>
            <RateInputs id={`gs-material-${actualPage*PAGE_SIZE+index}`} rates={rates} disabled={disabled} onChange={(field,value)=>editRow(key,{kind:"material",finish,code:row.code,rates},field,value)}/>
          </article>;
        }):mode==="glass"?filteredGlass.slice(actualPage*PAGE_SIZE,(actualPage+1)*PAGE_SIZE).map((row,index)=>{
          const key=glassKey(row.glassType,row.glassColor),rates=edits[key]?.rates||rateStrings(row);
          return <article key={key} className="gs-catalog-row" aria-label={`${row.glassType} · ${row.glassColor}`}>
            <div className="gs-catalog-row-name"><strong>{row.glassType} · {row.glassColor}</strong><small>m² · {row.sourceDate||"Yeni taslak"}</small>{edits[key]&&<span className="gs-catalog-edited">Taslak</span>}</div>
            <RateInputs id={`gs-glass-${actualPage*PAGE_SIZE+index}`} rates={rates} disabled={disabled} onChange={(field,value)=>editRow(key,{kind:"glass",glassType:row.glassType,glassColor:row.glassColor,sourceDate:row.sourceDate,rates},field,value)}/>
          </article>;
        }):GIOSAFE_FINISHES.map((item,index)=>{
          const key=calibratedKey(item),row=getGioSafeCalibratedProfileRate(catalog,item);
          const rates=edits[key]?.rates||(row?rateStrings(row):EMPTY_RATES);
          return <article key={key} className="gs-catalog-row" aria-label={`03 profil kg · ${item}`}>
            <div className="gs-catalog-row-name"><strong>{item}</strong><small>153-15-03 · ₺/kg</small><small>{row?`Fiyat tarihi: ${row.sourceDate}`:"Tarife girilmedi"}</small>{edits[key]&&<span className="gs-catalog-edited">Taslak</span>}</div>
            <RateInputs id={`gs-calibrated-${index}`} rates={rates} disabled={disabled} optional={!row&&!edits[key]} onChange={(field,value)=>editRow(key,{kind:"calibrated",finish:item,sourceDate:row?.sourceDate||new Date().toISOString().slice(0,10),rates},field,value)}/>
          </article>;
        })}
        {!count&&<p>Bu filtreye uygun fiyat kaydı yok.</p>}
      </div>
      {mode==="calibrated"&&catalog.accessoryMotorAllowance&&<article className="gs-catalog-row" aria-label="Motor ve aksesuar tahmini">
        <div className="gs-catalog-row-name"><strong>Motor + aksesuar / sistem (yedek tahmin)</strong><small>Tahmini net gider · referans {catalog.accessoryMotorAllowance.sourceWidthMm} × {catalog.accessoryMotorAllowance.sourceHeightMm} mm · {catalog.accessoryMotorAllowance.sourceDate}</small><small>Katalog kalemleri eksikse kullanılan tahmini bütçe. Tam eşleşen fiyatlar varsa ölçüye göre otomatik hesaplanır.</small></div>
        <label className="gs-catalog-field"><span>Net ₺ / sistem</span><input type="text" inputMode="decimal" disabled={disabled} value={allowanceDraft??textNumber(catalog.accessoryMotorAllowance.netPerSystem)} aria-invalid={allowanceDraft!==null&&(parseCatalogRate(allowanceDraft)??0)<=0||undefined} onChange={e=>{if(!dirty)setBaseSignature(signature);setAllowanceDraft(parseCatalogRate(e.target.value)===catalog.accessoryMotorAllowance?.netPerSystem?null:e.target.value);setStatus("");setLocalError("");}}/></label>
      </article>}
      {mode!=="calibrated"&&<nav className="gs-catalog-pagination" aria-label="Fiyat listesi sayfaları">
        <button type="button" className="gs-catalog-button" disabled={actualPage===0} onClick={()=>setPage(actualPage-1)}>Önceki</button>
        <button type="button" className="gs-catalog-button" disabled={actualPage>=pageCount-1} onClick={()=>setPage(actualPage+1)}>Sonraki</button>
      </nav>}
    </>}
    {!readOnly&&<div className="gs-catalog-actions">
      <span role="status">{dirty?`${dirtyCount} kaydedilmemiş satır`:"Kaydedilmemiş değişiklik yok"}</span>
      <div className="gs-catalog-action-buttons">
        <button type="button" className="gs-catalog-button gs-catalog-primary" disabled={disabled||!dirty} onClick={()=>void save()}>{busy?"İşleniyor…":"Fiyat listesini kaydet"}</button>
        <button type="button" className="gs-catalog-button" disabled={busy||!dirty} onClick={()=>setConfirm("discard")}>Taslağı kaldır</button>
        <button type="button" className="gs-catalog-button" disabled={busy||loading||!defaults} onClick={()=>setConfirm("reset")}>Varsayılan fiyatlara dön</button>
      </div>
      {confirm&&<div className="gs-catalog-confirm" role="alert">
        <p>{confirm==="reset"?"Firmanızın kaydettiği fiyat değişiklikleri kaldırılacak ve Winnice kaynak listesi geri yüklenecek. Diğer ayarlar etkilenmez.":"Kaydetmediğiniz fiyat değişiklikleri kaldırılacak. Kayıtlı fiyatlar değişmez."}</p>
        <div className="gs-catalog-action-buttons"><button type="button" className="gs-catalog-button" onClick={()=>setConfirm(null)}>Vazgeç</button><button type="button" className="gs-catalog-button gs-catalog-primary" onClick={()=>confirm==="reset"?void reset():clearDraft()}>Onayla</button></div>
      </div>}
    </div>}
  </section>;
}
