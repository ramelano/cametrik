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
  await page.getByText("Mod: Birim Fiyat / Kâr (%) • Değiştir",{exact:true}).click();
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
 await seed(page,{"marhlab.tenant.qa.glass-orders":[{id:"synthetic",orderCode:"CAMQA001",customerName:"SENTETIK",orderStatus:"draft",unitPriceOverride:1000,lines:[{id:"line1",widthMm:3460,heightMm:913,quantity:9,glassColor:"Şeffaf",glassFeature:"8mm Temperli",note:"QA",holeNote:"",measureSource:"estimate"}]}]});
 await page.goto("/#/member/glass");
 await page.getByText("CAMQA001",{exact:true}).click();
 const editor=page.locator("#glass-order-editor");
 await expect(editor).toBeVisible();
 const confirm=editor.getByLabel(/Yukarıdaki doğrulanmış tüm gerçek/);
 await expect(confirm).toBeDisabled();
 await expect(editor.getByText(/TAHMİNİ \/ DOĞRULANMAMIŞ ÖLÇÜLER/)).toBeVisible();
 await expect(editor.getByRole("button",{name:/Tahmini kontrol PDF indir/})).toBeVisible();
 await editor.getByText("Gerçek kesim ölçülerini gir / doğrula",{exact:true}).click();
 await expect(editor.getByLabel("Gerçek EN (mm)",{exact:true})).toHaveValue("");
 await editor.getByLabel("Gerçek EN (mm)",{exact:true}).fill("3344");
 await editor.getByLabel("Gerçek BOY (mm)",{exact:true}).fill("852");
 await editor.getByLabel("Gerçek ADET",{exact:true}).fill("6");
 await editor.getByLabel(/Gerçek teknik kaynak/).fill("SENTETİK imalat fişi");
 await editor.getByRole("button",{name:/Bu gerçek ölçü satırını doğrula/}).click();
 await expect(confirm).toBeEnabled(); await confirm.check();
 await expect(editor.getByText("✓ Ölçüler bu oturumda onaylandı")).toBeVisible();
 await editor.getByLabel("En (mm)",{exact:true}).filter({visible:true}).fill("3345");
 await expect(confirm).toBeDisabled();
 await expect(editor.getByText(/TAHMİNİ \/ DOĞRULANMAMIŞ ÖLÇÜLER/)).toBeVisible();
});

test("new Winnice field reference: reversed glass, independent draft optimization and internal PDF",async({page})=>{
  await seed(page);await page.setViewportSize({width:390,height:844});
  await page.goto("/#/member/studio");
  await page.locator("#quote-field-customerName").fill("SENTETIK REFERANS");
  await page.getByRole("button",{name:/Sistem ve ölçü/}).click();
  await page.locator("#quote-field-widthCm").fill("2800");await page.locator("#quote-field-heightCm").fill("2301");
  await page.getByLabel("1. cam rengi",{exact:true}).selectOption("Füme");await page.getByLabel("2. cam rengi",{exact:true}).selectOption("Şeffaf");
  await expect(page.getByLabel("Cam Rengi",{exact:true})).toHaveValue("Füme+Şeffaf");
  await page.getByLabel(/Aynı yapılandırmayı kontrol ettim/).check();
  await expect(page.getByLabel("Tahmini cam ölçüsü ve hesaplama")).toContainText("2644 × 686 mm");
  await page.getByRole("button",{name:/Fiyat ve teklif/}).click();await costDetails(page);
  const panel=page.getByLabel("Referanslı malzeme ve kesim planı",{exact:true});
  await expect(panel).toContainText("15 boy");await expect(panel).toContainText("387 mm");await expect(panel).toContainText("51.729 mm");
  await panel.getByText(/PDF malzemelerini seç/).click();
  await panel.getByLabel(/153-15-03-04/).uncheck();
  for(const button of ["Malzeme listesi PDF","Alüminyum alım planı PDF","Kesim optimizasyonu PDF"]){
    const [download]=await Promise.all([page.waitForEvent("download"),panel.getByRole("button",{name:button}).click()]);
    const bytes=await fs.readFile((await download.path())!);expect(bytes.subarray(0,4).toString()).toBe("%PDF");expect(bytes.toString("latin1")).toContain("/MediaBox [0 0 595.28 841.89]");
  }
  await panel.getByText("İç maliyet analizi · isteğe bağlı",{exact:true}).click();
  await expect(panel.getByRole("button",{name:"İç maliyet analizi PDF"})).toBeDisabled();
  for(const [label,value] of [["Cam / m²", "1000"],["Alüminyum / kg","300"],["Aksesuar + motor toplamı","100"],["İşçilik + yol toplamı","300"],["Diğer gider toplamı","0"]])await panel.getByLabel(label+" (₺, KDV hariç)",{exact:true}).fill(value);
  await expect(panel.getByLabel("Maliyet analizi sonucu")).toContainText("Kâr oranı");
  const [cost]=await Promise.all([page.waitForEvent("download"),panel.getByRole("button",{name:"İç maliyet analizi PDF"}).click()]);
  const pdf=await fs.readFile((await cost.path())!);expect(pdf.subarray(0,4).toString()).toBe("%PDF");
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.quotes")||"[]"))).toEqual([]);
  // These preview documents cannot create a real stock, quote or accounting record.
});
