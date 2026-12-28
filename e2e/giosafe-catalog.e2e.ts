import { test, expect } from "@playwright/test";

for(const width of [390,768]){
  test(`editable catalog persists explicit updates and restores defaults at ${width}px`, async({page})=>{
    await page.setViewportSize({width,height:900});
    await page.route("**/*",r=>r.request().url().startsWith("http://127.0.0.1:4179/")?r.continue():r.abort());
    await page.goto("/e2e/fixtures/catalog.html");
    const row=page.getByRole("article",{name:"QA Profil 1 · QA-1",exact:true});
    const net=row.getByLabel("Net fiyat (₺)");
    const gross=row.getByLabel("KDV dahil (₺)");
    await expect(net).toHaveValue("100");
    await net.fill("125,50");
    await expect(gross).toHaveValue("150,6");
    await page.getByRole("button",{name:"Sonraki",exact:true}).click();
    await expect(page.getByRole("article",{name:"QA Profil 9 · QA-9",exact:true})).toBeVisible();
    await page.getByRole("button",{name:"Önceki",exact:true}).click();
    await expect(net).toHaveValue("125,50");
    await page.getByRole("button",{name:/^Eloksal/}).click();
    await expect(net).toHaveValue("100");
    await page.getByRole("button",{name:/^Antrasit Gri/}).click();
    await expect(net).toHaveValue("125,50");
    await page.getByRole("button",{name:"03 profil kg tarifesi",exact:true}).click();
    const allowance=page.getByRole("article",{name:"Motor ve aksesuar tahmini",exact:true}).getByLabel("Net ₺ / sistem");
    await expect(allowance).toHaveValue("1234,56");
    await allowance.fill("1450");
    await page.getByRole("button",{name:"Fiyat listesini kaydet",exact:true}).click();
    await page.reload();
    await expect(net).toHaveValue("125,5");
    await page.getByRole("button",{name:"03 profil kg tarifesi",exact:true}).click();
    await expect(allowance).toHaveValue("1450");
    await page.getByRole("button",{name:"Malzemeler",exact:true}).click();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("button",{name:"Varsayılan fiyatlara dön",exact:true}).click();
    await page.getByRole("button",{name:"Onayla",exact:true}).click();
    await expect(net).toHaveValue("100");
    await page.reload();
    await expect(net).toHaveValue("100");
    await page.getByRole("button",{name:"03 profil kg tarifesi",exact:true}).click();
    await expect(allowance).toHaveValue("1234,56");
  });
}
