import { expect, test } from "@playwright/test";

test("admin MFA form handles challenge, invalid code and successful verification; member login has no OTP field", async({page,baseURL})=>{
  await page.route("**/*",async route=>{
    const url=route.request().url();
    if(!url.startsWith(baseURL!+"/") && !/^(data:|blob:)/.test(url)) return route.abort();
    if(new URL(url).pathname==="/src/lib/cloud-sync.ts"){
      // Mock only the Edge login adapter in this disposable browser; no real credentials, requests or records.
      const response=await route.fetch();
      return route.fulfill({response,body:(await response.text())+`
        createAdminAuditSession = async (_username, _password, otp = "") => {
          if (!otp) return {token:null,reason:"mfa_required"};
          if (otp !== "654321") return {token:null,reason:"mfa_invalid"};
          const token=btoa(JSON.stringify({exp:Date.now()+3600000}))+".fixture-only";
          sessionStorage.setItem("marhlab.audit.session",JSON.stringify({token,expiresAt:Date.now()+3600000}));
          return {token,mfaVerified:true};
        };`});
    }
    return route.continue();
  });
  await page.addInitScript(()=>{
    localStorage.setItem("marhlab.cookie-consent.v1",JSON.stringify({version:1,analytics:false,decidedAt:new Date().toISOString()}));
  });
  await page.goto("/#/?overlay=login");
  await page.getByLabel("Kullanıcı Adı",{exact:true}).fill("fixture_member");
  await expect(page.locator("#login-otp")).toHaveCount(0);
  await page.getByLabel("Kullanıcı Adı",{exact:true}).fill("marhlab-admin");
  await page.getByLabel("Şifre",{exact:true}).fill("fixture-password");
  await expect(page.locator("#login-otp")).toBeVisible();
  await page.locator("form").filter({has:page.locator("#login-username")}).getByRole("button",{name:"Giriş Yap",exact:true}).click();
  await expect(page.getByRole("alert")).toContainText("6 haneli kodu");
  await expect(page.locator("#login-otp")).toHaveAttribute("required","");
  await page.locator("#login-otp").fill("111111");
  await page.locator("form").filter({has:page.locator("#login-username")}).getByRole("button",{name:"Giriş Yap",exact:true}).click();
  await expect(page.getByRole("alert")).toContainText("Kod geçersiz");
  await expect(page.locator("#login-otp")).toHaveValue("");
  await page.locator("#login-otp").fill("654321");
  await page.locator("form").filter({has:page.locator("#login-username")}).getByRole("button",{name:"Giriş Yap",exact:true}).click();
  await expect(page).toHaveURL(/#\/admin\/overview/);
  await expect(page.getByText("İki aşamalı doğrulama başarılı.",{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).not.toContain("654321");
});
