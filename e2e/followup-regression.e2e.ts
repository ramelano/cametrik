import {test,expect,type Page,type TestInfo} from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";
import {exportedPdfText} from "./pdf-text-helper";

const date=new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",day:"2-digit",month:"2-digit",year:"numeric"}).format(new Date());
const demoSettings={username:"demo",companyName:"Örnek Yapı",ownerName:"",phone:"05000000000",onboardingCompleted:true,memberTheme:"light",dailyAllowance:1500,glassPricePerM2:850,aluminumKgPrice:450,vatRate:20};
const demoQuote={
  id:"demo-quote",orderCode:"PRJ-101",customerName:"Demo Müşteri 1",customerPhone:"05000000000",projectTitle:"PRJ-101",date,status:"approved",vatIncluded:false,vatRate:20,discountPercent:0,
  items:[{id:"facade",seriesName:"Gio-Safe",seriesId:"giosafe-giyotin",mechType:"giyotin",facadeName:"Örnek cephe",widthCm:350,heightCm:280,quantity:1,panels:3,unitPrice:10000,glassType:"4+12+4",glassColor:"Şeffaf+Füme",aluminumColor:"Antrasit Gri",angleDeg:0,motorized:true,openingDirection:"Yukarı Açılır"}]
};

async function isolate(page:Page,baseURL:string){
  await page.route("**/*",r=>r.request().url().startsWith(baseURL+"/")||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
}
async function seed(page:Page,baseURL:string,quotes:unknown[]=[],mobile=false){
  await isolate(page,baseURL);
  await page.addInitScript(({settings,quotes,mobile})=>{
    // Only generated demo data, no network connection or real account.
    if(mobile){
      Object.defineProperty(navigator,"userAgent",{configurable:true,value:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1"});
      Object.defineProperty(navigator,"platform",{configurable:true,value:"iPhone"});
      Object.defineProperty(navigator,"maxTouchPoints",{configurable:true,value:5});
    }
    Object.defineProperty(navigator,"canShare",{configurable:true,value:(d:ShareData)=>Boolean(d.files?.length)});
    Object.defineProperty(navigator,"share",{configurable:true,value:async()=>{throw Error("No external delivery in tests");}});
    if(localStorage.getItem("demo-regression-seed"))return;
    const records={
      "marhlab.session.v1":{kind:"tenant",username:"demo",via:"legacy",at:new Date().toISOString()},
      "marhlab.cookie-consent.v1":{version:1,analytics:false,decidedAt:new Date().toISOString()},
      "marhlab.tenant.demo.settings":settings,
      "marhlab.tenant.demo.quotes":quotes
    };
    for(const [k,v] of Object.entries(records))localStorage.setItem(k,JSON.stringify(v));
    localStorage.setItem("demo-regression-seed","1");
  },{settings:demoSettings,quotes,mobile});
}
async function capture(page:Page,info:TestInfo,name:string){
  const target=process.env.CAMETRIK_CAPTURE_QA?path.join(process.env.CAMETRIK_CAPTURE_QA,name+".jpg"):info.outputPath(name+".jpg");
  await fs.mkdir(path.dirname(target),{recursive:true});
  await page.screenshot({path:target,type:"jpeg",quality:90,animations:"disabled",scale:"css"});
}
async function studio(page:Page){
  await page.goto("/#/member/studio");
  await page.locator("#quote-field-customerName").fill("Demo Müşteri 1");
  await page.locator("#quote-field-customerPhone").fill("05000000000");
  await page.getByRole("button",{name:"Müşteriyi kaydet ve seç",exact:true}).click();
}
async function next(page:Page){
  await page.getByRole("button",{name:"İleri",exact:true}).click();
}
async function assertCloseVisible(page:Page,width:number,height:number){
  const close=page.getByRole("button",{name:"Teklif PDF’yi kapat",exact:true});
  await expect(close).toBeVisible();
  const box=await close.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(44);expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x+box!.width).toBeLessThanOrEqual(width);expect(box!.y+box!.height).toBeLessThanOrEqual(height);
  expect(await close.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})).toBe(true);
}

test("mobile landing reserves a separate compact consent row and preserves choices",async({page,baseURL},info)=>{
  await page.setViewportSize({width:390,height:844});await isolate(page,baseURL!);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/");
  const banner=page.getByRole("dialog",{name:"Çerez ve yerel depolama"}),landing=page.locator(".lp"),preview=page.locator(".design-preview");
  await expect(banner).toBeVisible();await expect(preview).toBeVisible();
  // Replay the real CSS entrance animation deterministically; inspect its
  // intermediate geometry even on a slow runner that already finished it.
  const frames=await banner.evaluate(el=>{
    el.style.animationName="none";
    void el.getBoundingClientRect();
    el.style.removeProperty("animation-name");
    const animation=el.getAnimations()[0];
    if(!animation)return [];
    const duration=Number(animation.effect?.getComputedTiming().duration);
    if(!Number.isFinite(duration)||duration<=0)return [];
    animation.pause();
    const samples=[0,.25,.5,.75,1].map(progress=>{
      animation.currentTime=duration*progress;
      const {left,right,bottom}=el.getBoundingClientRect();
      return {left,right,bottom};
    });
    animation.finish();
    return samples;
  });
  expect(frames).toHaveLength(5);
  for(const frame of frames){
    expect(frame.left).toBeGreaterThanOrEqual(0);
    expect(frame.right).toBeLessThanOrEqual(390);
    expect(frame.bottom).toBeCloseTo(844,0);
  }
  const bounds=await banner.boundingBox(),content=await landing.boundingBox();
  expect(bounds!.height).toBeLessThanOrEqual(145);
  expect(bounds!.y+bounds!.height).toBeCloseTo(844,0);
  expect(content!.y+content!.height).toBeLessThanOrEqual(bounds!.y+1);
  for(const label of ["Ayarlar","Reddet","Kabul et"]){
    const action=banner.getByRole("button",{name:label,exact:true});
    await expect(action).toBeVisible();expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await preview.evaluate(el=>el.scrollIntoView({block:"start"}));
  await capture(page,info,"390x844-landing-consent");
  await banner.getByRole("button",{name:"Ayarlar",exact:true}).click();
  await expect(banner.getByRole("checkbox",{name:"Analitik ölçüme izin ver"})).not.toBeChecked();
  await banner.getByRole("button",{name:"Ayarları kapat"}).click();
  await banner.getByRole("button",{name:"Reddet",exact:true}).click();
  await expect(banner).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.cookie-consent.v1")!).analytics)).toBe(false);
  await page.reload();await expect(banner).toHaveCount(0);
});

for(const [width,height] of [[390,844],[1440,900]] as const){
  test(`studio discount and notice stay in their own layout at ${width}x${height}`,async({page,baseURL},info)=>{
    await page.setViewportSize({width,height});await seed(page,baseURL!);
    await studio(page);
    const notice=page.locator(".ml-global-notice"),workspace=page.locator(".member-mobile-shell"),steps=page.getByRole("navigation",{name:"Teklif adımları"});
    await expect(notice).toContainText("İşlem başarılı");
    async function assertNoticeClear(){
      const n=await notice.boundingBox(),area=await workspace.boundingBox();
      expect(area!.y+area!.height).toBeLessThanOrEqual(n!.y+1);
      if(width===390){
        const tabs=await page.getByRole("navigation",{name:"Alt sekme çubuğu"}).boundingBox();
        expect(n!.y+n!.height).toBeLessThanOrEqual(tabs!.y+1);
      }
      expect(n!.y+n!.height).toBeLessThanOrEqual(height);
    }
    await assertNoticeClear();
    await next(page);await page.getByLabel("Proje Adı",{exact:true}).fill("PRJ-101");
    await next(page);await next(page);
    await page.locator("#quote-field-widthCm").fill("3500");
    await page.locator("#quote-field-heightCm").fill("2800");
    await page.getByRole("button",{name:"Ölçü ekle",exact:true}).click();
    await expect(notice).toContainText("İşlem başarılı");
    await next(page);await next(page);
    await page.getByLabel("m² satış fiyatı (₺)",{exact:true}).fill("10000");
    const discount=page.locator("#quote-field-discountPercent"),total=page.getByText("Genel Toplam",{exact:true}).locator("..");
    await discount.fill("-10");await expect(discount).toHaveValue("0");await expect(total).toContainText("98.000");
    await discount.fill("75");await expect(discount).toHaveValue("60");await expect(total).toContainText("39.200");
    await discount.fill("12.5");await expect(total).toContainText("85.750");
    // Trigger a real pricing notification while checking the discount and totals.
    await page.getByRole("button",{name:"Hedef kâr (₺)",exact:true}).click();
    await page.getByLabel("Hedef tahmini kâr ₺").fill("25000");
    await page.getByRole("button",{name:"Hedefi Fiyata Uygula",exact:true}).click();
    await expect(notice).toContainText("İşlem başarılı");
    await assertNoticeClear();
    await discount.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    const n=await notice.boundingBox(),field=await discount.boundingBox(),sum=await total.boundingBox();
    expect(field!.y+field!.height).toBeLessThanOrEqual(n!.y);
    expect(sum!.y+sum!.height).toBeLessThanOrEqual(n!.y);
    await capture(page,info,`${width}x${height}-studio-notice`);
    await expect(notice).toHaveCount(0,{timeout:6000});
    await expect(steps).toHaveCount(1);
  });
  test(`PDF close stays in viewport with prepared native actions at ${width}x${height}`,async({page,baseURL},info)=>{
    await page.setViewportSize({width,height});await seed(page,baseURL!,[demoQuote],width===390);
    await page.goto("/#/member/approved");
    await page.getByRole("button",{name:"Teklif PDF",exact:true}).click();
    const root=page.locator("#a4-print-root"),customer=page.getByRole("tab",{name:"Müşteri (Fiyatlı)"}),site=page.getByRole("tab",{name:"Usta / Şantiye (Fiyatsız)"});
    await expect(customer).toHaveAttribute("aria-selected","true");
    await site.click();await expect(root).not.toContainText(/BİRİM FİYAT/i);
    await customer.click();await expect(root).toContainText(/BİRİM FİYAT/i);
    await assertCloseVisible(page,width,height);
    const options=page.getByText("Çıktı seçenekleri",{exact:true});
    await options.click();await assertCloseVisible(page,width,height);
    await options.click();
    await page.getByRole("button",{name:/PDF hazırla/}).click();
    await expect(page.getByRole("button",{name:"WhatsApp’ta PDF paylaş",exact:true})).toBeVisible();
    await assertCloseVisible(page,width,height);
    const download=page.getByRole("button",{name:"PDF İndir",exact:true});
    const [file]=await Promise.all([page.waitForEvent("download"),download.click()]);
    const bytes=await fs.readFile((await file.path())!);
    expect(bytes.subarray(0,4).toString()).toBe("%PDF");
    expect(exportedPdfText(bytes)).toMatch(/BİRİM FİYAT/i);
    if(width===390)await expect(page.getByRole("link",{name:/WhatsApp Web’i aç/})).toHaveCount(0);
    await capture(page,info,`${width}x${height}-customer-pdf`);
    await assertCloseVisible(page,width,height);
    await page.getByRole("button",{name:"Teklif PDF’yi kapat",exact:true}).click();
    await expect(root).toHaveCount(0);
  });
}
