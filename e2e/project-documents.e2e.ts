import {test,expect} from "@playwright/test";
import fs from "node:fs/promises";
import {safeName} from "../src/finance/exports";
test.use({viewport:{width:1024,height:1366},hasTouch:true,isMobile:true});
test("project contract, delivery and cost PDFs are real documents; approval and accounting remain unchanged",async({page,baseURL})=>{
 await page.route("**/*",r=>r.request().url().startsWith(baseURL+"/")||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
 await page.addInitScript(()=>{
   Object.defineProperty(navigator,"canShare",{configurable:true,value:(d:ShareData)=>Boolean(d.files?.length)});
   Object.defineProperty(navigator,"share",{configurable:true,value:async()=>{throw Error("Unexpected external share");}});
   if(localStorage.getItem("project-doc-seed"))return;
   const item={id:"facade",seriesName:"Gio-Safe",seriesId:"giosafe-giyotin",mechType:"giyotin",facadeName:"QA",widthCm:400,heightCm:270,quantity:4,panels:3,unitPrice:1000,glassType:"4+12+4",glassColor:"Şeffaf+Füme",aluminumColor:"Antrasit Gri",angleDeg:0,motorized:true,openingDirection:"Yukarı Açılır"};
   const quote={id:"qa-approved",orderCode:"QA-APPROVED",customerName:"SENTETIK",status:"approved",date:"27.12.2026",projectTitle:"QA",vatIncluded:true,vatRate:20,discountPercent:0,items:[item]};
   const records={"marhlab.session.v1":{kind:"tenant",username:"qa",via:"legacy",at:new Date().toISOString()},"marhlab.cookie-consent.v1":{version:1,analytics:false,decidedAt:new Date().toISOString()},"marhlab.tenant.qa.settings":{username:"qa",companyName:"CAMETRIK QA",onboardingCompleted:true,memberTheme:"light",vatRate:20},"marhlab.tenant.qa.quotes":[quote,{...quote,id:"qa-pending",orderCode:"QA-PENDING",status:"pending"}]};
   for(const [key,value] of Object.entries(records))localStorage.setItem(key,JSON.stringify(value));
   localStorage.setItem("project-doc-seed","1");
 });
 await page.goto("/#/member/pending");
 const pending=page.locator("article").filter({hasText:"QA-PENDING"});
 await pending.locator("summary").click();
 await expect(pending.getByRole("button",{name:/Teslim Tutanağı/})).toBeDisabled();
 const quotesBefore=await page.evaluate(()=>localStorage.getItem("marhlab.tenant.qa.quotes"));
 await pending.getByRole("button",{name:/Sözleşme Taslağı/}).click();
 const contract=page.getByRole("dialog",{name:"Sözleşme",exact:true});
 await expect(page.locator(".lg-root.lg-light").getByRole("dialog",{name:"Sözleşme",exact:true})).toBeVisible();
 await contract.getByLabel("Ödeme şekli / planı").fill("Peşin");
 await contract.getByRole("button",{name:"PDF hazırla"}).click();
 const [agreement]=await Promise.all([page.waitForEvent("download"),contract.getByRole("button",{name:"PDF İndir",exact:true}).click()]);
 await expect(contract.getByRole("button",{name:"WhatsApp’ta PDF paylaş"})).toBeVisible();
 expect(agreement.suggestedFilename()).toBe(safeName("SOZLESME_QA-PENDING")+".pdf");
 expect((await fs.readFile((await agreement.path())!)).subarray(0,4).toString()).toBe("%PDF");
 await contract.getByRole("button",{name:"Belgeyi kapat"}).click();
 await page.goto("/#/member/approved");
 const approved=page.locator("article").filter({hasText:"QA-APPROVED"});
 await approved.locator("summary").click();
 for(const [button,name,prefix] of [["Teslim Tutanağı","Teslim tutanağı","TESLIM_TUTANAGI"],["Özet Maliyet Analizi","Özet maliyet analizi","OZET_MALIYET"]] as const){
   await approved.getByRole("button",{name:new RegExp(button)}).click();
   const d=page.getByRole("dialog",{name,exact:true});
   if(prefix==="TESLIM_TUTANAGI")await d.getByLabel("Yapılan işlem").fill("QA montaj");
   else await expect(d.getByText("Yalnızca firma içi")).toBeVisible();
   await d.getByRole("button",{name:"PDF hazırla"}).click();
   if(prefix==="OZET_MALIYET"){
     await expect(d.getByRole("button",{name:"WhatsApp’ta PDF paylaş"})).toHaveCount(0);
     await expect(d.getByLabel("Tablette PDF gönderme")).toHaveCount(0);
   }else await expect(d.getByRole("button",{name:"WhatsApp’ta PDF paylaş"})).toBeVisible();
   const [file]=await Promise.all([page.waitForEvent("download"),d.getByRole("button",{name:"PDF İndir",exact:true}).click()]);
   expect(file.suggestedFilename()).toBe(safeName(prefix+"_QA-APPROVED")+".pdf");
   const bytes=await fs.readFile((await file.path())!);expect(bytes.subarray(0,4).toString()).toBe("%PDF");expect(bytes.toString("latin1")).toContain("/ToUnicode");
   if(prefix==="OZET_MALIYET"){
     await expect(d.getByRole("link",{name:/WhatsApp/})).toHaveCount(0);
     await expect(d.getByText(/Firma içi PDF indirmesi başlatıldı/)).toBeVisible();
     await page.setViewportSize({width:390,height:844});
     const bounds=await d.boundingBox(), close=await d.getByRole("button",{name:"Belgeyi kapat"}).boundingBox();
     expect(bounds!.x).toBeGreaterThanOrEqual(0);expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(390);
     expect(close!.width).toBeGreaterThanOrEqual(44);expect(close!.height).toBeGreaterThanOrEqual(44);
   }
   await d.getByRole("button",{name:"Belgeyi kapat"}).click();
 }
 const before=JSON.parse(quotesBefore!);
 const after=await page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.quotes")!));
 expect(after.map((q:any)=>[q.id,q.status,q.productionStage])).toEqual(before.map((q:any)=>[q.id,q.status,q.productionStage]));
});
