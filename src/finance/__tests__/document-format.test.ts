import {describe,expect,it} from "vitest";
import {receiptHtml,statementHtml,tableHtml,printCompanyFields,type TableDoc} from "../exports";
import {DOCUMENT_STYLE} from "../../lib/document-style";
const brand=printCompanyFields({name:"TEST & COMPANY",line:"Konya · 0555",owner:"TEST YETKİLİ",logoUrl:"https://example.invalid/brand.svg"});
const receipt={...brand,documentNo:"MKB-001",date:"2026-12-27",payer:"<script>PRIVATE</script>",amount:1250.5,method:"Nakit",description:"Örnek",jobRef:"PRJ-821"};
const statement={...brand,customerName:"TEST",from:"2026-12-01",to:"2026-12-27",opening:100,rows:[{date:"2026-12-27",description:"İş",ref:"PRJ-821",debit:1000,credit:0,balance:1100,method:"Nakit"}],debit:1000,credit:0,closing:1100,printedAt:"27.12.2026"};
const report:TableDoc={...brand,title:"İş maliyet farkı",subtitle:"Dönem",header:["İş","Tutar"],rows:[["PRJ-821",346920]],moneyCols:[1],taxBasis:"KDV hariç",summary:[["Toplam","346.920,00 ₺"]]};
describe("finance printable document family",()=>{
 it("uses a shared quote-style three-column header, logo slot, sage section bar, footer and true A4 for each document",()=>{
   for(const doc of [receiptHtml(receipt),statementHtml(statement),tableHtml(report)]){
     expect(doc).toContain('class="doc-antet"');
     expect(doc).toContain('class="doc-center"');
     expect(doc).toContain('class="doc-logo"');
     expect(doc).toContain('class="doc-band"');
     expect(doc).toContain('class="doc-footer"');
     expect(doc).toContain('@page{size:A4 portrait');
     expect(doc).toContain('https://example.invalid/brand.svg');
     expect(doc).toContain('TEST &amp; COMPANY');
     expect(doc).toContain(DOCUMENT_STYLE.band);
     expect(doc).toContain("Yazdır / PDF olarak kaydet");
   }
 });
 it("keeps financial values, tax label, dates and receipt amounts unchanged and escapes user text",()=>{
   expect(receiptHtml(receipt)).toContain("1.250,50 ₺");
   expect(receiptHtml(receipt)).toContain("MKB-001");
   expect(receiptHtml(receipt)).toContain("PRJ-821");
   expect(receiptHtml(receipt)).toContain("&lt;script&gt;PRIVATE&lt;/script&gt;");
   expect(receiptHtml(receipt)).not.toContain("<script>PRIVATE");
   expect(statementHtml(statement)).toContain("1.100,00 ₺");
   expect(statementHtml(statement)).toContain("27.12.2026");
   expect(tableHtml(report)).toContain("346.920,00 ₺");
   expect(tableHtml(report)).toContain("KDV hariç");
 });
 it("uses safe mono fallback for unsafe or absent logos and adapts dense reports to real A4 landscape",()=>{
   const bad=receiptHtml({...receipt,logoUrl:"javascript:alert(1)"});
   expect(bad).toContain('class="doc-monogram"');
   expect(bad).not.toContain('src="javascript:');
   const wide=tableHtml({...report,header:Array.from({length:10},(_,i)=>"Sütun "+i),rows:[Array.from({length:10},(_,i)=>i)]});
   expect(wide).toContain('@page{size:A4 landscape');
   expect(wide).toContain('class="doc-antet"');
 });
});
