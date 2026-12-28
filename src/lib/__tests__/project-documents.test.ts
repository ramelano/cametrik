import {describe,it,expect} from "vitest";
import {calcQuoteTotals} from "../pricing";
import {projectDocumentContent,projectDocumentFields,projectDocAccess} from "../project-documents";
import {studioProfit} from "../studio-profit";
import {DEFAULT_WORKSHOP_SETTINGS} from "../workshop-settings";
const quote={id:"qa",status:"approved",orderCode:"QA-1",projectTitle:"QA",customerName:"SENTETİK",deliveryDate:"2027-01-10",items:[{widthCm:400,heightCm:270,quantity:4,unitPrice:10000,seriesId:"qa",seriesName:"QA"},{widthCm:325,heightCm:270,quantity:2,unitPrice:10000,seriesId:"qa",seriesName:"QA"}]};
const firm={companyName:"QA",companyPhone:"000"};
const totals=calcQuoteTotals(quote.items,10,true,20);
const profit=studioProfit(quote.items,[{id:"qa",weightPerM2:1,baseCostPerM2:1}],{glassPricePerM2:100,aluminumKgPrice:100,workshop:{...DEFAULT_WORKSHOP_SETTINGS,installLaborPerM2:0},travelCost:100,teamSize:0,workDays:0,dailyAllowance:0,materialOverride:200000},totals);
const text=(kind:"agreement"|"delivery"|"cost",q=quote)=>JSON.stringify(projectDocumentContent(kind,q,firm,totals,projectDocumentFields(q,kind),profit));
describe("project document formats",()=>{
 it("shares quote figures, preserves exact unrounded area, and excludes private costs from customer contract",()=>{
  const s=text("agreement");expect(s).toContain("SÖZLEŞME TASLAĞI");expect(s).toContain("17,55");expect(s).toContain("60,75 m²");expect(s).toContain("546.750,00 TL");expect(s).toContain("656.100,00 TL");expect(s).toContain("10.01.2027");expect(s).not.toContain("200.000");expect(s).not.toContain("Tahmini kâr");expect(s).toContain("İMZA ALANLARI");
 });
 it("delivery is unsigned, no prices, no automatically alleged delivery",()=>{
  const s=text("delivery");expect(s).toContain("TESLİM TUTANAĞI");expect(s).toContain("İmza bekliyor");expect(s).not.toContain("656.100");expect(s).not.toContain("10.01.2027");expect(s).not.toContain("200.000");expect(projectDocAccess({...quote,status:"pending"},"delivery")).toBe(false);expect(()=>text("delivery",{...quote,status:"pending"})).toThrow();
 });
 it("expense and net sale produce same net profit as Studio; never report missing cost as zero",()=>{
  const s=text("cost");expect(s).toContain("Firma içi");expect(s).toContain("200.000,00 TL");expect(s).toContain("346.650,00 TL");expect(s).toContain("546.750,00 TL");
  const missing=projectDocumentContent("cost",quote,firm,totals,projectDocumentFields(quote,"cost"));expect(JSON.stringify(missing)).toContain("Hesaplanmadı");expect(JSON.stringify(missing)).not.toContain("Tahmini kâr\",\"0,00");
 });
 it("invalid geometry does not create a document",()=>{
  const invalid={...quote,items:[{...quote.items[0],widthCm:0}]};
  expect(()=>text("agreement",invalid)).toThrow();
 });
});
