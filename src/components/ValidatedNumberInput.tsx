import { useEffect, useId, useRef, useState } from "react";

/** Settings edits must not store a blank/invalid tariff or silently convert it to zero. */
export function ValidatedNumberInput({value,onChange,min=0,max=Number.MAX_SAFE_INTEGER,label,className,step="0.01"}:{
  value:number; onChange:(value:number)=>void; min?:number; max?:number; label:string; className?:string; step?:string;
}) {
  const id=useId();
  const ref=useRef<HTMLInputElement>(null);
  const [draft,setDraft]=useState(String(value ?? ""));
  const [touched,setTouched]=useState(false);
  useEffect(()=>{if(document.activeElement!==ref.current){setDraft(String(value ?? ""));setTouched(false)}},[value]);
  const parsed = draft.trim() ? Number(draft) : NaN;
  const valid=Number.isFinite(parsed)&&parsed>=min&&parsed<=max;
  const savedValid=Number.isFinite(value)&&value>=min&&value<=max;
  return <div className="min-w-0">
    <input ref={ref} type="number" inputMode="decimal" aria-label={label} min={min} max={max} step={step}
      aria-invalid={!valid || !savedValid || undefined} aria-describedby={!valid||!savedValid?id:undefined}
      value={draft} onChange={e=>{setDraft(e.target.value);setTouched(true)}} onBlur={()=>{
        if(valid&&parsed!==value)onChange(parsed);
        if(!valid)setTouched(true);
      }} className={className}/>
    {(!valid || !savedValid) && <p id={id} className="ml-field-error" role="alert">
      {touched ? "Geçerli bir değer girin; yanlış giriş kaydedilmedi." : "Kayıtlı değeri doğrulayın."} {max===Number.MAX_SAFE_INTEGER ? `En az ${min.toLocaleString("tr-TR")}.` : `${min.toLocaleString("tr-TR")}–${max.toLocaleString("tr-TR")} aralığında.`}
    </p>}
  </div>;
}
