import {describe,it,expect,vi} from "vitest";
import {manufacturingPages,manufacturingFilename,renderManufacturingJpegPages,generateManufacturingPdf} from "../manufacturing-form";
import {GIOSAFE_REFERENCE_ID} from "../giosafe-reference";
import { verifyManualCutList } from "../manual-cut-list";
import { buildGlassOrderFromQuote, quoteGlassSourceFingerprint, reviewGlassLine } from "../glass-order";
const item={ seriesId:"giosafe-giyotin",mechType:"giyotin",widthCm:325,heightCm:250,panels:3,quantity:4,glassType:"4+12+4",
 glassColor:"Şeffaf+Füme",aluminumColor:"Antrasit Gri",angleDeg:0,motorized:true,openingDirection:"Yukarı Açılır",glassReferenceId:GIOSAFE_REFERENCE_ID};
const quote={orderCode:"QA-001",projectTitle:"Örnek proje",items:[item]};
describe("manufacturing form",()=>{
 it("keeps reference measurements, positions, and the full 17-profile list on one A4 page",()=>{
   const [page]=manufacturingPages(quote,20);
   expect(page.reference).toBe(true);
   expect(page.profiles).toHaveLength(17);
   expect(page.profiles[0]).toEqual({code:"153-15-03-03",name:"Eğimli alt kasa",mm:3228,quantity:4});
   expect(page.rows.map(r=>[r.widthMm,r.heightMm,r.quantity])).toEqual([[3094,752,8],[3100,754,4]]);
   expect(manufacturingPages({...quote,items:[item,item]},20)).toHaveLength(2);
 });
 it("labels other geometry as unverified and blocks a stale selected reference",()=>{
   const [invalid]=manufacturingPages({...quote,items:[{...item,widthCm:326}]},20);
   expect(invalid.valid).toBe(false);
   expect(invalid.profiles).toEqual([]);
   expect(invalid.rows).toEqual([]);
   const [generic]=manufacturingPages({...quote,items:[{...item,widthCm:326,glassReferenceId:undefined}]},20);
   expect(generic.reference).toBe(false);
   expect(generic.calibrated).toBeDefined();
   expect(generic.profiles).toHaveLength(17);
   expect(generic.profiles[0]).toMatchObject({code:"153-15-03-03",mm:3238});
   expect(generic.productionReady).toBe(false);
   expect(manufacturingFilename("PRJ/42")).toBe("IMALAT_FORMU_PRJ_42.pdf");
 });
 it("keeps PRJ-817-style dimensions as estimates, never a manufacturer's profile code",()=>{
   const [page]=manufacturingPages({items:[{...item,widthCm:100,heightCm:200,quantity:1,glassReferenceId:undefined,glassColor:"Füme"}]},20);
   expect(page.reference).toBe(false);
   expect(page.rows).toMatchObject([{widthMm:960,heightMm:647,quantity:3}]);
   expect(page.profiles.map(p=>[p.mm,p.quantity])).toEqual([[1000,2],[2000,2],[920,4],[1000,1]]);
   expect(page.profiles.every(p=>p.code==="—")).toBe(true);
 });
 it("uses all entered manual rows, exact angles, nullable draft data and separate review verdicts",()=>{
   const base={...item,facadeName:"Salon",glassReferenceId:undefined,quantity:1};
   const rows=Array.from({length:19},(_,i)=>({id:"p"+i,code:"CODE-"+i,name:"Profil "+i,lengthMm:1000+i,quantity:2,leftAngleDeg:45,rightAngleDeg:90,note:"Teknik not "+i+" "+ "a".repeat(190)}));
   const list={rows,source:"Üretici katalog sayfa 42",verifiedBy:"QA Usta"};
   const draft=manufacturingPages({items:[{...base,manualCutList:{...list,rows:[{...rows[0],lengthMm:null,quantity:null}]}}]},20);
   expect(draft[0].profiles[0]).toMatchObject({mm:null,quantity:null,leftAngleDeg:45,rightAngleDeg:90});
   expect(draft.every(p=>!p.documentReady)).toBe(true);
   const verified=verifyManualCutList(base,list,"2026-12-27T12:00:00Z");
   expect(verified.ok).toBe(true);
   const q={id:"qa-manual",orderCode:"PRJ-821",items:[{...base,manualCutList:verified.list}]};
   const before=manufacturingPages(q,20);
   expect(before.flatMap(p=>p.profiles)).toHaveLength(19);
   expect(before.every(p=>p.profileVerified&&!p.glassVerified&&!p.documentReady)).toBe(true);
   expect(before.flatMap(p=>p.controlLines).map(l=>l.text).join("")).toContain("Teknik not 18");
   const order=buildGlassOrderFromQuote(q,[],{cutAllowanceMm:20,vatOnGlass:false,vatRate:20});
   const fp=quoteGlassSourceFingerprint(q,20);
   order.lines=order.lines.map(line=>reviewGlassLine(order,line,{widthMm:line.widthMm+1,heightMm:line.heightMm,quantity:line.quantity,evidence:"Usta gerçek ölçüsü"},fp)!);
   const after=manufacturingPages(q,20,order);
   expect(after.every(p=>p.profileVerified&&p.glassVerified&&p.documentReady)).toBe(true);
   expect(after[0].rows.map(r=>r.widthMm)).toEqual(order.lines.map(r=>r.widthMm));
   const changed=manufacturingPages({...q,items:[{...q.items[0],widthCm:326}]},20,order);
   expect(changed.every(p=>!p.profileVerified&&!p.glassVerified&&!p.documentReady)).toBe(true);
 });
 it("keeps a compatible out-of-range calibrated list explicitly preliminary",()=>{
   const [page]=manufacturingPages({items:[{...item,widthCm:100,heightCm:200,quantity:1,glassReferenceId:undefined}]},20);
   expect(page.calibrated?.insideObservedRange).toBe(false);
   expect(page.profiles).toHaveLength(17);
   expect(page.productionReady).toBe(false);
 });
 it("runs the canvas document path with all labels inside the A4 page and no customer prices",async()=>{
   const labels:Array<{value:string,x:number,y:number}>=[];
   const ctx={fillRect:vi.fn(),fillText:(value:string,x:number,y:number)=>labels.push({value,x,y})};
   const canvas={width:0,height:0,getContext:()=>ctx,toBlob:(cb:(blob:Blob)=>void)=>cb(new Blob([new Uint8Array([255,216,255,217])]))};
   vi.stubGlobal("document",{createElement:()=>canvas});
   try {
     const fixture={...quote,customerName:"PRIVATE-TEST-CUSTOMER",salePrice:999999};
     const pages=await renderManufacturingJpegPages(fixture,"Örnek Firma",20);
     expect(pages).toHaveLength(1);
     expect(pages[0]).toMatchObject({width:1654,height:2339});
     expect(labels.some(label=>label.value==="153-15-04-29")).toBe(true);
     expect(labels.some(label=>label.value.includes("SOL / SAĞ"))).toBe(true);
     expect(labels.some(label=>label.value.includes("Onay")||label.value.includes("ONAY"))).toBe(true);
     expect(labels.every(label=>label.x>=0&&label.x<=1654&&label.y>=0&&label.y<=2339)).toBe(true);
     expect(labels.some(label=>label.value.includes("PRIVATE-TEST-CUSTOMER")||label.value.includes("999999"))).toBe(false);
     const third={...item,widthCm:280,heightCm:230,quantity:1,glassReferenceId:"giosafe-2800x2300-3-4+12+4-v1"};
     const [thirdPage]=manufacturingPages({items:[third]},20);
     expect(thirdPage.rows.map(r=>r.heightMm)).toEqual([686,685,687]);
     expect(thirdPage.profiles.map(p=>p.mm)).toEqual([2778,2770,2127,2126,1381,1381,1381,706,732,725,689,2611,2616,2616,2622,2622,2739]);
     labels.length=0;
     await renderManufacturingJpegPages({items:[third]},"Örnek Firma",20);
     expect(labels.every(label=>label.x>=0&&label.x<=1654&&label.y>=0&&label.y<=2339)).toBe(true);
     const file=await generateManufacturingPdf(fixture,"Örnek Firma",20);
     expect(file.name).toBe("IMALAT_FORMU_QA-001.pdf");
     expect((await file.text()).startsWith("%PDF-1.4")).toBe(true);
   } finally {vi.unstubAllGlobals();}
 });
});
