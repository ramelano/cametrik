import {test,expect} from "@playwright/test";
import fs from "node:fs/promises";

test.use({viewport:{width:1024,height:1366},hasTouch:true,isMobile:true,userAgent:"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15"});

for(const device of ["ipad","android-desktop","huawei-harmony"] as const)
for(const mode of ["files","text-only","rejected","cancelled"] as const){
  test(device+" PDF sharing: "+mode,async({page,baseURL})=>{
    await page.route("**/*",r=>r.request().url().startsWith(baseURL+"/")||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
    await page.addInitScript(({mode,device})=>{
      if(device==="android-desktop"){Object.defineProperty(navigator,"userAgent",{configurable:true,value:"Mozilla/5.0 (X11; Linux x86_64) Chrome/133.0.0.0 Safari/537.36"});Object.defineProperty(navigator,"userAgentData",{configurable:true,value:{platform:"Android",mobile:false}});Object.defineProperty(navigator,"maxTouchPoints",{configurable:true,value:5});}
      if(device==="huawei-harmony"){Object.defineProperty(navigator,"platform",{configurable:true,value:"Linux armv8l"});Object.defineProperty(navigator,"userAgent",{configurable:true,value:"Mozilla/5.0 (X11; Linux x86_64) HarmonyOS HuaweiBrowser/14.0"});Object.defineProperty(navigator,"userAgentData",{configurable:true,value:{platform:"Linux",mobile:false}});Object.defineProperty(navigator,"maxTouchPoints",{configurable:true,value:1});}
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
    },{mode,device});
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
    await expect(manual).toHaveCount(0);
    if(mode==="text-only"||mode==="rejected")await expect(page.getByLabel("Tablette PDF gönderme")).toContainText("WhatsApp uygulamasından gönder");
    await expect(page.getByText(/PDF henüz gönderilmedi/)).toBeVisible();
    expect(await page.evaluate(()=>(window as any).__tabletShare.opened)).toEqual([]);
  });
}

test("Android desktop-site tablet verified glass PDF falls back to installed-app steps, not WhatsApp Web",async({page,baseURL})=>{
  await page.route("**/*",r=>r.request().url().startsWith(baseURL+"/")||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,"userAgent",{configurable:true,value:"Mozilla/5.0 (X11; Linux x86_64) Chrome/133.0.0.0"});
    Object.defineProperty(navigator,"userAgentData",{configurable:true,value:{platform:"Android",mobile:false}});
    Object.defineProperty(navigator,"maxTouchPoints",{configurable:true,value:5});
    Object.defineProperty(navigator,"canShare",{configurable:true,value:()=>false});
    Object.defineProperty(navigator,"share",{configurable:true,value:()=>{throw Error("must not invoke");}});
    if(localStorage.getItem("tablet-glass-seed"))return;
    const records={
      "marhlab.session.v1":{kind:"tenant",username:"qa",via:"legacy",at:new Date().toISOString()},
      "marhlab.cookie-consent.v1":{version:1,analytics:false,decidedAt:new Date().toISOString()},
      "marhlab.tenant.qa.settings":{username:"qa",companyName:"QA",onboardingCompleted:true,memberTheme:"light"},
      "marhlab.tenant.qa.glass-orders":[{id:"tablet-glass-qa",orderCode:"CAMTABLETQA",customerName:"SENTETIK",orderStatus:"draft",unitPriceOverride:100,lines:[{id:"line1",widthMm:3200,heightMm:800,quantity:2,glassColor:"Şeffaf",glassFeature:"8mm Temperli",note:"QA",holeNote:"",measureSource:"estimate"}]}]
    };
    for(const [key,value] of Object.entries(records))localStorage.setItem(key,JSON.stringify(value));
    localStorage.setItem("tablet-glass-seed","1");
  });
  await page.goto("/#/member/glass");
  await page.getByText("CAMTABLETQA",{exact:true}).click();
  const editor=page.locator("#glass-order-editor");
  await editor.getByRole("button",{name:"Eksik ölçüyü göster"}).click();
  await editor.getByLabel("Kesim EN (mm)",{exact:true}).fill("3190");
  await editor.getByLabel("Kesim BOY (mm)",{exact:true}).fill("790");
  await editor.getByLabel("Kesim ADET",{exact:true}).fill("2");
  await editor.getByLabel(/Ölçü kaynağı/).fill("SENTETIK belge");
  await editor.getByRole("button",{name:/Bu ölçüleri doğrula/}).click();
  await expect(editor.getByText("✓ Gerçek ölçüler doğrulandı.")).toBeVisible();
  const [file]=await Promise.all([page.waitForEvent("download"),editor.getByRole("button",{name:"PDF indir",exact:true}).click()]);
  expect((await fs.readFile((await file.path())!)).subarray(0,4).toString()).toBe("%PDF");
  await expect(editor.getByRole("link",{name:"WhatsApp Web’i aç (belgeyi elle ekle)"})).toHaveCount(0);
  await expect(editor.getByLabel("Tablette PDF gönderme")).toContainText("İndirilenler");
  await expect(editor.getByLabel("Tablette PDF gönderme")).toContainText("WhatsApp uygulamasından gönder");
  await expect(editor.getByText("Taslak kaydedildi · borç henüz oluşmadı")).toBeVisible();
});
