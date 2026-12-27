import { describe, expect, it } from "vitest";
import { normalizeQuoteTerms, planQuoteDocument, termsContinuationPages } from "../quote-pages";

describe("quote PDF page plan", () => {
  it("preserves a regular one-page quote and the optional large CAD page", () => {
    expect(planQuoteDocument([1], "Şartlar", false, false)).toEqual([{kind:"quote",items:[1],start:0,totals:true,terms:"Şartlar",signatures:true}]);
    expect(planQuoteDocument([1], "Şartlar", true, false)).toHaveLength(2);
  });
  it("assigns every facade and exactly one global summary across all pages", () => {
    const items = Array.from({length: 16}, (_, i) => i);
    const plan = planQuoteDocument(items, "Şartlar", true, false);
    const quote = plan.filter(p => p.kind === "quote");
    const cad = plan.filter(p => p.kind === "cad");
    expect(quote.flatMap(p => p.items)).toEqual(items);
    expect(cad.flatMap(p => p.items)).toEqual(items);
    expect(quote).toHaveLength(6);
    expect(cad).toHaveLength(6);
    expect(quote.filter(p => p.totals)).toHaveLength(1);
    expect(quote.filter(p => p.signatures)).toHaveLength(1);
    expect(quote.at(-1)?.terms).toBe("Şartlar");
  });
  it("creates lossless terms continuation pages, including long individual lines and Unicode", () => {
    const terms = Array.from({length: 50}, (_, i) => i + " Türkçe 👷 " + "A".repeat(115)).join("\n");
    const chunks = termsContinuationPages(terms);
    expect(chunks.join("")).toBe(terms);
    const plan = planQuoteDocument([1,2,3], terms, false, false);
    expect(plan.filter(p => p.kind === "terms").map(p => p.terms).join("")).toBe(terms);
    expect(plan.filter(p => p.kind !== "cad" && p.signatures)).toHaveLength(1);
    expect(normalizeQuoteTerms("A\nKDV DAHİL\nB")).toBe("A\nB");
    expect(normalizeQuoteTerms("A\n• KDV: HARİÇ.\nKDV DAHİLDİR\nB")).toBe("A\nB");
    expect(normalizeQuoteTerms("Fiyatlar KDV hariçtir; nakliye dahil.")).toBe("Fiyatlar KDV hariçtir; nakliye dahil.");
  });
  it("never emits commercial terms in site mode", () => {
    const pages = planQuoteDocument([1,2,3,4], "Peşinat ₺1.234", true, true);
    expect(JSON.stringify(pages)).not.toContain("Peşinat");
    expect(pages).toHaveLength(4);
  });
});
