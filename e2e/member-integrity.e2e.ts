import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs/promises";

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
async function costDetails(page:Page) {
  const summary=page.locator("summary").filter({hasText:"İç maliyet, ekip ve kâr analizi"});
  if(!(await summary.evaluate(el=>(el.parentElement as HTMLDetailsElement).open))) await summary.click();
}

test("invalid tariffs are not saved, material confirmation and target are explicit", async({page})=>{
  await seed(page,{"marhlab.tenant.qa.workshop-settings":{vatRate:20,installLaborPerM2:500,knockdownLaborPerM2:250,scrapRatePct:8}});
  await page.goto("/#/member/settings");
  await page.getByRole("button",{name:"Fiyatlandırma",exact:true}).click();
  const glass=page.getByLabel("Cam m² Fiyatı (₺)",{exact:true});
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
  await page.getByRole("button",{name:/Sistem ve ölçü/}).click();
  await page.locator("#quote-field-widthCm").fill("3500");
  await page.locator("#quote-field-heightCm").fill("2800");
  await page.getByRole("button",{name:/Fiyat ve teklif/}).click(); await costDetails(page);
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
  await page.getByRole("button",{name:/Sistem ve ölçü/}).click();
  await page.locator("#quote-field-widthCm").fill("3600");
  await page.getByRole("button",{name:/Fiyat ve teklif/}).click();await costDetails(page);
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
  const href=await page.getByRole("link",{name:"WhatsApp’ta alıcı seç"}).getAttribute("href");
  expect(new URL(href!).pathname).toBe("/");
  expect(decodeURIComponent(href!)).not.toContain("905550001122");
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
 const confirm=editor.getByLabel(/Yukarıdaki doğrulanmış tüm gerçek/);
 await expect(confirm).toBeDisabled();
 await expect(editor.getByText(/TAHMİNİ \/ DOĞRULANMAMIŞ ÖLÇÜLER/)).toBeVisible();
 await expect(editor.getByRole("button",{name:/Tahmini kontrol PDF indir/})).toBeVisible();
 await editor.getByText("Ölçüleri kontrol et / doğrula",{exact:true}).click();
 await expect(editor.getByLabel("Kesim EN (mm)",{exact:true})).toHaveValue("");
 await editor.getByLabel("Kesim EN (mm)",{exact:true}).fill("3344");
 await editor.getByLabel("Kesim BOY (mm)",{exact:true}).fill("852");
 await editor.getByLabel("Kesim ADET",{exact:true}).fill("6");
 await editor.getByLabel(/Ölçü kaynağı/).fill("SENTETİK imalat fişi");
 await editor.getByRole("button",{name:/Bu ölçüleri doğrula/}).click();
 await expect(confirm).toBeEnabled(); await confirm.check();
 await expect(editor.getByText("✓ Ölçüler bu oturumda onaylandı")).toBeVisible();
 await editor.getByRole("button",{name:"Camcı PDF’sini hazırla"}).click();
 await editor.getByRole("button",{name:"WhatsApp’ta PDF paylaş"}).click();
 await expect.poll(()=>page.evaluate(()=>((window as any).__shareQa.files as any[]).map(f=>f.magic))).toEqual(["%PDF"]);
 await editor.getByLabel("En (mm)",{exact:true}).filter({visible:true}).fill("3345");
 await expect(confirm).toBeDisabled();
 await expect(editor.getByText(/TAHMİNİ \/ DOĞRULANMAMIŞ ÖLÇÜLER/)).toBeVisible();
});

test("new Winnice field reference: reversed glass, independent draft optimization and internal PDF",async({page})=>{
  await mockNativeFileShare(page);await seed(page);await page.setViewportSize({width:390,height:844});
  await page.goto("/#/member/studio");
  await page.locator("#quote-field-customerName").fill("SENTETIK REFERANS");
  await page.getByRole("button",{name:"Müşteriyi kaydet ve seç",exact:true}).click();
  await page.getByRole("button",{name:/Sistem ve ölçü/}).click();
  await page.locator("#quote-field-widthCm").fill("2800");await page.locator("#quote-field-heightCm").fill("2301");
  await page.getByLabel("1. cam rengi",{exact:true}).selectOption("Füme");await page.getByLabel("2. cam rengi",{exact:true}).selectOption("Şeffaf");
  await expect(page.getByLabel("Cam Rengi",{exact:true})).toHaveValue("Füme+Şeffaf");
  const referencePanel=page.getByLabel("Belge ölçü referansı",{exact:true});
  await expect(referencePanel.getByText(/3000 × 2500, 3250 × 2200/)).not.toBeVisible();
  await referencePanel.getByText("ⓘ Örnek ölçüler ve referans bilgisi",{exact:true}).click();
  await expect(referencePanel.getByText(/3000 × 2500, 3250 × 2200/)).toBeVisible();
  await referencePanel.getByText("ⓘ Örnek ölçüler ve referans bilgisi",{exact:true}).click();
  await page.getByLabel(/Aynı yapılandırmayı kontrol ettim/).check();
  await expect(page.getByLabel("Tahmini cam ölçüsü ve hesaplama")).toContainText("2644 × 686 mm");
  await page.getByRole("button",{name:/Fiyat ve teklif/}).click();await costDetails(page);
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
  for(const [label,value] of [["Cam / m²", "1000"],["Alüminyum / kg","300"],["Aksesuar + motor toplamı","100"],["İşçilik + yol toplamı","300"],["Diğer gider toplamı","0"]])await panel.getByLabel(label+" (₺, KDV hariç)",{exact:true}).fill(value);
  await expect(panel.getByLabel("Maliyet analizi sonucu")).toContainText("Kâr oranı");
  await panel.getByRole("button",{name:"İç maliyet analizi PDF hazırla"}).click();
  await expect(panel.getByLabel("Hazır referans PDF")).toContainText("İç maliyet analizi PDF hazır");
  await panel.getByLabel("Hazır referans PDF").getByRole("button",{name:"WhatsApp’ta PDF paylaş"}).click();
  await expect.poll(()=>page.evaluate(()=>((window as any).__shareQa.files as any[]).map(f=>f.magic))).toEqual(["%PDF","%PDF","%PDF","%PDF"]);
  const [cost]=await Promise.all([page.waitForEvent("download"),panel.getByLabel("Hazır referans PDF").getByRole("button",{name:"PDF İndir",exact:true}).click()]);
  const pdf=await fs.readFile((await cost.path())!);expect(pdf.subarray(0,4).toString()).toBe("%PDF");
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
test("desktop WhatsApp choice opens with PDF download only, no personal details in URL",async({page})=>{
 await mockDesktopShare(page);await seed(page,{"marhlab.tenant.qa.quotes":[qaQuote]});await page.goto("/#/member/approved");await page.getByRole("button",{name:"Teklif PDF",exact:true}).first().click();
 await page.getByRole("button",{name:/PDF hazırla/}).click();await expect(page.getByRole("button",{name:"PDF İndir",exact:true})).toBeVisible();
 const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"WhatsApp’ı aç ve PDF indir"}).click()]);
 expect((await fs.readFile((await download.path())!)).subarray(0,4).toString()).toBe("%PDF");const opened=await page.evaluate(()=>(window as any).__shareQa.opened as string[]);expect(opened).toHaveLength(1);expect(new URL(opened[0]).pathname).toBe("/");expect(decodeURIComponent(opened[0])).not.toMatch(/PRIVATE QA|05550001122|WA-QA|₺/);
 const [separate]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"PDF İndir",exact:true}).click()]);expect(separate.suggestedFilename()).toBe(download.suggestedFilename());expect(await page.evaluate(()=>(window as any).__shareQa.opened.length)).toBe(1);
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
  await expect(info.locator("..")).not.toHaveAttribute("open","");
  await expect(editor.getByText(/Genel tahmin, üreticiye ait/)).not.toBeVisible();
  await info.click();await expect(editor.getByText(/Genel tahmin, üreticiye ait/)).toBeVisible();await info.click();
  const confirm=editor.getByLabel(/Yukarıdaki doğrulanmış tüm gerçek/);
  await expect(confirm).toBeDisabled();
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
  await expect(confirm).toBeDisabled();
  await r1.getByLabel(/Ölçü kaynağı/).fill("İzole QA teknik belge");
  await r1.getByRole("button",{name:"Bu ölçüleri doğrula"}).click();
  await expect(r1).toHaveAttribute("data-verified","true");
  await expect(confirm).toBeDisabled();
  await editor.getByRole("button",{name:"Eksik ölçüyü göster"}).click();
  await expect(r2.locator("[data-glass-row-review]")).toHaveAttribute("open","");
  await expect(r2).toHaveAttribute("data-invalid","true");
  await r2.getByLabel("Kesim EN (mm)",{exact:true}).fill("3100");
  await r2.getByLabel("Kesim BOY (mm)",{exact:true}).fill("754");
  await r2.getByLabel("Kesim ADET",{exact:true}).fill("3");
  await r2.getByLabel(/Ölçü kaynağı/).fill("İzole QA teknik belge");
  await r2.getByRole("button",{name:"Bu ölçüleri doğrula"}).click();
  await expect(r2).toHaveAttribute("data-verified","true");
  await editor.getByRole("button",{name:/Tüm satırlar hazır · Onaya git/}).click();
  await expect(confirm).toBeFocused();await confirm.check();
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
    await expect(page.getByLabel(/Yukarıdaki doğrulanmış tüm gerçek/)).toBeDisabled();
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
  const confirm=editor.getByLabel(/Yukarıdaki doğrulanmış tüm gerçek/);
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
  await expect(confirm).toBeDisabled();
  const persisted=await page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.glass-orders")!).find((x:any)=>x.id==="prefill-order"));
  expect(persisted.lines.map((l:any)=>[l.widthMm,l.measureSource,l.measureReview])).toEqual([[3094,"estimate",undefined],[3100,"estimate",undefined]]);
  await r1.getByRole("button",{name:"Bu ölçüleri doğrula"}).click();
  await expect(r1.getByLabel(/Ölçü kaynağı/)).toHaveAttribute("aria-invalid","true");
  await r1.getByLabel(/Ölçü kaynağı/).fill("QA gerçek teknik ölçüm");
  await r1.getByRole("button",{name:"Bu ölçüleri doğrula"}).click();
  await expect(r1).toHaveAttribute("data-verified","true");
  await expect(confirm).toBeDisabled();
  await r2.getByLabel(/Ölçü kaynağı/).fill("QA gerçek teknik ölçüm");
  await r2.getByRole("button",{name:"Bu ölçüleri doğrula"}).click();
  await expect(confirm).toBeEnabled(); await expect(confirm).not.toBeChecked();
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
  await page.getByRole("button",{name:/Sistem ve ölçü/}).click();
  await expect(customer.getByText("Önce kayıtlı bir müşteri seçin veya yeni müşteriyi kaydedin.")).toBeVisible();
  await expect(page.getByRole("region",{name:"Sistem ve ölçü"})).not.toBeVisible();
  await customer.getByLabel("Müşteri ara",{exact:true}).fill("1112233");
  await expect(customer.getByRole("button",{name:/QA Diğer/})).toHaveCount(0);
  await customer.getByRole("button",{name:/QA Mevcut/}).click();
  await expect(customer.getByText("✓ Seçilen müşteri",{exact:true})).toBeVisible();
  await expect(customer.locator("#quote-field-customerName")).toHaveValue("QA Mevcut");
  await page.getByRole("button",{name:/Sistem ve ölçü/}).click();
  await page.locator("#quote-field-widthCm").fill("3500");await page.locator("#quote-field-heightCm").fill("2800");
  await page.getByRole("button",{name:/Fiyat ve teklif/}).click();
  const cost=page.locator("summary").filter({hasText:"İç maliyet, ekip ve kâr analizi"});
  await expect(pricing).toBeVisible();await expect(cost.locator("..")).not.toHaveAttribute("open","");
  await expect(pricing.getByRole("button",{name:"Birim fiyat / Kâr (%)",exact:true})).toHaveAttribute("aria-pressed","true");
  await expect(pricing.getByLabel("m² satış fiyatı (₺)",{exact:true})).toBeVisible();
  await pricing.getByLabel("m² satış fiyatı (₺)",{exact:true}).fill("20000");
  await expect(page.getByLabel("Teklif kâr tahmini")).toContainText("196.000");
  await pricing.getByRole("button",{name:"Hedef kâr (₺)",exact:true}).click();
  await pricing.getByLabel("Hedef tahmini kâr ₺").fill("25000");
  await pricing.getByRole("button",{name:"Hedefi Fiyata Uygula"}).click();
  await expect(page.getByLabel("Teklif kâr tahmini")).toContainText("25.000");
  await expect(cost.locator("..")).not.toHaveAttribute("open","");
  for(const width of [390,1440]){
    await page.setViewportSize({width,height:900});
    const button=pricing.getByRole("button",{name:"Hedef kâr (₺)",exact:true});
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await pricing.evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBeTruthy();
  }
  await page.getByRole("button",{name:/Müşteri ve proje/}).click();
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
  await page.getByRole("button",{name:/Sistem ve ölçü/}).click();
  await expect(page.locator("#quote-field-widthCm")).toHaveValue("3500");
  await page.getByRole("button",{name:"Cephe / Sistem Sepete Ekle",exact:true}).click();
  await page.locator("#quote-field-widthCm").fill("2000");await page.locator("#quote-field-heightCm").fill("2000");
  await page.getByRole("button",{name:"Cephe / Sistem Sepete Ekle",exact:true}).click();
  await page.getByRole("button",{name:/Fiyat ve teklif/}).click();
  await pricing.getByRole("button",{name:"Birim fiyat / Kâr (%)",exact:true}).click();
  const rates=pricing.getByLabel(/m² satış fiyatı \(₺\)/);
  await expect(rates).toHaveCount(2);
  await rates.nth(0).fill("10000");await rates.nth(1).fill("20000");
  await expect(page.getByLabel("Teklif kâr tahmini")).toContainText("178.000");
  await page.getByRole("button",{name:"Teklifi Kaydet",exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.quotes")||"[]").find((q:any)=>q.customerName==="QA Yeni")?.items?.map((i:any)=>i.unitPrice))).toEqual([10000,20000]);
  const finalCustomers=await page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.customers")!));
  expect(finalCustomers.filter((c:any)=>c.name==="QA Yeni")).toHaveLength(1);
});
