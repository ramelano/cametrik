import { test, expect } from "@playwright/test";

for (const width of [390, 1440]) {
  test(`member can explicitly report a bug without private diagnostic data at ${width}px`, async ({ page, baseURL }) => {
    await page.setViewportSize({width,height:850});
    const requests:string[]=[];
    await page.route("**/*", r => {
      const url=r.request().url();
      requests.push(url);
      return url.startsWith(baseURL!+"/") || /^(data:|blob:)/.test(url) ? r.continue() : r.abort();
    });
    await page.addInitScript(()=>{
      if(localStorage.getItem("e2e-bug-report-seed"))return;
      localStorage.setItem("e2e-bug-report-seed","1");
      for(const [k,v] of Object.entries({
        "marhlab.session.v1":{kind:"tenant",username:"qa",via:"legacy",at:new Date().toISOString()},
        "marhlab.cookie-consent.v1":{version:1,analytics:false,decidedAt:new Date().toISOString()},
        "marhlab.tenant.qa.settings":{username:"qa",companyName:"SENTETİK FİRMA",onboardingCompleted:true},
      }))localStorage.setItem(k,JSON.stringify(v));
    });
    await page.goto("/#/member/archive?private=DO-NOT-SEND");
    if(width<769) await page.getByRole("button",{name:"Diğer",exact:true}).click();
    await page.getByRole("button",{name:"Hata Bildir",exact:true}).click();
    const dialog=page.getByRole("dialog",{name:"Hata Bildir"});
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Ekran: Müşteriler");
    await expect(dialog).toContainText("Sürüm: dev");
    await expect(dialog).not.toContainText(/DO-NOT-SEND|SENTETİK FİRMA/);
    const description=dialog.getByRole("textbox",{name:"Hata açıklaması *"});
    const send=dialog.getByRole("button",{name:"Yöneticiye gönder"});
    await expect(send).toBeDisabled();
    await description.fill("Deneme hata açıklaması");
    await expect(send).toBeEnabled();
    await expect.poll(()=>requests.some(u=>u.includes("/functions/v1/"))).toBe(false);
    await send.click();
    await expect(dialog.getByRole("alert")).toContainText("Bulut bağlantısı yapılandırılmamış");
    await expect(description).toHaveValue("Deneme hata açıklaması");
    await dialog.getByRole("button",{name:"Vazgeç"}).click();
    await expect(dialog).toHaveCount(0);
  });
}

test("admin inbox displays new count and changes report status through its API adapter",async({page,baseURL})=>{
  await page.route("**/*",async route=>{
    const url=route.request().url();
    if (!url.startsWith(baseURL!+"/") && !/^(data:|blob:)/.test(url)) return route.abort();
    if(new URL(url).pathname==="/src/lib/admin-api.ts"){
      // Isolated browser fixture: retain all production adapters except these two
      // backend operations. Their authorization/validation is covered separately.
      const response=await route.fetch();
      const fixture=`
        const mockReports = [{id:"test1",tenant_id:"tenant1",submission_id:"sub1",description:"Sentetik hata bildirimi",screen:"studio",app_version:"dev",status:"new",created_at:"2026-12-27T12:00:00Z",updated_at:"2026-12-27T12:00:00Z"}];
        adminApi.bugReports=async(status)=>({reports:mockReports.filter(r=>status==="all"||r.status===status),newCount:mockReports.filter(r=>r.status==="new").length});
        adminApi.updateBugReport=async(id,status)=>{mockReports.find(r=>r.id===id).status=status;return {ok:true};};`;
      return route.fulfill({response,body:(await response.text())+"\n"+fixture});
    }
    return route.continue();
  });
  await page.addInitScript(()=>{
    sessionStorage.setItem("marhlab.audit.session", JSON.stringify({token:btoa(JSON.stringify({exp:Date.now()+3600000}))+".test-only",expiresAt:Date.now()+3600000}));
    localStorage.setItem("marhlab.cookie-consent.v1",JSON.stringify({version:1,analytics:false,decidedAt:new Date().toISOString()}));
  });
  await page.goto("/#/admin/bug-reports");
  const inbox=page.getByRole("region",{name:"Bildirilen hatalar"});
  await expect(inbox).toBeVisible();
  await expect(inbox.getByText("Yeni bildirim: 1",{exact:true})).toBeVisible();
  await expect(inbox.getByText("Sentetik hata bildirimi",{exact:true})).toBeVisible();
  await inbox.getByLabel("Bildirim durumu test1").selectOption("in_review");
  await expect(inbox.getByText("Yeni bildirim: 0",{exact:true})).toBeVisible();
  await expect(inbox.getByLabel("Bildirim durumu test1")).toHaveValue("in_review");
  await inbox.getByLabel("Duruma göre filtrele").selectOption("new");
  await expect(inbox.getByText("Bu sayfada bildirim yok.")).toBeVisible();
  await inbox.getByLabel("Duruma göre filtrele").selectOption("in_review");
  await inbox.getByLabel("Bildirim durumu test1").selectOption("resolved");
  await expect(inbox.getByText("Bu sayfada bildirim yok.")).toBeVisible();
  await inbox.getByLabel("Duruma göre filtrele").selectOption("resolved");
  await expect(inbox.getByLabel("Bildirim durumu test1")).toHaveValue("resolved");
});
