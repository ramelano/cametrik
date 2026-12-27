import { describe, expect, it } from "vitest";
import { buildPdfFromJpegPages } from "../glass-order-pdf";
import { fitPdfImage, visiblePdfTextRuns } from "../pdf-text-layer";
import { quotePdfFilename } from "../quote-pdf";

describe("A4 text layer",()=>{
 it("keeps original image proportions on actual A4 points",()=>{
   const quote=fitPdfImage(1588,2178,595.28,841.89);
   expect(quote.width/quote.height).toBeCloseTo(1588/2178,10);
   expect(quote.y).toBeGreaterThan(20);
   const text=new TextDecoder().decode(buildPdfFromJpegPages([{bytes:Uint8Array.of(255,216,255,217),width:1588,height:2178}]));
   expect(text).toContain("/MediaBox [0 0 595.28 841.89]");
   expect(text).toContain("/Width 1588 /Height 2178");
 });
 it("encodes Unicode in an invisible selectable font; excludes outside-page text",()=>{
   const run={text:"ŞANTİYE ₺ Çığ",x:5,y:10,width:500,height:20};
   const outside={text:"PRIVATE SECRET",x:20,y:900,width:500,height:20};
   expect(visiblePdfTextRuns([run,outside],600,840)).toEqual([run]);
   const pdf=new TextDecoder().decode(buildPdfFromJpegPages([{bytes:Uint8Array.of(255,216,255,217),width:600,height:840,textRuns:[run,outside]}]));
   expect(pdf).toContain("/Subtype /Type3");
   expect(pdf).toContain("/ToUnicode");
   expect(pdf).toContain("3 Tr");
   expect(pdf).toContain("<015E>");
   expect(pdf).toContain("<20BA>");
   expect(pdf).not.toContain("PRIVATE SECRET");
 });
 it("uses a distinct price-free document filename",()=>{
   expect(quotePdfFilename("PRJ-821","site")).toBe("SANTIYE_URETIM_PRJ-821.pdf");
   expect(quotePdfFilename("PRJ-821")).toBe("TEKLIF_PRJ-821.pdf");
 });
});
