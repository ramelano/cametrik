import { describe, expect, it } from "vitest";
import { containsPriceLeak, formatCustomerQuoteWhatsApp, formatSiteQuoteWhatsApp, projectSiteQuote, siteWhatsAppHref } from "../site-output";
import { packQuoteItemsForCloud, readQuoteDeliveryDate, unpackQuoteDeliveryDate } from "../quote-schedule";

const quote = {
  orderCode: "PRJ-101",
  customerName: "Demo Müşteri",
  customerPhone: "05550001122",
  customerAddress: "Örnek Mah. Demo Cad. No:1",
  projectTitle: "Katlanır Cam Balkon",
  deliveryDate: "2026-12-28",
  items: [{ facadeName: "1. Ön Balkon", seriesName: "Alya Katlanır", widthCm: 200, heightCm: 180, quantity: 1, panels: 4, glassColor: "Füme", glassType: "8mm", holeNote: "Menfez" }],
};

describe("site output", () => {
  it("keeps technical data and strips every price from the workshop WhatsApp text", () => {
    const text = formatSiteQuoteWhatsApp(quote, "Örnek Yapı");
    expect(text).toContain("ŞANTİYE / ÜRETİM ÇIKTISI");
    expect(text).toContain("Demo Müşteri");
    expect(text).toContain("2000×1800 mm");
    expect(text).toContain("Füme 8mm");
    expect(text).toContain("Menfez");
    expect(containsPriceLeak(text)).toBe(false);
    expect(text).not.toMatch(/₺/);
  });


  it("projects a separate site record and cannot copy prices from custom labels or commercial notes", () => {
    const contaminated = { ...quote, projectTitle: "QA ÖDEME ₺999", terms: "QA PEŞİNAT ₺12.345",
      items: [{ ...quote.items[0], facadeName: "QA ÖZEL ₺888", seriesName: "QA MALİYET ₺777",
        glassShortLabel: "QA ₺666", glassFeature: "QA ₺555", holeNote: "QA CAM BEDELİ ₺444",
        unitPrice: 12345, total: 44444 }] };
    const projected = projectSiteQuote(contaminated);
    expect(projected.projectTitle).toBe("Şantiye / montaj");
    expect(projected.items[0].facadeName).toBe("Cephe 1");
    expect(projected.items[0].holeNote).toContain("teyit");
    expect(projected.items[0]).not.toHaveProperty("unitPrice");
    expect(projected).not.toHaveProperty("terms");
    expect(JSON.stringify(projected)).not.toContain("₺");
    expect(formatSiteQuoteWhatsApp(contaminated, "Örnek Yapı")).not.toMatch(/₺|QA PEŞİNAT|QA ÖZEL|QA MALİYET|QA CAM BEDELİ/);
  });

  it("asks WhatsApp to select a recipient instead of sending the workshop summary to the customer", () => {
    const site = new URL(siteWhatsAppHref(quote, "Örnek Yapı"));
    expect(site.pathname).toBe("/");
    expect(site.searchParams.get("text")).toContain("Demo Müşteri");
    const customer = new URL(siteWhatsAppHref({ ...quote, customerPhone: "05559998877" }, "Örnek Yapı"));
    expect(customer.pathname).toBe("/");
  });

  it("keeps the priced customer summary for the sales flow", () => {
    const text = formatCustomerQuoteWhatsApp(quote, "Örnek Yapı", 18500, false, 3.6);
    expect(text).toContain("FİYAT TEKLİFİ");
    expect(text).toContain("₺");
  });
});

describe("quote delivery packing", () => {
  it("stores the date inside existing items JSON and reads it back", () => {
    const packed = packQuoteItemsForCloud(quote.items, "2026-12-28");
    expect(readQuoteDeliveryDate({ items: packed })).toBe("2026-12-28");
    const unpacked = unpackQuoteDeliveryDate({ items: packed });
    expect(unpacked.deliveryDate).toBe("2026-12-28");
    expect((unpacked.items[0] as { _deliveryDate?: string })._deliveryDate).toBeUndefined();
  });
});
