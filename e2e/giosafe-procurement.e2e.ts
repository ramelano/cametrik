import {expect,test} from "@playwright/test";
import {studioProfit} from "../src/lib/studio-profit";
import {calcQuoteTotals} from "../src/lib/pricing";
import {DEFAULT_WORKSHOP_SETTINGS} from "../src/lib/workshop-settings";
import {DEFAULT_GIOSAFE_PROCUREMENT} from "../src/lib/giosafe-procurement";

test("equipment and procurement selections invalidate manual cost until reviewed and persist on tablet",async({page,baseURL})=>{
  await page.setViewportSize({width:1180,height:820});
  await page.route("**/*",route=>route.request().url().startsWith(baseURL+"/")||/^(blob:|data:)/.test(route.request().url())?route.continue():route.abort());
  const item={id:"qa-procure-item",facadeName:"QA Giyotin",seriesId:"giosafe-giyotin",seriesName:"Gio-Safe",mechType:"giyotin",widthCm:410,heightCm:270,panels:3,quantity:1,unitPrice:10000,glassType:"4+12+4",glassColor:"Şeffaf+Füme",aluminumColor:"Antrasit Gri",motorized:true,openingDirection:"Yukarı Açılır",angleDeg:0};
  const procurement={...DEFAULT_GIOSAFE_PROCUREMENT};
  const total=calcQuoteTotals([item],0,true,20);
  const estimate=studioProfit([item],[{id:"giosafe-giyotin",mechType:"giyotin",baseCostPerM2:8400,weightPerM2:5.6}],{
    workshop:DEFAULT_WORKSHOP_SETTINGS,travelCost:0,teamSize:2,workDays:1,dailyAllowance:1500,glassPricePerM2:850,aluminumKgPrice:450,
    materialOverride:50000,procurement,requiresExplicitMaterial:true,
  },total).estimate;
  const q={id:"qa-procure",orderCode:"QA-991",status:"pending",projectTitle:"QA Giyotin Alış",customerName:"QA Müşteri",customerPhone:"",customerAddress:"",date:"28.12.2026",vatIncluded:true,vatRate:20,discountPercent:0,showValidity:true,validityDays:7,travelCost:0,teamSize:2,workDays:1,items:[item],procurement,costEstimate:estimate};
  await page.addInitScript(q=>{
    if(localStorage.getItem("qa-procure-seed"))return;
    localStorage.setItem("qa-procure-seed","1");
    for(const [key,value] of Object.entries({
      "marhlab.session.v1":{kind:"tenant",username:"qa",via:"legacy",at:new Date().toISOString()},
      "marhlab.cookie-consent.v1":{version:1,analytics:false,decidedAt:new Date().toISOString()},
      "marhlab.tenant.qa.settings":{username:"qa",companyName:"QA",onboardingCompleted:true,memberTheme:"light",dailyAllowance:1500,glassPricePerM2:850,aluminumKgPrice:450,vatRate:20},
      "marhlab.tenant.qa.customers":[{id:"qa-customer",name:"QA Müşteri",phone:"",addresses:[]}],
      "marhlab.tenant.qa.quotes":[q],
    }))localStorage.setItem(key,JSON.stringify(value));
  },q);
  await page.goto("/#/member/pending");
  await page.getByText("Proje detayları ve işlemler",{exact:true}).click();
  await page.getByRole("button",{name:"Düzenle",exact:true}).click();
  const nav=page.getByRole("navigation",{name:"Teklif adımları"});
  const steps=nav.getByRole("button");
  for(let i=0;i<5;i++){
    await page.getByRole("button",{name:"İleri",exact:true}).click();
    await expect(steps.nth(i+1)).toHaveAttribute("aria-current","step");
  }
  await expect(page.getByLabel(/Doğrulanmış malzeme toplamı/)).toHaveValue("50000");
  await page.getByLabel("Motor maliyeti",{exact:true}).selectOption("excluded");
  await page.getByLabel("Alış vadesi",{exact:true}).selectOption("12");
  await expect(page.getByRole("alert").filter({hasText:"Ölçü veya ürün değişti"})).toBeVisible();
  await page.getByLabel(/Doğrulanmış malzeme toplamı/).fill("60000");
  await expect(page.getByRole("alert").filter({hasText:"Ölçü veya ürün değişti"})).toHaveCount(0);
  await page.getByRole("button",{name:"Teklifi Kaydet",exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.quotes")||"[]").find((q:any)=>q.id==="qa-procure")?.procurement)).toEqual({motorCode:"excluded",remoteCode:"",remoteQuantity:0,termMonths:12});
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("marhlab.tenant.qa.quotes")||"[]").find((q:any)=>q.id==="qa-procure")?.costEstimate);
  expect(saved.material).toBe(60000);
  expect(saved.scrap).toBe(0);
  expect(saved.totalCost).toBe(63000);
});
