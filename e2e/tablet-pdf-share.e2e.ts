import {test,expect} from "@playwright/test";
import fs from "node:fs/promises";

test.use({viewport:{width:1024,height:1366},hasTouch:true,isMobile:true,userAgent:"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15"});

for(const mode of ["files","text-only","rejected","cancelled"] as const){
  test("iPad desktop-UA PDF sharing: "+mode,async({page,baseURL})=>{
    await page.route("**/*",r=>r.request().url().startsWith(baseURL+"/")||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
    await page.addInitScript(({mode})=>{
      const state={calls:[] as {keys:string[];files:{name:string;magic:string;type:string}[]}[],opened:[] as string[]};
      (window as any).__tabletShare=state;
      Object.defineProperty(navigator,"canShare",{configurable:true,value:(d:ShareData)=>mode!=="text-only"&&Boolean(d.files?.length)});
      Object.defineProperty(navigator,"share",{configurable:true,value:async(d:ShareData)=>{
        state.calls.push({keys:Object.keys(d),files:await Promise.all((d.files||[]).map(async f=>({name:f.name,type:f.type,magic:await f.slice(0,4).text()})))});
        if(mode==="rejected")throw new DOMException("Share refused","NotAllowedError");
        if(mode==="cancelled")throw new DOMException("Cancelled","AbortError");
      }});
      window.open=((url?:string)=>{state.opened.push(String(url||""));return null;}) as typeof window.open;
      if(localStorage.getItem("tablet-pdf-share-seed"))return;
      const records={
        "marhlab.session.v1":{kind:"tenant",username:"qa",via:"legacy",at:new Date().toISOString()},
        "marhlab.cookie-consent.v1":{version:1,analytics:false,decidedAt:new Date().toISOString()},
        "marhlab.tenant.qa.settings":{username:"qa",companyName:"CAMETRIK QA",onboardingCompleted:true,memberTheme:"light",vatRate:20,glassPricePerM2:850},
        "marhlab.tenant.qa.quotes":[{id:"ipad-q",orderCode:"IPAD-PDF-QA",customerName:"SENTETIK",status:"approved",date:"27.12.2026",projectTitle:"QA",vatIncluded:true,vatRate:20,discountPercent:0,items:[{id:"facade",seriesName:"Gio-Safe",seriesId:"giosafe-giyotin",mechType:"giyotin",facadeName:"QA",widthCm:350,heightCm:280,quantity:1,panels:3,unitPrice:1000,glassType:"4+12+4",glassColor:"Şeffaf+Füme",aluminumColor:"Antrasit Gri",angleDeg:0,motorized:true,openingDirection:"Yukarı Açılır"}]}]
      };
      for(const [key,value] of Object.entries(records))localStorage.setItem(key,JSON.stringify(value));
      localStorage.setItem("tablet-pdf-share-seed","1");
    },{mode});
    await page.goto("/#/member/approved");
    await page.getByRole("button",{name:"Teklif PDF",exact:true}).first().click();
    await expect(page.getByRole("link",{name:/WhatsApp/})).toHaveCount(0);
    await page.getByRole("button",{name:/PDF hazırla/}).click();
    const share=page.getByRole("button",{name:"WhatsApp’ta PDF paylaş",exact:true});
    const download=page.getByRole("button",{name:"PDF İndir",exact:true});
    const manual=page.getByRole("link",{name:/WhatsApp Web’i aç/});
    await expect(download).toBeVisible();
    await expect(manual).toHaveCount(0);
    if(mode==="text-only"){
      await expect(share).toHaveCount(0);
      await expect(page.getByText(/Bu tarayıcı dosya paylaşımını desteklemiyor/)).toBeVisible();
    }else{
      await share.click();
      await expect.poll(()=>page.evaluate(()=>(window as any).__tabletShare.calls)).toEqual([{keys:["files"],files:[{name:expect.stringMatching(/\.pdf$/i),type:"application/pdf",magic:"%PDF"}]}]);
      if(mode==="files")await expect(page.getByText(/gönderim onayı alınmadı/)).toBeVisible();
      if(mode==="rejected"){await expect(share).toHaveCount(0);await expect(page.getByText(/Dosya paylaşımı açılamadı/)).toBeVisible();}
      if(mode==="cancelled"){await expect(share).toBeVisible();await expect(page.getByText(/Paylaşım iptal edildi/)).toBeVisible();}
      await expect(manual).toHaveCount(0);
    }
    expect(await page.evaluate(()=>(window as any).__tabletShare.opened)).toEqual([]);
    const [file]=await Promise.all([page.waitForEvent("download"),download.click()]);
    expect((await fs.readFile((await file.path())!)).subarray(0,4).toString()).toBe("%PDF");
    await expect(manual).toHaveAttribute("href","https://web.whatsapp.com/");
    await expect(page.getByText(/PDF henüz gönderilmedi/)).toBeVisible();
    expect(await page.evaluate(()=>(window as any).__tabletShare.opened)).toEqual([]);
  });
}
