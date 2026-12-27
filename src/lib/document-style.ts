// One visual language for the customer offer, workshop, supplier and accounting documents.
// White paper and conservative neutral type remain legible regardless of workplace theme.
import { contrastRatio, firmInitials, normalizeHexColor } from "./brand";

export const DOCUMENT_FONT = "'Segoe UI', 'Noto Sans', Arial, sans-serif";
export const DOCUMENT_LOGO_SLOT = { width: 112, height: 64 } as const;
export const DOCUMENT_STYLE = {
  ink:"#0f172a", muted:"#475569", accent:"#284d45", band:"#dceae6", bandText:"#284d45",
  soft:"#f4f8f7", line:"#cbd5e1", header:"#f1f5f9", rule:"#a5c9be",
  codeBg:"#e2efea", codeLine:"#b6d1c7", codeText:"#2d5c50", logoBg:"#e8eeeb", logoText:"#315d52",
} as const;
export type DocumentPalette = { [K in keyof typeof DOCUMENT_STYLE]: string };
const mix=(a:string,b:string,t:number)=>"#"+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,"0")).join("");
export function documentPalette(brandColor?:unknown,inkSaver=false):DocumentPalette {
  if(inkSaver)return {...DOCUMENT_STYLE,accent:"#111827",band:"#ffffff",bandText:"#111827",soft:"#ffffff",header:"#ffffff",rule:"#94a3b8",codeBg:"#ffffff",codeLine:"#94a3b8",codeText:"#111827",logoBg:"#ffffff",logoText:"#111827"};
  const brand=normalizeHexColor(brandColor);
  if(!brand)return {...DOCUMENT_STYLE};
  const band=mix(brand,"#ffffff",.86), soft=mix(brand,"#ffffff",.96), codeBg=mix(brand,"#ffffff",.89);
  let ink=brand;
  while(contrastRatio(ink,band)<4.5 || contrastRatio(ink,codeBg)<4.5)ink=mix(ink,"#000000",.18);
  return {...DOCUMENT_STYLE,accent:ink,band,bandText:ink,soft,rule:mix(brand,"#ffffff",.52),codeBg,codeLine:mix(brand,"#ffffff",.65),codeText:ink,logoBg:codeBg,logoText:ink};
}
export function documentCssVariables(brandColor?:unknown,inkSaver=false) {
  const p=documentPalette(brandColor,inkSaver);
  return Object.fromEntries(Object.entries(p).map(([key,value])=>["--document-"+key.replace(/[A-Z]/g,c=>"-"+c.toLowerCase()),value]));
}

/** Never treat a monogram, unsupported URL scheme or script-like string as artwork. */
export function documentLogoSource(value: unknown): string {
  const src=String(value??"").trim();
  if(/^(?:https?:\/\/|blob:)/i.test(src)||/^data:image\/[a-z0-9.+-]+[;,]/i.test(src))return src;
  if(/^[a-z][a-z0-9+.-]*:/i.test(src)||src.startsWith("//")||/[\u0000-\u0020<>"'`\\]/.test(src))return "";
  return /^(?:\/|\.\.?\/)/.test(src)||/\.(?:png|jpe?g|svg|webp|gif|avif|ico)(?:[?#].*)?$/i.test(src)?src:"";
}
export function documentLogoFit(naturalWidth:number,naturalHeight:number,width:number,height:number){
  if(![naturalWidth,naturalHeight,width,height].every(v=>Number.isFinite(v)&&v>0))return null;
  const ratio=Math.min(width/naturalWidth,height/naturalHeight,1);
  return {width:naturalWidth*ratio,height:naturalHeight*ratio};
}
export function loadDocumentLogo(value:unknown):Promise<HTMLImageElement|null>{
  const src=documentLogoSource(value);
  if(!src||typeof Image==="undefined")return Promise.resolve(null);
  return new Promise(resolve=>{
    const image=new Image();
    const timer=globalThis.setTimeout(()=>resolve(null),2200);
    image.onload=()=>{clearTimeout(timer);resolve(image.naturalWidth&&image.naturalHeight?image:null);};
    image.onerror=()=>{clearTimeout(timer);resolve(null);};
    if(/^https?:\/\//i.test(src))image.crossOrigin="anonymous";
    image.src=src;
  });
}
export type DocumentFirm={companyName?:string;companyPhone?:string;contactName?:string;companyEmail?:string;companyAddress?:string;logoUrl?:string;brandColor?:string};
export type DocumentAntet=DocumentFirm & {title:string;date?:string;code?:string;badge?:string};
export function drawDocumentAntet(ctx:CanvasRenderingContext2D,doc:DocumentAntet,logo:HTMLImageElement|null,p:DocumentPalette,width:number,margin:number){
  // 200 dpi counterpart of the 112×64 CSS-pixel quote slot. A single artwork
  // is contained and centred; the monogram is drawn only if artwork failed.
  const right=width-margin,cx=width/2, column=(width-2*margin)*.31,top=45;
  const text=(value:unknown,x:number,y:number,size:number,color:string,weight=600,align:CanvasTextAlign="left",max=column)=>{
    ctx.font=weight+" "+size+"px "+DOCUMENT_FONT;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="middle";ctx.fillText(String(value??""),x,y,max);
  };
  text((doc.companyName||"Cametrik").toLocaleUpperCase("tr-TR"),margin,64,33,p.ink,900);
  const contact=[doc.companyPhone,doc.contactName,doc.companyAddress||doc.companyEmail].filter(Boolean);
  contact.forEach((line,i)=>text(line,margin,98+i*25,i===2?21:23,p.muted,650));
  text(doc.title,cx,70,35,p.ink,850,"center",(width-2*margin)*.35);
  if(doc.date)text(doc.date,cx,105,25,p.muted,700,"center");
  if(doc.code){
    ctx.font="800 22px "+DOCUMENT_FONT;
    const measured=typeof ctx.measureText==="function"?ctx.measureText(doc.code).width:doc.code.length*13;
    const bw=Math.max(104,Math.min(column,measured+34)),x=cx-bw/2,y=119,h=34;
    ctx.fillStyle=p.codeLine;ctx.fillRect(x,y,bw,h);ctx.fillStyle=p.codeBg;ctx.fillRect(x+2,y+2,bw-4,h-4);
    text(doc.code,cx,y+h/2,22,p.codeText,800,"center",bw-16);
  }
  if(doc.badge)text(doc.badge,cx,170,19,p.codeText,800,"center",column);
  const w=DOCUMENT_LOGO_SLOT.width*2.08,h=DOCUMENT_LOGO_SLOT.height*2.08;
  const fit=logo?documentLogoFit(logo.naturalWidth,logo.naturalHeight,w,h):null;
  if(logo&&fit){ctx.drawImage(logo,right-w+(w-fit.width)/2,top+(h-fit.height)/2,fit.width,fit.height);}
  else{
    ctx.fillStyle=p.logoBg;ctx.fillRect(right-h,top,h,h);
    text(firmInitials(doc.companyName||"Cametrik"),right-h/2,top+h/2,38,p.logoText,800,"center",h-12);
  }
  ctx.fillStyle=p.rule;ctx.fillRect(margin,190,right-margin,4);
}
export function drawDocumentFooter(ctx:CanvasRenderingContext2D,title:string,page:number,total:number,p:DocumentPalette,width:number,height:number,margin:number){
  ctx.fillStyle=p.line;ctx.fillRect(margin,height-80,width-2*margin,2);
  ctx.font="600 23px "+DOCUMENT_FONT;ctx.fillStyle=p.muted;ctx.textBaseline="middle";ctx.textAlign="left";
  ctx.fillText(title,margin,height-42,width-2*margin-260);
  ctx.textAlign="right";ctx.fillText("Sayfa "+page+" / "+total,width-margin,height-42,250);
}
