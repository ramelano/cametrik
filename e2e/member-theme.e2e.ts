import { test, expect } from "@playwright/test";

for (const width of [320, 1440]) {
  test(`member header theme controls and brand settings work at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.route("**/*", r => {
      const url = r.request().url();
      return url.startsWith("http://127.0.0.1:4179/") || /^(data:|blob:)/.test(url) ? r.continue() : r.abort();
    });
    await page.addInitScript(() => {
      if (localStorage.getItem("e2e-theme-seed")) return;
      localStorage.setItem("e2e-theme-seed", "1");
      const fixture = {
        "marhlab.session.v1": { kind:"tenant", username:"qa", via:"legacy", at:new Date().toISOString() },
        "marhlab.cookie-consent.v1": { version:1, analytics:false, decidedAt:new Date().toISOString() },
        "marhlab.tenant.qa.settings": { username:"qa", companyName:"CAMETRIK QA LONG FIRM NAME", onboardingCompleted:true },
      };
      for (const [key, value] of Object.entries(fixture)) localStorage.setItem(key, JSON.stringify(value));
    });
    await page.goto("/#/member/archive");
    const app = page.locator('[data-lg-view="member"]');
    const header = page.locator(".member-header");
    const moon = header.getByRole("button", { name:"Koyu temaya geç", exact:true });
    const sun = header.getByRole("button", { name:"Açık temaya geç", exact:true });
    await expect(app).toHaveClass(/lg-light/);
    await expect(moon).toBeVisible();
    const box = (await moon.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    await moon.focus();
    await moon.press("Enter");
    await expect(app).toHaveClass(/lg-dark/);
    await expect(sun).toBeFocused();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("marhlab.tenant.qa.settings")!).memberTheme)).toBe("dark");
    await page.reload();
    await expect(app).toHaveClass(/lg-dark/);
    await expect(sun).toBeVisible();
    await page.goto("/#/member/settings");
    await expect(page.getByRole("navigation", { name:"Firma ayarları" }).getByRole("button", { name:"Görünüm", exact:true })).toHaveCount(0);
    const accent = page.getByRole("group", { name:"Panel vurgu rengi" });
    await expect(accent).toBeVisible();
    await expect(accent.getByLabel("Özel marka rengi seç")).toBeVisible();
    await sun.click();
    await expect(app).toHaveClass(/lg-light/);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("marhlab.tenant.qa.settings")!).memberTheme)).toBe("light");
  });
}
