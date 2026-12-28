// Empirical preview fitted exclusively to the nine user-provided Winnice
// document configurations. NOT a manufacturer's certified cutting formula.
// Never use this module's output to mark dimensions verified or issue an order.
import { GIOSAFE_REFERENCE_PROFILES, type GioSafeReferenceItem } from "./giosafe-reference";

export type CalibratedGlassRow = { position:string; widthMm:number; heightMm:number; perSystem:number };
export type CalibratedProfileRow = readonly [code:string,name:string,lengthMm:number,perSystem:number];
export type GioSafeCalibratedDraft = {
  glass:CalibratedGlassRow[];
  profiles:CalibratedProfileRow[];
  insideObservedRange:boolean;
  remainderObserved:boolean;
  warning:string;
};

export function calibratedGioSafeDraft(item:GioSafeReferenceItem):GioSafeCalibratedDraft | undefined {
  if (!(item.seriesId === "giosafe-giyotin" && item.mechType === "giyotin" &&
    Number(item.panels) === 3 && item.glassType === "4+12+4" &&
    ["Şeffaf+Füme","Füme+Şeffaf"].includes(String(item.glassColor)) && item.aluminumColor === "Antrasit Gri" &&
    Number(item.angleDeg) === 0 && item.motorized === true && item.openingDirection === "Yukarı Açılır" &&
    !String(item.holeNote || item.hole || "").trim())) return;
  const w=Number(item.widthCm)*10,h=Number(item.heightCm)*10;
  if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<=189||h<=244)return;
  // Known samples share overall glass height H-242. The bottom is 2 mm
  // taller than the base; observed one-mm remainder goes to the upper panel.
  // The two-mm remainder was observed at 2800×2301 (reverse glass-layer order).
  // All three remainder cases have examples, never a universal cutting rule.
  const base=Math.floor((h-244)/3),remainder=(h-244)%3;
  const upper=base+(remainder>=1?1:0),middle=base+(remainder>=2?1:0),bottom=base+2;
  const glass:CalibratedGlassRow[]=upper===middle
    ? [{position:"Üst ve orta kanat",widthMm:w-156,heightMm:upper,perSystem:2},{position:"Alt açılır kanat",widthMm:w-150,heightMm:bottom,perSystem:1}]
    : [{position:"Üst kanat",widthMm:w-156,heightMm:upper,perSystem:1},{position:"Orta kanat",widthMm:w-156,heightMm:middle,perSystem:1},{position:"Alt açılır kanat",widthMm:w-150,heightMm:bottom,perSystem:1}];
  const lengths=[w-22,w-30,h-173,h-174,upper+middle+10,upper+middle+10,upper+middle+10,upper+20,upper+46,middle+40,bottom+2,w-189,w-184,w-184,w-178,w-178,w-61];
  if(glass.some(x=>x.widthMm<=0||x.heightMm<=0)||lengths.some(x=>!Number.isSafeInteger(x)||x<=0))return;
  const profiles=GIOSAFE_REFERENCE_PROFILES.map(([code,name,,perSystem],i)=>[code,name,lengths[i],perSystem] as const);
  const insideObservedRange=(w>=2800&&w<=3500&&h>=2200&&h<=2800)||(w===4000&&h===2700);
  const remainderObserved=[0,1,2].includes(remainder);
  const warning="Winnice belge örneklerinden türetilen tahmin; kesin kesim ölçüsü değildir. "
    +(!insideObservedRange?"Gözlenen ölçü aralığı dışında. ":"")
    +(!remainderObserved?"Bu kanat yuvarlama durumu örneklerde doğrulanmadı. ":"")
    +"Üretici/usta teyidi zorunludur.";
  return {glass,profiles,insideObservedRange,remainderObserved,warning};
}
