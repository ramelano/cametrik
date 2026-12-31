import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs/promises";
import {exportedPdfText} from "./pdf-text-helper";

const fixtureSettings = {
  username:"qa", companyName:"CAMETRIK QA", onboardingCompleted:true, memberTheme:"light",
  dailyAllowance:1500, glassPricePerM2:850, aluminumKgPrice:450, vatRate:20,
};
const date = new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",day:"2-digit",month:"2-digit",year:"numeric"}).format(new Date());
const today = date.split(".").reverse().join("-");

async function seed(page: Page, payload: Record<string,unknown> = {}) {
  await page.route("**/*", r => {
    const url = r.request().url();
    return url.startsWith("http://127.0.0.1:4179/") || /^(data:|blob:)/.test(url) ? r.continue() : r.abort();
  });
  await page.addInitScript((extra) => {
    if(localStorage.getItem("e2e-isolated-seed"))return;
    localStorage.setItem("e2e-isolated-seed","1");
    const base:Record<string,unknown> = {
      "marhlab.session.v1":{kind:"tenant",username:"qa",via:"legacy",at:new Date().toISOString()},
      "marhlab.cookie-consent.v1":{version:1,analytics:false,decidedAt:new Date().toISOString()},
      "marhlab.tenant.qa.settings":extra.settings,
    };
    Object.assign(base,extra.records);
    for(const [key,value] of Object.entries(base))localStorage.setItem(key,JSON.stringify(value));
  }, {settings:fixtureSettings,records:payload});
}
async function goQuoteStep(page:Page,target:number) {
  const nav=page.getByRole("navigation",{name:"Teklif adımları"});
  const steps=nav.getByRole("button");
  await expect(steps).toHaveCount(6);
  let current=await steps.evaluateAll(els=>els.findIndex(el=>el.hasAttribute("aria-current")));
  if(target<current){await steps.nth(target).click();return;}
  while(current<target){
    if(current===1){const title=page.getByLabel("Proje Adı",{exact:true});if(!(await title.inputValue()).trim())await title.fill("QA Test Projesi");}
    await page.getByRole("button",{name:"İleri",exact:true}).click();current++;await expect(steps.nth(current)).toHaveAttribute("aria-current","step");
  }
}
async function costDetails(page:Page) {
  const summary=page.locator("summary").filter({hasText:"İç maliyet, ekip ve kâr analizi"});
  if(!(await summary.evaluate(el=>(el.parentElement as HTMLDetailsElement).open))) await summary.click();
}

test("invalid tariffs are not saved, material confirmation and target are explicit", async({page})=>{
  await seed(page,{"marhlab.tenant.qa.workshop-settings":{vatRate:20,installLaborPerM2:500,knockdownLaborPerM2:250,scrapRatePct:8}});
  await page.goto("/#/member/settings");
  await page.getByRole("button",{name:"Fiyatlandırma",exact:true}).click();
  const glass=page.getByLabel("8 mm baz cam m² fiyatı (₺)",{exact:true});
  await glass.fill("-20000"); await glass.press("Tab");
  await expect(glass).toHaveAttribute("aria-invalid","true");
  const vat=page.getByLabel("KDV Oranı (%)",{exact:true});
  await vat.fill("-10"); await vat.press("Tab");
  await expect(vat).toHaveAttribute("aria-invalid","true");
  const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.settings")!));
  expect(stored.glassPricePerM2).toBe(850); expect(stored.vatRate).toBe(20);

  await page.goto("/#/member/studio");
  await page.locator("#quote-field-customerName").fill("SENTETİK E2E");
  await page.getByRole("button",{name:"Müşteriyi kaydet ve seç",exact:true}).click();
  await goQuoteStep(page,3);
  await page.locator("#quote-field-widthCm").fill("3500");
  await page.locator("#quote-field-heightCm").fill("2800");
  await goQuoteStep(page,5); await costDetails(page);
  await page.getByLabel("İşçilik türü").selectOption("knockdown");
  await expect(page.getByLabel("Mali Özet",{exact:true})).toContainText("2.450");
  await page.getByLabel("İşçilik türü").selectOption("install");
  await expect(page.getByLabel("Mali Özet",{exact:true})).toContainText("4.900");
  const material=page.getByLabel(/Doğrulanmış malzeme toplamı/);
  await material.fill("82320");
  await page.getByRole("button",{name:"Hedef kâr (₺)",exact:true}).click();
  await page.getByLabel("Hedef tahmini kâr ₺").fill("25000");
  await page.getByRole("button",{name:"Hedefi Fiyata Uygula"}).click();
  await expect(page.getByLabel("Mali Özet",{exact:true})).toContainText("25.000");
  await goQuoteStep(page,3);
  await page.locator("#quote-field-widthCm").fill("3600");
  await goQuoteStep(page,5);await costDetails(page);
  const warning=page.getByRole("alert").filter({hasText:"Ölçü veya ürün değişti"});
  await expect(warning).toBeVisible();
  await material.focus(); await material.press("Tab");
  await expect(warning).toBeVisible();
  await page.getByRole("button",{name:"Yeni ölçüler için aynı tutarı açıkça onayla"}).click();
  await expect(warning).toHaveCount(0);
  await page.getByRole("button",{name:"Hedefi Fiyata Uygula"}).click();
  await page.locator("#quote-field-discountPercent").fill("10");
  await expect(page.getByRole("alert").filter({hasText:"Hedefe ulaşılmadı"})).toBeVisible();
  await page.getByRole("button",{name:"Hedefi Fiyata Uygula"}).click();
  await expect(page.getByRole("alert").filter({hasText:"Hedefe ulaşılmadı"})).toHaveCount(0);
});

const facade=(i:number)=>({id:"item"+i,seriesName:"Giosafe™ Motorlu Giyotin Seri",seriesId:"giosafe-giyotin",mechType:"giyotin",facadeName:i===1?"ÖZEL ₺777":"Cephe "+i,widthCm:350,heightCm:280,quantity:1,panels:3,unitPrice:11257.1,glassType:"4+12+4",glassColor:"Şeffaf+Füme",glassShortLabel:"4+12+4 Cam Temper+Rodaj",aluminumColor:"Antrasit Gri",motorized:true,openingDirection:"Yukarı Açılır",holeNote:"Fiyat ₺777"});
test("long customer PDF paginates and site output excludes commercial information",async({page})=>{
  const quote={id:"q1",orderCode:"QA-797",customerName:"SENTETİK MÜŞTERİ",customerPhone:"05550001122",status:"pending",date,projectTitle:"QA Giyotin",vatIncluded:true,vatRate:20,discountPercent:0,showValidity:true,validityDays:7,terms:"Peşinat ₺12.345\n• KDV HARİÇ.",items:Array.from({length:16},(_,i)=>facade(i+1))};
  await seed(page,{"marhlab.tenant.qa.quotes":[quote]});
  await page.goto("/#/member/pending");
  await page.getByRole("button",{name:"Teklif PDF",exact:true}).first().click();
  const root=page.locator("#a4-print-root"), sheets=root.locator(".a4-sheet");
  expect(await sheets.count()).toBeGreaterThan(1);
  await expect(root).toContainText("Cephe 16",{ignoreCase:true});
  await expect(root).toContainText("Peşinat ₺12.345");
  await expect(root).not.toContainText("KDV HARİÇ");
  await expect(root).toContainText("KDV DAHİL");
  await expect(root).toContainText("2.118.144");
  const overflows=await sheets.evaluateAll(xs=>xs.filter(x=>x.scrollHeight>x.clientHeight+2||x.scrollWidth>x.clientWidth+2).length);
  expect(overflows).toBe(0);
  await page.getByRole("tab",{name:"Usta / Şantiye (Fiyatsız)"}).click();
  await expect(root).not.toContainText(/₺777|₺12\.345|₺2\.118\.144/);
  await expect(page.getByRole("link",{name:/WhatsApp/})).toHaveCount(0);
  await page.getByRole("button",{name:/PDF hazırla/}).click();
  await expect(page.getByRole("button",{name:/^PDF [İi]ndir$/})).toBeVisible({timeout:60000});
  const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:/^PDF [İi]ndir$/}).click()]);
  const file=await fs.readFile((await download.path())!);
  expect(file.subarray(0,4).toString()).toBe("%PDF");
  expect(download.suggestedFilename()).toContain("SANTIYE_URETIM_");
  expect(file.toString("latin1")).toContain("/MediaBox [0 0 595.28 841.89]");
  expect(file.toString("latin1")).toContain("/ToUnicode");
});
test("partial installment remains collectible and selected job report CSV is the job report",async({page})=>{
  const quote={id:"q1",orderCode:"QA-1",customerName:"SENTETİK",status:"approved",date,projectTitle:"QA",vatIncluded:true,vatRate:10,discountPercent:0,items:[{...facade(1),widthCm:100,heightCm:100,unitPrice:10000}]};
  await seed(page,{
   "marhlab.tenant.qa.quotes":[quote],
   "marhlab.tenant.qa.finance":[{id:"receipt",kind:"income",date:today,amount:5000,quoteId:"q1",quoteCode:"QA-1",customerName:"SENTETİK",accountId:"cashqa"}],
   "marhlab.tenant.qa.finance-extras":{accounts:[{id:"cashqa",name:"Kasa",type:"cash",openingBalance:0,sortOrder:0}],installments:[{id:"inst",quoteId:"q1",quoteCode:"QA-1",customerName:"SENTETİK",direction:"in",amount:3000,dueDate:today,status:"open"}]},
  });
  await page.goto("/#/member/accounting");await page.locator(".fx-root").waitFor();
  await page.locator(".fx-module-groups").getByRole("button",{name:"Alacak ve borç",exact:true}).click();
  await page.getByRole("button",{name:/^Vadeler/}).first().click();
  await page.getByRole("button",{name:"Tahsil edildi",exact:true}).click();
  await page.getByRole("textbox",{name:"Tutar (TL)",exact:true}).fill("1000");
  await page.getByRole("button",{name:"Not eklemeden kaydet",exact:true}).click();
  await expect(page.locator(".fx-root")).toContainText("₺2.000");
  await page.locator(".fx-module-groups").getByRole("button",{name:"Raporlar",exact:true}).click();
  await page.getByRole("button",{name:"İş maliyet farkı",exact:true}).click();
  await page.getByRole("button",{name:/Raporu indir/}).click();
  const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:/CSV/}).click()]);
  const csv=await fs.readFile((await download.path())!,"utf-8");
  expect(csv).toContain("QA-1"); expect(csv).toContain("Kayıtlı maliyet");
  expect(csv).not.toContain("Brüt para girişleri");
});

test("preliminary glass rows cannot be issued or shared until the actual row is independently verified",async({page})=>{
 await mockNativeFileShare(page);
 await seed(page,{"marhlab.tenant.qa.glass-orders":[{id:"synthetic",orderCode:"CAMQA001",customerName:"SENTETIK",orderStatus:"draft",unitPriceOverride:1000,lines:[{id:"line1",widthMm:3460,heightMm:913,quantity:9,glassColor:"Şeffaf",glassFeature:"8mm Temperli",note:"QA",holeNote:"",measureSource:"estimate"}]}]});
 await page.goto("/#/member/glass");
 await page.getByText("CAMQA001",{exact:true}).click();
 const editor=page.locator("#glass-order-editor");
 await expect(editor).toBeVisible();
 await expect(editor.getByRole("button",{name:/WhatsApp/})).toHaveCount(0);
 await expect(editor.getByText("Tahmini ölçü · Kesim için kullanılmaz.")).toBeVisible();
 const [preliminary]=await Promise.all([page.waitForEvent("download"),editor.getByRole("button",{name:"Tahmini PDF indir"}).click()]);
 expect(preliminary.suggestedFilename()).toMatch(/ON_KONTROL/i);
 expect((await fs.readFile((await preliminary.path())!)).subarray(0,4).toString()).toBe("%PDF");
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.glass-orders")!).find((row:any)=>row.id==="synthetic").orderStatus)).toBe("draft");
 await editor.getByRole("button",{name:"Eksik ölçüyü göster"}).click();
 await expect(editor.getByLabel("Kesim EN (mm)",{exact:true})).toHaveValue("");
 await editor.getByLabel("Kesim EN (mm)",{exact:true}).fill("3344");
 await editor.getByLabel("Kesim BOY (mm)",{exact:true}).fill("852");
 await editor.getByLabel("Kesim ADET",{exact:true}).fill("6");
 await editor.getByLabel(/Ölçü kaynağı/).fill("SENTETİK imalat fişi");
 await editor.getByRole("button",{name:/Bu ölçüleri doğrula/}).click();
 await expect(editor.getByText("✓ Gerçek ölçüler doğrulandı.")).toBeVisible();
 const [finalPdf]=await Promise.all([page.waitForEvent("download"),editor.getByRole("button",{name:"PDF indir",exact:true}).click()]);
 expect((await fs.readFile((await finalPdf.path())!)).subarray(0,4).toString()).toBe("%PDF");
 expect(finalPdf.suggestedFilename()).not.toMatch(/ON_KONTROL/i);
 await expect(editor.getByText("Taslak kaydedildi · borç henüz oluşmadı")).toBeVisible();
 await editor.getByRole("button",{name:"WhatsApp’ta PDF paylaş"}).click();
 await expect.poll(()=>page.evaluate(()=>((window as any).__shareQa.files as any[]).map(f=>f.magic))).toEqual(["%PDF"]);
 await editor.getByLabel("En (mm)",{exact:true}).filter({visible:true}).fill("3345");
 await expect(editor.getByRole("button",{name:/WhatsApp/})).toHaveCount(0);
 await expect(editor.getByText("Tahmini ölçü · Kesim için kullanılmaz.")).toBeVisible();
});

test("new Winnice field reference: reversed glass, independent draft optimization and internal PDF",async({page})=>{
  await mockNativeFileShare(page);await seed(page);await page.setViewportSize({width:390,height:844});
  await page.goto("/#/member/studio");
  await page.locator("#quote-field-customerName").fill("SENTETIK REFERANS");
  await page.getByRole("button",{name:"Müşteriyi kaydet ve seç",exact:true}).click();
  await goQuoteStep(page,2);
  await page.getByLabel("1. cam rengi",{exact:true}).selectOption("Füme");await page.getByLabel("2. cam rengi",{exact:true}).selectOption("Şeffaf");
  await expect(page.getByLabel("Cam Rengi",{exact:true})).toHaveValue("Füme+Şeffaf");
  await goQuoteStep(page,3);
  await page.locator("#quote-field-widthCm").fill("2800");await page.locator("#quote-field-heightCm").fill("2301");
  await goQuoteStep(page,4);
  const referencePanel=page.getByLabel("Belge ölçü referansı",{exact:true});
  await expect(referencePanel.getByText(/3000 × 2500, 3250 × 2200/)).not.toBeVisible();
  await referencePanel.getByText("Belge referansı (isteğe bağlı)",{exact:true}).click();
  await referencePanel.getByText("ⓘ Örnek ölçüler ve referans bilgisi",{exact:true}).click();
  await expect(referencePanel.getByText(/3000 × 2500, 3250 × 2200/)).toBeVisible();
  await referencePanel.getByText("ⓘ Örnek ölçüler ve referans bilgisi",{exact:true}).click();
  await page.getByLabel(/Aynı yapılandırmayı kontrol ettim/).check();
  await expect(page.getByLabel("Tahmini cam ölçüsü ve hesaplama")).toContainText("2644 × 686 mm");
  await goQuoteStep(page,5);await costDetails(page);
  const panel=page.getByLabel("Referanslı malzeme ve kesim planı",{exact:true});
  await expect(panel).toContainText("15 boy");await expect(panel).toContainText("387 mm");await expect(panel).toContainText("51.729 mm");
  await panel.getByText(/PDF malzemelerini seç/).click();
  await panel.getByLabel(/153-15-03-04/).uncheck();
  for(const button of ["Malzeme listesi PDF hazırla","Alüminyum alım planı PDF hazırla","Kesim optimizasyonu PDF hazırla"]){
    await panel.getByRole("button",{name:button,exact:true}).click();
    const ready=panel.getByLabel("Hazır referans PDF");await expect(ready).toBeVisible();
    await expect(panel.getByRole("button",{name:button,exact:true})).toBeEnabled();
    await ready.getByRole("button",{name:"WhatsApp’ta PDF paylaş"}).click();
    const [download]=await Promise.all([page.waitForEvent("download"),ready.getByRole("button",{name:"PDF İndir",exact:true}).click()]);
    const bytes=await fs.readFile((await download.path())!);expect(bytes.subarray(0,4).toString()).toBe("%PDF");expect(bytes.toString("latin1")).toContain("/MediaBox [0 0 595.28 841.89]");
  }
  await panel.getByText("İç maliyet analizi · isteğe bağlı",{exact:true}).click();
  await expect(panel.getByRole("button",{name:"İç maliyet analizi PDF hazırla"})).toBeDisabled();
  for(const [label,value] of [["Cam / m²", "1625"],["Alüminyum / kg","366.74"],["Aksesuar + motor toplamı","6733.90"],["İşçilik + yol toplamı","300"],["Diğer gider toplamı","0"]])await panel.getByLabel(label+" (₺, KDV hariç)",{exact:true}).fill(value);
  await expect(panel.getByLabel("Maliyet analizi sonucu")).toContainText("Kâr oranı");
  await panel.getByRole("button",{name:"İç maliyet analizi PDF hazırla"}).click();
  await expect(panel.getByLabel("Hazır referans PDF")).toContainText("İç maliyet analizi PDF hazır");
  const internal=panel.getByLabel("Hazır referans PDF");
  await expect(internal.getByRole("button",{name:"WhatsApp’ta PDF paylaş"})).toHaveCount(0);
  await expect(internal.getByRole("link",{name:/WhatsApp/})).toHaveCount(0);
  await expect(internal.getByLabel("Tablette PDF gönderme")).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>((window as any).__shareQa.files as any[]).map(f=>f.magic))).toEqual(["%PDF","%PDF","%PDF"]);
  const [cost]=await Promise.all([page.waitForEvent("download"),panel.getByLabel("Hazır referans PDF").getByRole("button",{name:"PDF İndir",exact:true}).click()]);
  const pdf=await fs.readFile((await cost.path())!);expect(pdf.subarray(0,4).toString()).toBe("%PDF");
  await expect(internal.getByRole("link",{name:/WhatsApp/})).toHaveCount(0);
  await expect(internal.getByText(/Firma içi PDF indirmesi başlatıldı/)).toBeVisible();
  await panel.getByRole("button",{name:"Malzeme maliyetine aktar"}).click();
  await expect(page.getByLabel("Doğrulanmış malzeme toplamı, fire dahil (₺)")).toHaveValue(/36[.]?339[.,]27/);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.quotes")||"[]"))).toEqual([]);
  // These preview documents cannot create a real stock, quote or accounting record.
});


async function mockNativeFileShare(page:Page){
  await page.addInitScript(()=>{
    const state={files:[] as Array<{name:string;type:string;magic:string}>,opened:[] as string[]};(window as any).__shareQa=state;
    Object.defineProperty(navigator,"canShare",{configurable:true,value:(d:ShareData)=>Boolean(d.files?.length)});
    Object.defineProperty(navigator,"share",{configurable:true,value:async(d:ShareData)=>{for(const f of d.files||[]){const bytes=await f.slice(0,4).arrayBuffer();state.files.push({name:f.name,type:f.type,magic:String.fromCharCode(...new Uint8Array(bytes))});}}});
    (window as any).open=()=>({opener:null,location:{replace:(url:string)=>state.opened.push(url)}});
  });
}
async function mockDesktopShare(page:Page){
  await page.addInitScript(()=>{
    const state={opened:[] as string[]};(window as any).__shareQa=state;
    Object.defineProperty(navigator,"canShare",{configurable:true,value:()=>false});
    (window as any).open=()=>({opener:null,location:{replace:(url:string)=>state.opened.push(url)}});
  });
}
const qaQuote={id:"q-wa",orderCode:"WA-QA",customerName:"PRIVATE QA",customerPhone:"05550001122",status:"approved",date,projectTitle:"QA",vatIncluded:true,vatRate:20,discountPercent:0,showValidity:true,validityDays:7,terms:"KDV HARİÇ",items:[{...facade(1),facadeName:"QA cephe",holeNote:"",glassReferenceId:"giosafe-3500x2800-3-4+12+4-v1"}]};
test("customer, site and manufacturing share real private files without choosing a recipient automatically",async({page})=>{
 await mockNativeFileShare(page);await seed(page,{"marhlab.tenant.qa.quotes":[qaQuote]});
 await page.goto("/#/member/approved");await page.getByRole("button",{name:"Teklif PDF",exact:true}).first().click();
 await page.getByRole("button",{name:/PDF hazırla/}).click();await page.getByRole("button",{name:"WhatsApp’ta PDF paylaş"}).click();
 await expect.poll(()=>page.evaluate(()=>((window as any).__shareQa.files as any[]).map(f=>f.magic))).toEqual(["%PDF"]);
 await page.getByRole("tab",{name:"Usta / Şantiye (Fiyatsız)"}).click();await page.getByRole("button",{name:/PDF hazırla/}).click();await page.getByRole("button",{name:"WhatsApp’ta PDF paylaş"}).click();
 await expect.poll(()=>page.evaluate(()=>((window as any).__shareQa.files as any[]).map(f=>f.name))).toEqual([expect.stringMatching(/TEKLIF/),expect.stringMatching(/SANTIYE_URETIM/)]);
 expect(await page.evaluate(()=>(window as any).__shareQa.opened)).toEqual([]);
 await page.goto("/#/member/approved");await page.getByText("Proje detayları ve işlemler",{exact:true}).first().click();await page.getByRole("button",{name:/İmalat Formu.*Atölye/}).first().click();
 await page.getByRole("button",{name:"İmalat PDF hazırla"}).click();await page.getByRole("button",{name:"WhatsApp’ta PDF paylaş"}).click();
 await expect.poll(()=>page.evaluate(()=>((window as any).__shareQa.files as any[]).map(f=>f.magic))).toEqual(["%PDF","%PDF","%PDF"]);
 await expect(page.getByRole("button",{name:"PDF İndir",exact:true})).toBeVisible();
});
test("tablet/desktop without file sharing downloads PDF without a bare WhatsApp message",async({page})=>{
 await page.setViewportSize({width:820,height:1180});
 await mockDesktopShare(page);await seed(page,{"marhlab.tenant.qa.quotes":[qaQuote]});await page.goto("/#/member/approved");await page.getByRole("button",{name:"Teklif PDF",exact:true}).first().click();
 await page.getByRole("button",{name:/PDF hazırla/}).click();
 await expect(page.getByRole("button",{name:"WhatsApp’ta PDF paylaş"})).toHaveCount(0);
 await expect(page.getByRole("link",{name:/WhatsApp Web’i aç/})).toHaveCount(0);
 const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"PDF İndir",exact:true}).click()]);
 expect((await fs.readFile((await download.path())!)).subarray(0,4).toString()).toBe("%PDF");
 expect(await page.evaluate(()=>(window as any).__shareQa.opened)).toEqual([]);
 const link=page.getByRole("link",{name:/WhatsApp Web’i aç/});await expect(link).toBeVisible();
 const href=await link.getAttribute("href");expect(new URL(href!).search).toBe("");expect(decodeURIComponent(href!)).not.toMatch(/PRIVATE QA|05550001122|WA-QA|₺/);
});
test("finance ledger report and receipt are real downloadable PDFs with share action",async({page})=>{
 await mockNativeFileShare(page);await seed(page,{"marhlab.tenant.qa.quotes":[qaQuote],"marhlab.tenant.qa.finance":[{id:"receipt-wa",kind:"income",date:today,amount:5000,quoteId:qaQuote.id,quoteCode:qaQuote.orderCode,customerName:qaQuote.customerName,documentType:"makbuz",documentNo:"QA-MKB",description:"Sentetik tahsilat",paymentMethod:"Nakit"}]});
 await page.goto("/#/member/accounting");await page.locator(".fx-module-groups").getByRole("button",{name:"Kasa ve işlemler",exact:true}).click();
 await page.getByRole("button",{name:"Tahsilat makbuzu PDF paylaş"}).click();let dialog=page.getByRole("dialog",{name:"Muhasebe PDF paylaşımı"});await dialog.getByRole("button",{name:"WhatsApp’ta PDF paylaş"}).click();await expect.poll(()=>page.evaluate(()=>((window as any).__shareQa.files as any[]).map(f=>f.magic))).toEqual(["%PDF"]);
 await dialog.getByRole("button",{name:"PDF paylaşımını kapat"}).click();await page.getByRole("button",{name:"Dışa aktar",exact:true}).first().click();await page.getByRole("button",{name:/PDF \/ WhatsApp/}).click();dialog=page.getByRole("dialog",{name:"Muhasebe PDF paylaşımı"});
 const [download]=await Promise.all([page.waitForEvent("download"),dialog.getByRole("button",{name:"PDF İndir",exact:true}).click()]);const bytes=await fs.readFile((await download.path())!);expect(bytes.toString("latin1")).toContain("/MediaBox [0 0 841.89 595.28]");
 await dialog.getByRole("button",{name:"WhatsApp’ta PDF paylaş"}).click();await expect.poll(()=>page.evaluate(()=>((window as any).__shareQa.files as any[]).map(f=>f.magic))).toEqual(["%PDF","%PDF"]);
});

test("mobile glass review guides user to the first missing row, opens details, flags missing fields and price",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await seed(page,{"marhlab.tenant.qa.glass-orders":[{id:"review-ux",orderCode:"CAMUX001",customerName:"SENTETIK",orderStatus:"draft",lines:[
    {id:"ux1",widthMm:3094,heightMm:752,quantity:6,glassColor:"Şeffaf+Füme",glassFeature:"4+12+4 Isıcam Temper+Rodaj",note:"Üst ve orta",holeNote:"",measureSource:"estimate"},
    {id:"ux2",widthMm:3100,heightMm:754,quantity:3,glassColor:"Şeffaf+Füme",glassFeature:"4+12+4 Isıcam Temper+Rodaj",note:"Alt",holeNote:"",measureSource:"estimate"}
  ]}]});
  await page.goto("/#/member/glass");
  await page.getByText("CAMUX001",{exact:true}).click();
  const editor=page.locator("#glass-order-editor"), info=editor.getByText("ⓘ Ölçü doğrulama bilgisi",{exact:true});
  await expect(editor.locator("#glass-exact-measures")).not.toHaveAttribute("open","");
  await editor.locator("#glass-exact-measures > summary").click();
  await expect(info.locator("..")).not.toHaveAttribute("open","");
  await expect(editor.getByText(/Genel tahmin, üreticiye ait/)).not.toBeVisible();
  await info.click();await expect(editor.getByText(/Genel tahmin, üreticiye ait/)).toBeVisible();await info.click();
  const finalShare=editor.getByRole("button",{name:/WhatsApp/});
  await expect(finalShare).toHaveCount(0);
  await editor.getByRole("button",{name:"Eksik ölçüyü göster"}).click();
  const r1=editor.locator("#glass-review-row-0"),r2=editor.locator("#glass-review-row-1");
  await expect(r1).toHaveAttribute("data-invalid","true");
  await expect(r1.locator("[data-glass-row-review]")).toHaveAttribute("open","");
  await expect(r1.getByLabel("Kesim EN (mm)",{exact:true})).toBeVisible();
  const field=r1.getByLabel("Kesim EN (mm)",{exact:true});
  expect((await field.boundingBox())!.width).toBeGreaterThan(100);
  expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await r1.getByRole("button",{name:"Bu ölçüleri doğrula"}).click();
  await expect(field).toHaveAttribute("aria-invalid","true");await expect(field).toBeFocused();
  await field.fill("3094");await expect(field).toHaveAttribute("aria-invalid","false");
  await r1.getByRole("button",{name:"Üstteki ölçüleri otomatik doldur"}).click();
  await expect(r1.getByLabel("Kesim BOY (mm)",{exact:true})).toHaveValue("752");
  await expect(r1.getByLabel("Kesim ADET",{exact:true})).toHaveValue("6");
  await expect(r1.getByLabel(/Ölçü kaynağı/)).toHaveValue("");
  await expect(r1.getByText("Tahmini / doğrulanmadı",{exact:true})).toBeVisible();
  await expect(finalShare).toHaveCount(0);
  await r1.getByLabel(/Ölçü kaynağı/).fill("İzole QA teknik belge");
  await r1.getByRole("button",{name:"Bu ölçüleri doğrula"}).click();
  await expect(r1).toHaveAttribute("data-verified","true");
  await expect(finalShare).toHaveCount(0);
  await editor.getByRole("button",{name:"Eksik ölçüyü göster"}).click();
  await expect(r2.locator("[data-glass-row-review]")).toHaveAttribute("open","");
  await expect(r2).toHaveAttribute("data-invalid","true");
  await r2.getByLabel("Kesim EN (mm)",{exact:true}).fill("3100");
  await r2.getByLabel("Kesim BOY (mm)",{exact:true}).fill("754");
  await r2.getByLabel("Kesim ADET",{exact:true}).fill("3");
  await r2.getByLabel(/Ölçü kaynağı/).fill("İzole QA teknik belge");
  await r2.getByRole("button",{name:"Bu ölçüleri doğrula"}).click();
  await expect(r2).toHaveAttribute("data-verified","true");
  await expect(finalShare).toBeVisible();
  await editor.getByRole("button",{name:/Cam siparişi verildi · Fiyat gerekli/}).click();
  const price=editor.locator("#glass-unit-price");
  await expect(price).toHaveAttribute("aria-invalid","true");await expect(price).toBeFocused();
  await expect(editor.getByText("Gerçek m² fiyatı gerekli.")).toBeVisible();
  await price.fill("1950");await expect(price).toHaveAttribute("aria-invalid","false");
  await expect(editor.getByText("Taslak kaydedildi · borç henüz oluşmadı")).toBeVisible();
  // No order committed, no actual supplier or account touched.
});

test("glass calculation disclosures stay closed in linked order; drawing, totals and safety remain visible",async({page})=>{
  const source={...qaQuote,id:"q-guide",orderCode:"QA-GUIDE",items:[
    {...facade(1),facadeName:"Salon Balkonu",widthCm:325,heightCm:250,quantity:3,angleDeg:0,holeNote:""},
    {...facade(2),facadeName:"Genel tahmin",seriesId:"generic",widthCm:120,heightCm:200,quantity:1,angleDeg:90,holeNote:""},
    {...qaQuote.items[0],facadeName:"Belge örneği",angleDeg:0},
  ]};
  await seed(page,{"marhlab.tenant.qa.quotes":[source],"marhlab.tenant.qa.glass-orders":[{id:"guide-order",orderCode:"CAM-GUIDE",customerName:"SENTETIK",quoteId:source.id,quoteCode:source.orderCode,orderStatus:"draft",lines:[{id:"guide-line",widthMm:3094,heightMm:752,quantity:6,glassColor:"Şeffaf+Füme",glassFeature:"4+12+4 Isıcam Temper+Rodaj",note:"QA",holeNote:"",measureSource:"estimate"}]}]});
  await page.goto("/#/member/glass");await page.getByText("CAM-GUIDE",{exact:true}).click();
  const guide=page.getByRole("region",{name:"Tahmini cam ölçüsü ve hesaplama"});
  await expect(guide).not.toBeVisible();
  await page.getByText("Ölçü hesabı ve çizim",{exact:true}).click();
  await expect(guide).toBeVisible();
  const method=guide.getByText("ⓘ Hesaplama yöntemi",{exact:true});
  const calibrated=guide.locator("article").nth(0);
  const generic=guide.locator("article").nth(1);
  const exact=guide.locator("article").nth(2);
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:900});
    await expect(guide.getByText("TAHMİNİ · ÜRETİM ÖLÇÜSÜ DEĞİL",{exact:true})).toBeVisible();
    await expect(calibrated.getByRole("img")).toBeVisible();
    await expect(calibrated.getByText("Toplam 9 cam · 20,97 m²",{exact:true})).toBeVisible();
    await expect(calibrated.getByText("Tahmini ölçü · üretici/usta teyidi zorunlu.",{exact:true})).toBeVisible();
    await expect(guide.getByText(/Teklifte girilen ölçü mm/)).not.toBeVisible();
    await expect(calibrated.getByText("Örneklerden çıkarılan tahmini en farkı:",{exact:true})).not.toBeVisible();
    const deduction=calibrated.getByText("ⓘ Ölçü düşümü ve hesaplama detayı",{exact:true});
    await method.click();await expect(guide.getByText(/Teklifte girilen ölçü mm/)).toBeVisible();
    await method.click();await expect(guide.getByText(/Teklifte girilen ölçü mm/)).not.toBeVisible();
    await deduction.focus();await deduction.press("Enter");
    await expect(calibrated.getByText("Örneklerden çıkarılan tahmini en farkı:",{exact:true})).toBeVisible();
    await deduction.press("Space");
    await expect(calibrated.getByText("Örneklerden çıkarılan tahmini en farkı:",{exact:true})).not.toBeVisible();
    await expect(generic.getByText(/Köşe açısı 90°/)).toBeVisible();
    await expect(generic.getByText("Cam eni:",{exact:true})).not.toBeVisible();
    await generic.getByText("ⓘ Ölçü düşümü ve hesaplama detayı",{exact:true}).click();
    await expect(generic.getByText("Cam eni:",{exact:true})).toBeVisible();
    await generic.getByText("ⓘ Ölçü düşümü ve hesaplama detayı",{exact:true}).click();
    await expect(exact.getByText("Belge referansı · üretim öncesi onay gerekir.",{exact:true})).toBeVisible();
    await expect(exact.getByText(/Bu ölçüler aynı ebatlı belgeden/)).not.toBeVisible();
    await exact.getByText("ⓘ Kaynak ve kapsam",{exact:true}).click();
    await expect(exact.getByText(/Bu ölçüler aynı ebatlı belgeden/)).toBeVisible();
    await exact.getByText("ⓘ Kaynak ve kapsam",{exact:true}).click();
    await expect(page.locator("#glass-order-editor").getByRole("button",{name:/WhatsApp/})).toHaveCount(0);
    expect(await guide.evaluate(el=>el.scrollWidth <= el.clientWidth+2)).toBeTruthy();
  }
});

test("linked quote draft dimensions can fill all empty review fields without pretending they are verified",async({page})=>{
  const source={...qaQuote,id:"q-prefill",orderCode:"QA-PREFILL",items:[{...facade(1),facadeName:"Salon Balkonu",widthCm:325,heightCm:250,quantity:3,angleDeg:0,holeNote:""}]};
  await seed(page,{"marhlab.tenant.qa.quotes":[source],"marhlab.tenant.qa.glass-orders":[{id:"prefill-order",orderCode:"CAM-PREFILL",customerName:"SENTETIK",quoteId:source.id,quoteCode:source.orderCode,orderStatus:"draft",unitPriceOverride:1950,lines:[
    {id:"fill1",widthMm:3094,heightMm:752,quantity:6,glassColor:"Şeffaf+Füme",glassFeature:"4+12+4 Isıcam Temper+Rodaj",note:"Üst ve orta",holeNote:"",measureSource:"estimate"},
    {id:"fill2",widthMm:3100,heightMm:754,quantity:3,glassColor:"Şeffaf+Füme",glassFeature:"4+12+4 Isıcam Temper+Rodaj",note:"Alt",holeNote:"",measureSource:"estimate"}
  ]}]});
  await page.goto("/#/member/glass");await page.getByText("CAM-PREFILL",{exact:true}).click();
  const editor=page.locator("#glass-order-editor"),r1=editor.locator("#glass-review-row-0"),r2=editor.locator("#glass-review-row-1");
  const finalShare=editor.getByRole("button",{name:/WhatsApp/});
  await editor.locator("#glass-exact-measures > summary").click();
  await r1.getByText("Ölçüleri kontrol et / doğrula",{exact:true}).click();
  await r1.getByLabel("Kesim EN (mm)",{exact:true}).fill("3095");
  await editor.getByRole("button",{name:"Tüm boş ölçü alanlarını otomatik doldur"}).click();
  await expect(r1.getByLabel("Kesim EN (mm)",{exact:true})).toHaveValue("3095");
  await expect(r1.getByLabel("Kesim BOY (mm)",{exact:true})).toHaveValue("752");
  await expect(r1.getByLabel("Kesim ADET",{exact:true})).toHaveValue("6");
  await r2.getByText("Ölçüleri kontrol et / doğrula",{exact:true}).click();
  await expect(r2.getByLabel("Kesim EN (mm)",{exact:true})).toHaveValue("3100");
  await expect(r2.getByLabel("Kesim BOY (mm)",{exact:true})).toHaveValue("754");
  await expect(r2.getByLabel("Kesim ADET",{exact:true})).toHaveValue("3");
  await expect(r2.getByLabel(/Ölçü kaynağı/)).toHaveValue("");
  await expect(editor.getByText("0/2 satır doğrulandı",{exact:true})).toBeVisible();
  await expect(finalShare).toHaveCount(0);
  const persisted=await page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.glass-orders")!).find((x:any)=>x.id==="prefill-order"));
  expect(persisted.lines.map((l:any)=>[l.widthMm,l.measureSource,l.measureReview])).toEqual([[3094,"estimate",undefined],[3100,"estimate",undefined]]);
  await r1.getByRole("button",{name:"Bu ölçüleri doğrula"}).click();
  await expect(r1.getByLabel(/Ölçü kaynağı/)).toHaveAttribute("aria-invalid","true");
  await r1.getByLabel(/Ölçü kaynağı/).fill("QA gerçek teknik ölçüm");
  await r1.getByRole("button",{name:"Bu ölçüleri doğrula"}).click();
  await expect(r1).toHaveAttribute("data-verified","true");
  await expect(finalShare).toHaveCount(0);
  await r2.getByLabel(/Ölçü kaynağı/).fill("QA gerçek teknik ölçüm");
  await r2.getByRole("button",{name:"Bu ölçüleri doğrula"}).click();
  await expect(finalShare).toBeVisible();
  await expect(editor.getByText("Taslak kaydedildi · borç henüz oluşmadı")).toBeVisible();
  await expect(editor.getByRole("button",{name:"Tüm boş ölçü alanlarını otomatik doldur"})).toHaveCount(0);
});

test("Winnice-style studio requires a customer, uses searchable archive, and shows pricing without opening cost details",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await seed(page,{"marhlab.tenant.qa.customers":[
    {id:"c1",name:"QA Mevcut",phone:"05551112233",addresses:["QA adres"],address:"QA adres"},
    {id:"c2",name:"QA Diğer",phone:"05554445566",addresses:[]}
  ]});
  await page.goto("/#/member/studio");
  const customer=page.getByRole("region",{name:"Müşteri seçimi"});
  const pricing=page.getByRole("region",{name:"Satış fiyatı ve kâr seçimi"});
  await expect(customer).toBeVisible();
  await page.getByRole("button",{name:/2 Proje/}).click();
  await expect(customer.getByText("Önce kayıtlı bir müşteri seçin veya yeni müşteriyi kaydedin.")).toBeVisible();
  await expect(page.getByRole("region",{name:"Ölçüler"})).not.toBeVisible();
  await customer.getByLabel("Müşteri ara",{exact:true}).fill("1112233");
  await expect(customer.getByRole("button",{name:/QA Diğer/})).toHaveCount(0);
  await customer.getByRole("button",{name:/QA Mevcut/}).click();
  await expect(customer.getByText("✓ Seçilen müşteri",{exact:true})).toBeVisible();
  await expect(customer.locator("#quote-field-customerName")).toHaveValue("QA Mevcut");
  await goQuoteStep(page,3);
  await page.locator("#quote-field-widthCm").fill("3500");await page.locator("#quote-field-heightCm").fill("2800");
  await goQuoteStep(page,5);
  const cost=page.locator("summary").filter({hasText:"İç maliyet, ekip ve kâr analizi"});
  await expect(pricing).toBeVisible();await expect(cost.locator("..")).not.toHaveAttribute("open","");
  await expect(pricing.getByRole("button",{name:"Birim fiyat",exact:true})).toHaveAttribute("aria-pressed","true");
  await expect(pricing.getByLabel("m² satış fiyatı (₺)",{exact:true})).toBeVisible();
  await pricing.getByLabel("m² satış fiyatı (₺)",{exact:true}).fill("20000");
  await expect(page.getByLabel("Teklif kâr tahmini")).toContainText("196.000");
  await pricing.getByRole("button",{name:"Hedef kâr (₺)",exact:true}).click();
  await pricing.getByLabel("Hedef tahmini kâr ₺").fill("25000");
  await pricing.getByRole("button",{name:"Hedefi Fiyata Uygula"}).click();
  await expect(page.getByLabel("Teklif kâr tahmini")).toContainText("25.000");
  await expect(cost.locator("..")).not.toHaveAttribute("open","");
  for(const width of [390,768,820,1024,1440]){
    await page.setViewportSize({width,height:900});
    const button=pricing.getByRole("button",{name:"Hedef kâr (₺)",exact:true});
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await pricing.evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBeTruthy();
  }
  await goQuoteStep(page,0);
  await customer.getByRole("button",{name:"Müşteriyi değiştir",exact:true}).click();
  await customer.getByRole("button",{name:"+ Yeni müşteri",exact:true}).click();
  await customer.locator("#quote-field-customerName").fill("QA Mevcut");
  await customer.getByRole("button",{name:"Müşteriyi kaydet ve seç",exact:true}).click();
  await expect(customer.getByRole("alert")).toContainText("Bu isim kayıtlı");
  await customer.locator("#quote-field-customerName").fill("QA Yeni");
  await customer.locator("#quote-field-customerPhone").fill("05557778899");
  await customer.getByRole("button",{name:"Müşteriyi kaydet ve seç",exact:true}).click();
  await expect(customer.getByText("✓ Seçilen müşteri",{exact:true})).toBeVisible();
  await expect(customer.locator("#quote-field-customerName")).toHaveValue("QA Yeni");
  const records=await page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.customers")!));
  expect(records.map((c:any)=>c.name).sort()).toEqual(["QA Diğer","QA Mevcut","QA Yeni"].sort());
  await goQuoteStep(page,3);
  await expect(page.locator("#quote-field-widthCm")).toHaveValue("3500");
  await page.getByRole("button",{name:"Ölçü ekle",exact:true}).click();
  await page.locator("#quote-field-widthCm").fill("2000");await page.locator("#quote-field-heightCm").fill("2000");
  await page.getByRole("button",{name:"Ölçü ekle",exact:true}).click();
  await goQuoteStep(page,5);
  await pricing.getByRole("button",{name:"Birim fiyat",exact:true}).click();
  const rates=pricing.getByLabel(/m² satış fiyatı \(₺\)/);
  await expect(rates).toHaveCount(2);
  await rates.nth(0).fill("10000");await rates.nth(1).fill("20000");
  await expect(page.getByLabel("Teklif kâr tahmini")).toContainText("178.000");
  await expect(page.getByLabel("Teklif kâr tahmini")).toContainText("Hesaplanamadı");
  await page.getByLabel("Yalnız satış fiyatıyla ilerle (maliyet ve kâr kaydedilmez)",{exact:true}).check();
  await page.getByRole("button",{name:"Teklifi Kaydet",exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.quotes")||"[]").find((q:any)=>q.customerName==="QA Yeni")?.items?.map((i:any)=>i.unitPrice))).toEqual([10000,20000]);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.quotes")||"[]").find((q:any)=>q.customerName==="QA Yeni")?.costEstimate)).toBeNull();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.quotes")||"[]").find((q:any)=>q.customerName==="QA Yeni")?.pricingPolicy)).toBe("decimal-v1");
  const finalCustomers=await page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.customers")!));
  expect(finalCustomers.filter((c:any)=>c.name==="QA Yeni")).toHaveLength(1);
});

test("Cam PDF customer and project selection fills estimates and downloads once without debt or share",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await mockNativeFileShare(page);
  const source={...qaQuote,id:"glass-pdf-q",orderCode:"GLASS-PDF-QA",customerName:"SENTETIK CAM",projectTitle:"QA Balkon",items:qaQuote.items.map(item=>({...item,angleDeg:0}))};
  await seed(page,{"marhlab.tenant.qa.quotes":[source],"marhlab.tenant.qa.customers":[{id:"glass-pdf-c",name:"SENTETIK CAM"}]});
  await page.goto("/#/member/glass");
  await page.getByRole("button",{name:"Yeni cam siparişi"}).click();
  const editor=page.locator("#glass-order-editor");
  await editor.getByRole("combobox",{name:"Müşteri",exact:true}).selectOption("glass-pdf-c");
  await editor.getByRole("combobox",{name:"Proje / teklif",exact:true}).selectOption(source.id);
  expect(Number(await editor.getByLabel("En (mm)",{exact:true}).filter({visible:true}).first().inputValue())).toBeGreaterThan(0);
  await expect(editor.locator("#glass-exact-measures")).not.toHaveAttribute("open","");
  await expect(editor.getByRole("button",{name:/WhatsApp/})).toHaveCount(0);
  const [pdf]=await Promise.all([page.waitForEvent("download"),editor.getByRole("button",{name:"Tahmini PDF indir"}).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^ON_KONTROL_/);
  expect((await fs.readFile((await pdf.path())!)).subarray(0,4).toString()).toBe("%PDF");
  const data=await page.evaluate(()=>({orders:JSON.parse(localStorage.getItem("marhlab.tenant.qa.glass-orders")||"[]"),finance:JSON.parse(localStorage.getItem("marhlab.tenant.qa.finance")||"[]"),shared:(window as any).__shareQa.files}));
  expect(data.orders).toHaveLength(1);expect(data.orders[0].orderStatus).toBe("draft");
  expect(data.orders[0].lines.every((line:any)=>!line.measureReview)).toBeTruthy();
  expect(data.finance).toEqual([]);expect(data.shared).toEqual([]);
});

test("tablet guided quote wizard shows one stage at a time and preserves the selected project",async({page})=>{
  await page.setViewportSize({width:820,height:1180});
  await seed(page,{"marhlab.tenant.qa.customers":[{id:"cam-qa",name:"Tablet QA",phone:"05551112233",addresses:[]}]});
  await page.goto("/#/member/studio");
  const nav=page.getByRole("navigation",{name:"Teklif adımları"});
  const steps=nav.getByRole("button");
  const checkStep=async(index:number)=>{
    await expect(steps.nth(index)).toHaveAttribute("aria-current","step");
    for(let i=0;i<6;i++){
      const section=page.locator("#studio-step-"+i);
      if(i===index)await expect(section).toBeVisible();else await expect(section).not.toBeVisible();
    }
    await expect(page.locator("#studio-live-preview")).not.toBeVisible();
    expect(await page.locator("#quote-field-form").evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBeTruthy();
    if(index<5)expect((await page.getByRole("button",{name:"İleri",exact:true}).boundingBox())!.height).toBeGreaterThanOrEqual(48);
  };
  await checkStep(0);await page.getByRole("button",{name:/Tablet QA/}).click();
  await goQuoteStep(page,1);await checkStep(1);
  await expect(page.getByLabel("Proje Adı",{exact:true})).toHaveValue("");
  await page.getByRole("button",{name:"İleri",exact:true}).click();
  await expect(steps.nth(1)).toHaveAttribute("aria-current","step");
  await expect(page.getByLabel("Proje Adı",{exact:true})).toHaveAttribute("aria-invalid","true");
  await page.getByLabel("Proje Adı",{exact:true}).fill("Reyyan Tablet Projesi");
  await goQuoteStep(page,2);await checkStep(2);
  const motor=page.getByRole("switch",{name:"Motorlu / Kumandalı Sistem",exact:true});
  const motorBox=(await motor.boundingBox())!;
  expect(motorBox.width).toBeGreaterThanOrEqual(44);expect(motorBox.height).toBeLessThanOrEqual(30);
  expect(await motor.evaluate(el=>el.closest("label")?.getBoundingClientRect().height||0)).toBeGreaterThanOrEqual(44);
  await motor.click();await expect(motor).toHaveAttribute("aria-checked","false");await motor.click();await expect(motor).toHaveAttribute("aria-checked","true");
  await page.getByLabel("Sistem / Profil Serisi").selectOption("alya-katlanir");
  await page.getByLabel("Sistem / Profil Serisi").selectOption("giosafe-giyotin");
  await goQuoteStep(page,3);await checkStep(3);
  await page.locator("#quote-field-widthCm").fill("2800");await page.locator("#quote-field-heightCm").fill("2301");
  await goQuoteStep(page,4);await checkStep(4);
  await expect(page.getByLabel("Tahmini cam ölçüsü ve hesaplama")).toBeVisible();
  await expect(page.getByText("ⓘ Örnek ölçüler ve referans bilgisi",{exact:true})).not.toBeVisible();
  await page.setViewportSize({width:1180,height:820});
  await goQuoteStep(page,5);await checkStep(5);
  await expect(page.getByText("Kâr oranı (maliyete göre)",{exact:true})).toBeVisible();
  await expect(page.getByText("Kâr marjı (satışa göre)",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"PDF oluştur",exact:true})).toBeVisible();
  await page.getByRole("button",{name:/Perakende %/}).click();
  await expect(page.getByLabel("m² satış fiyatı (₺)",{exact:true})).not.toHaveValue("0");
  const calculator=page.getByLabel("Gio-Safe tahmini tüketim maliyeti",{exact:true});
  await calculator.getByText("Gio-Safe malzeme maliyetini hesapla · tahmin",{exact:true}).click();
  await calculator.getByRole("button",{name:"Belgedeki fiyatları doldur",exact:true}).click();
  await expect(calculator.getByLabel("Motor ve aksesuar · tüm proje (₺, KDV hariç)",{exact:true})).toHaveValue("");
  await expect(calculator.getByRole("button",{name:"Malzeme maliyetine aktar"})).toBeDisabled();
  await calculator.getByLabel("Motor ve aksesuar · tüm proje (₺, KDV hariç)",{exact:true}).fill("6733,90");
  await expect(calculator.getByLabel("Tahmini net malzeme sonucu")).toContainText("36.339,27");
  await calculator.getByRole("button",{name:"Malzeme maliyetine aktar"}).click();
  await expect(page.getByLabel("Doğrulanmış malzeme toplamı, fire dahil (₺)")).toHaveValue(/36[.]?339[.,]27/);
  await calculator.getByText("Gio-Safe malzeme maliyetini hesapla · tahmin",{exact:true}).click();
  await page.getByLabel("Doğrulanmış malzeme toplamı, fire dahil (₺)").fill("36000");
  await page.getByRole("button",{name:"Kâr oranı (%)",exact:true}).click();
  await page.getByLabel("Hedef kâr oranı (%)",{exact:true}).fill("55");
  await page.getByRole("button",{name:"Hedefi Fiyata Uygula",exact:true}).click();
  await expect(page.getByLabel("Teklif kâr tahmini")).toContainText("%55,0");
  await page.screenshot({path:"/tmp/cametrik-wizard-tablet-price.png"});
  await page.getByRole("button",{name:"Teklifi Kaydet",exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.quotes")||"[]").find((q:any)=>q.customerName==="Tablet QA")?.projectTitle)).toEqual("Reyyan Tablet Projesi");
});

test("fresh project name is blank, unique automatic code and explicit name persist across series changes",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await seed(page,{"marhlab.tenant.qa.quotes":[{...qaQuote,id:"used-first-code",orderCode:"PRJ-797"}],"marhlab.tenant.qa.customers":[{id:"quote-customer",name:"QA Proje",addresses:[]}]});
  await page.goto("/#/member/studio");
  await page.getByRole("button",{name:/QA Proje/}).click();
  await goQuoteStep(page,1);
  const code=page.getByLabel("Sipariş Kodu *",{exact:true});
  const title=page.getByLabel("Proje Adı",{exact:true});
  await expect(code).not.toHaveValue("PRJ-797");
  await expect(title).toHaveValue("");
  await expect(title).toHaveAttribute("aria-required","true");
  await page.getByRole("button",{name:"İleri",exact:true}).click();
  await expect(title).toHaveAttribute("aria-invalid","true");
  await expect(page.getByText("Proje adını girin.",{exact:true}).first()).toBeVisible();
  await code.fill("QA-MANUAL");await title.fill("Benim Projem");
  await goQuoteStep(page,2);
  await page.getByLabel("Sistem / Profil Serisi").selectOption("alya-katlanir");
  await goQuoteStep(page,1);await expect(title).toHaveValue("Benim Projem");await expect(code).toHaveValue("QA-MANUAL");
});

test("3x2 m screenshot uses clearly opted-in cost extrapolation, not automatic legacy tariff",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await seed(page);
  await page.goto("/#/member/studio");
  await page.locator("#quote-field-customerName").fill("QA ARALIK DIŞI");
  await page.getByRole("button",{name:"Müşteriyi kaydet ve seç",exact:true}).click();
  await goQuoteStep(page,3);
  await page.locator("#quote-field-widthCm").fill("3000");
  await page.locator("#quote-field-heightCm").fill("2000");
  await goQuoteStep(page,4);
  const guide=page.getByLabel("Tahmini cam ölçüsü ve hesaplama");
  await expect(guide).toContainText("2844 × 586 mm");
  await expect(guide.getByText(/Gözlenen ölçü aralığı dışında/).first()).toBeVisible();
  await expect(guide.getByText("Hesap detayları",{exact:true})).toBeVisible();
  await expect(guide.getByText(/Üst kanat:/).first()).not.toBeVisible();
  await page.screenshot({path:"/tmp/cametrik-71-drawing-mobile.png"});
  await goQuoteStep(page,5);
  const calc=page.getByLabel("Gio-Safe tahmini tüketim maliyeti",{exact:true});
  await calc.locator("summary").first().click();
  const opt=calc.getByLabel("Aralık dışı maliyet tahminini kullan",{exact:true});
  await expect(opt).toBeVisible();await opt.check();
  await calc.getByRole("button",{name:"Belgedeki fiyatları doldur"}).click();
  await calc.getByLabel("Motor ve aksesuar · tüm proje (₺, KDV hariç)",{exact:true}).fill("6733,90");
  await calc.getByRole("button",{name:"Malzeme maliyetine aktar"}).click();
  await expect(page.getByLabel("Doğrulanmış malzeme toplamı, fire dahil (₺)")).not.toHaveValue("");
  await page.getByRole("button",{name:"Hedef kâr (₺)",exact:true}).click();
  await page.getByLabel("Hedef tahmini kâr ₺").fill("35000");
  await page.getByRole("button",{name:"Hedefi Fiyata Uygula"}).click();
  await expect(page.getByLabel("Teklif kâr tahmini")).toContainText("35.000");
  await page.screenshot({path:"/tmp/cametrik-71-pricing-mobile.png"});
});


test("4000 mm Gio-Safe without catalogue keeps sales but does not invent material margin",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await seed(page);
  await page.goto("/#/member/studio");
  await page.locator("#quote-field-customerName").fill("QA GENIS MALIYET");
  await page.getByRole("button",{name:"Müşteriyi kaydet ve seç",exact:true}).click();
  await goQuoteStep(page,3);
  await page.locator("#quote-field-widthCm").fill("4000");
  await page.locator("#quote-field-heightCm").fill("2700");
  await page.locator("#quote-field-quantity").fill("4");
  await page.getByRole("button",{name:"Ölçü ekle",exact:true}).click();
  await page.locator("#quote-field-widthCm").fill("3250");
  await page.locator("#quote-field-heightCm").fill("2700");
  await page.locator("#quote-field-quantity").fill("2");
  await page.getByRole("button",{name:"Ölçü ekle",exact:true}).click();
  await goQuoteStep(page,5);
  const pricing=page.getByLabel("Satış fiyatı ve kâr seçimi",{exact:true});
  await expect(pricing.getByLabel("Teklif kâr tahmini")).toContainText("60,75 m²");
  await expect(pricing.getByLabel("Teklif kâr tahmini")).toContainText("807.975");
  await expect(pricing.getByLabel("Teklif kâr tahmini")).toContainText("Hesaplanamadı");
  await expect(pricing.getByRole("button",{name:"Hedef kâr (₺)",exact:true})).toBeDisabled();
  await expect(pricing.getByLabel("Gio-Safe malzeme hesabı mevcut değil")).toContainText("4000 × 2700 mm");
  await pricing.getByLabel(/Doğrulanmış malzeme toplamı/).fill("300000");
  await expect(pricing.getByLabel("Teklif kâr tahmini")).not.toContainText("Hesaplanamadı");
  await pricing.getByRole("button",{name:"Otomatik maliyete dön"}).click();
  await expect(pricing.getByLabel("Teklif kâr tahmini")).toContainText("Hesaplanamadı");
  await pricing.getByLabel(/Yalnız satış fiyatıyla ilerle/).check();
  await page.getByRole("button",{name:"Teklifi Kaydet",exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.quotes")||"[]").find((q:any)=>q.customerName==="QA GENIS MALIYET")?.costEstimate)).toBeNull();
});

test("exact decimal pricing in new records and historic rounding in old records agree across the form card and PDF",async({page})=>{
  const item={...facade(2),widthCm:100,heightCm:102.5,quantity:1,unitPrice:10500};
  const old={id:"round-old",orderCode:"ROUND-OLD",customerName:"QA OLD",status:"pending",date,projectTitle:"QA",vatIncluded:true,vatRate:20,discountPercent:0,items:[item]};
  const newer={...old,id:"round-new",orderCode:"ROUND-NEW",customerName:"QA NEW",pricingPolicy:"decimal-v1"};
  await seed(page,{"marhlab.tenant.qa.quotes":[old,newer]});
  await page.goto("/#/member/pending");
  for(const [code,total,net] of [["ROUND-OLD","12.914","10.762"],["ROUND-NEW","12.916","10.763"]]){
    const card=page.locator("article").filter({hasText:code});
    await expect(card.locator(".ml-record-total")).toContainText(total);
    await card.getByRole("button",{name:"Teklif PDF",exact:true}).click();
    await expect(page.locator("#a4-print-root")).toContainText(net);
    await expect(page.locator("#a4-print-root")).toContainText(total);
    await page.goBack();
  }
});

test("new Studio customer PDF resets site mode and exports no internal profit or material cost",async({page})=>{
  await seed(page);await mockNativeFileShare(page);
  await page.setViewportSize({width:390,height:844});
  await page.goto("/#/member/studio");
  await page.locator("#quote-field-customerName").fill("Demo Müşteri 1");
  await page.getByRole("button",{name:"Müşteriyi kaydet ve seç",exact:true}).click();
  await goQuoteStep(page,3);
  await page.locator("#quote-field-widthCm").fill("3500");
  await page.locator("#quote-field-heightCm").fill("2800");
  await goQuoteStep(page,5);await costDetails(page);
  await page.getByLabel(/Doğrulanmış malzeme toplamı/).fill("43210");
  await page.getByLabel("m² satış fiyatı (₺)",{exact:true}).fill("10000");
  await page.getByLabel("m² satış fiyatı (₺)",{exact:true}).press("Tab");
  const open=page.getByRole("button",{name:"PDF oluştur",exact:true});
  await open.click();
  const customer=page.getByRole("tab",{name:"Müşteri (Fiyatlı)"}),site=page.getByRole("tab",{name:"Usta / Şantiye (Fiyatsız)"});
  await expect(customer).toHaveAttribute("aria-selected","true");
  const root=page.locator("#a4-print-root");
  await site.click();
  await expect(site).toHaveAttribute("aria-selected","true");
  await expect(root).not.toContainText(/BİRİM FİYAT/i);
  await customer.click();
  await expect(customer).toHaveAttribute("aria-selected","true");
  await expect(root).toContainText(/BİRİM FİYAT/i);
  await expect(root).not.toContainText(/43[.]210|MALİYET|TAHMİNİ KÂR/i);
  await page.getByRole("button",{name:/PDF hazırla/}).click();
  const download=page.getByRole("button",{name:"PDF İndir",exact:true});
  const [file]=await Promise.all([page.waitForEvent("download"),download.click()]);
  const bytes=await fs.readFile((await file.path())!);
  expect(bytes.subarray(0,4).toString()).toBe("%PDF");
  expect(file.suggestedFilename()).toMatch(/TEKLIF_/);
  const content=exportedPdfText(bytes);
  expect(content).toMatch(/Demo Müşteri 1/i);
  expect(content).toMatch(/98[.]000/);
  expect(content).toMatch(/BİRİM FİYAT/i);
  expect(content).not.toMatch(/43[.]210|MALİYET|TAHMİNİ KÂR/i);
  await site.click();
  await expect(download).toHaveCount(0);
  await expect(page.getByRole("button",{name:"WhatsApp’ta PDF paylaş"})).toHaveCount(0);
  await page.getByRole("button",{name:/PDF hazırla/}).click();
  const [siteFile]=await Promise.all([page.waitForEvent("download"),download.click()]);
  expect(siteFile.suggestedFilename()).toMatch(/SANTIYE_URETIM_/);
  const siteContent=exportedPdfText(await fs.readFile((await siteFile.path())!));
  expect(siteContent).toMatch(/Demo Müşteri 1/i);
  expect(siteContent).not.toMatch(/98[.]000|43[.]210|10[.]000|MALİYET|TAHMİNİ KÂR/);
  await page.getByRole("button",{name:"Teklif PDF’yi kapat"}).click();
  await page.goBack();
  await expect(customer).toHaveAttribute("aria-selected","true");
  await expect(root).toContainText(/BİRİM FİYAT/i);
  await site.click();
  await page.getByRole("button",{name:"Teklif PDF’yi kapat"}).click();
  await open.click();
  await expect(customer).toHaveAttribute("aria-selected","true");
  await expect(root).toContainText(/BİRİM FİYAT/i);
  expect(await page.evaluate(()=>((window as any).__shareQa.files))).toEqual([]);
});
