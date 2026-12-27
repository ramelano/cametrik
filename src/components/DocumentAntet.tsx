import FirmLogo from "./FirmLogo";
import { type DocumentAntet as DocumentAntetData } from "../lib/document-style";

/** Same three-column letterhead as the customer offer, independent of output kind. */
export default function DocumentAntet({companyName="Cametrik",companyPhone,contactName,companyAddress,companyEmail,logoUrl,title,date,code,badge}:DocumentAntetData){
  return (
    <div className="quote-antet grid items-start gap-3 border-b-2 pb-2" style={{gridTemplateColumns:"minmax(0,1fr) minmax(180px,34%) minmax(0,1fr)",borderColor:"var(--document-rule, #a5c9be)"}}>
      <div className="text-[10.5px] leading-snug min-w-0 break-words">
        <div className="text-base font-black tracking-tight text-slate-950 uppercase">{companyName}</div>
        <div className="font-bold text-slate-700">{companyPhone}</div>
        <div className="font-bold text-slate-700 uppercase">{contactName}</div>
        <div className="text-[9.5px] text-slate-500">{companyAddress||companyEmail}</div>
      </div>
      <div className="quote-antet-center text-center pt-1">
        <div className="quote-antet-title text-lg font-black tracking-wider text-slate-900">{title}</div>
        <div className="text-xs font-bold text-slate-600">{date}</div>
        <div className={`quote-antet-code mt-0.5 px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold ${String(code||"").length>22?"quote-antet-code-long":""}`} style={{background:"var(--document-code-bg, #e2efea)",borderColor:"var(--document-code-line, #b6d1c7)",color:"var(--document-code-text, #2d5c50)"}}>{code}</div>
        {badge&&<div className="site-output-badge">{badge}</div>}
      </div>
      <div className="flex justify-end items-center min-w-0"><FirmLogo src={logoUrl} companyName={companyName} variant="document" decorative /></div>
    </div>
  );
}
