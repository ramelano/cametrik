import { describe, expect, it } from "vitest";
import {
  applyQuoteToGlassOrder,
  buildGlassLinesFromQuoteItems,
  buildGlassOrderFromQuote,
  calcGlassM2,
  calcGlassOrderCost,
  duplicateGlassOrder,
  emptyGlassLine,
  findLiveGlassOrderForQuote,
  formatGlassWhatsApp,
  glassLinesAreBlank,
  glassWhatsAppUrl,
  glassSupplierOrderReady,
  glassOrderCanIssue,
  glassOrderReviewFingerprint,
  glassOrderCurrentMeasurementsVerified,
  reviewGlassLine,
  reviewGlassDocumentLine,
  rawGlassAreaM2,
  normalizeGlassOrder,
  quoteGlassSourceFingerprint,
  glassOrderMutationProblem,
  UNVERIFIED_GLASS_WARNING,
  quoteGlassEstimates,
  normalizeWhatsAppDigits,
  jobGlassProfit,
  matchSupplierPrice,
  nextGlassOrderCode,
  orderBalance,
  parseBulkMeasures,
  paymentStatusOf,
  starterSupplierPrices,
  summarizeGlassLines,
  supplierPayableTotal,
  type GlassOrder,
} from "../glass-order";
import { glassCutSizeMm } from "../cutting";
import { DEFAULT_WORKSHOP_SETTINGS } from "../workshop-settings";

const prices = starterSupplierPrices("2026-12-24T00:00:00.000Z");

function sampleOrder(partial: Partial<GlassOrder> = {}): GlassOrder {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    orderCode: "CAM00001",
    jobName: "Demo iş",
    customerId: "",
    customerName: "Demo Müşteri",
    customerPhone: "",
    customerAddress: "",
    projectTitle: "Katlanır Cam Balkon",
    quoteId: "",
    quoteCode: "PRJ00101",
    deliveryDate: "2026-12-30",
    orderStatus: "ordered",
    unitPriceOverride: null,
    vatEnabled: false,
    vatRate: 20,
    salePrice: 25000,
    lines: [emptyGlassLine({ id: "l1", widthMm: 2794, heightMm: 822, quantity: 2, glassColor: "Şeffaf", glassFeature: "8mm Temperli" })],
    notes: "",
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
    ...partial,
  };
}

describe("cam m²", () => {
  it("EN/BOY mm değerlerini 2 haneye yuvarlar", () => {
    expect(calcGlassM2(2794, 822, 2)).toBe(4.59);
    expect(calcGlassM2(1000, 1000, 1)).toBe(1);
    expect(calcGlassM2(0, 822, 2)).toBe(0);
  });

  it("satır toplam adet ve m² üretir", () => {
    const summary = summarizeGlassLines([
      emptyGlassLine({ widthMm: 1000, heightMm: 1000, quantity: 2 }),
      emptyGlassLine({ widthMm: 500, heightMm: 500, quantity: 1 }),
    ]);
    expect(summary.totalQty).toBe(3);
    expect(summary.totalM2).toBe(2.25);
  });
});

describe("toplu ölçü yapıştırma", () => {
  it("boşluk, x ve çarpı ayraçlarını okur", () => {
    expect(parseBulkMeasures("2794 822 2\n2794x822x2\n1500×900")).toEqual([
      { widthMm: 2794, heightMm: 822, quantity: 2 },
      { widthMm: 2794, heightMm: 822, quantity: 2 },
      { widthMm: 1500, heightMm: 900, quantity: 1 },
    ]);
  });

  it("geçersiz satırları atlar", () => {
    expect(parseBulkMeasures("merhaba\n12\n\n800 600 3")).toEqual([{ widthMm: 800, heightMm: 600, quantity: 3 }]);
  });
});

describe("camcı maliyet ve borç", () => {
  it("fiyat listesinden m² birim fiyat seçer ve KDV ekler", () => {
    const order = sampleOrder({ vatEnabled: true, vatRate: 20 });
    const cost = calcGlassOrderCost(order, prices);
    expect(cost.totalM2).toBe(4.59);
    expect(cost.unitPrice).toBe(850);
    expect(cost.subtotal).toBe(Math.round(4.59 * 850));
    expect(cost.vatAmount).toBe(Math.round(cost.subtotal * 0.2));
    expect(cost.payable).toBe(cost.subtotal + cost.vatAmount);
  });

  it("elle girilen birim fiyatı listedekinin yerine kullanır", () => {
    const cost = calcGlassOrderCost(sampleOrder({ unitPriceOverride: 900 }), prices);
    expect(cost.unitPrice).toBe(900);
    expect(cost.subtotal).toBe(Math.round(4.59 * 900));
  });

  it("kısmi ödemede bakiyeyi ve durumu hesaplar", () => {
    const order = sampleOrder();
    const payable = calcGlassOrderCost(order, prices).payable;
    const payments = [{ id: "p1", orderId: order.id, amount: 1000, paidAt: "2026-12-24", method: "Nakit", note: "" }];
    const balance = orderBalance(order, prices, payments);
    expect(balance.paid).toBe(1000);
    expect(balance.remaining).toBe(payable - 1000);
    expect(balance.paymentStatus).toBe("partial");
    expect(paymentStatusOf(payable, 0)).toBe("unpaid");
    expect(paymentStatusOf(payable, payable)).toBe("paid");
  });

  it("taslak siparişleri tedarikçi bakiyesine katmaz", () => {
    const ordered = sampleOrder({unitPriceOverride:980});
    const draft = sampleOrder({ id: "22222222-2222-4222-8222-222222222222", orderStatus: "draft" });
    const total = supplierPayableTotal([ordered, draft], prices, []);
    expect(total).toBe(calcGlassOrderCost(ordered, prices).payable);
    expect(supplierPayableTotal([sampleOrder()], prices, [])).toBe(0);
  });

  it("yalnız cam sonrası farkı ve bilinmeyen KDV temelini gösterir", () => {
    const profit = jobGlassProfit(sampleOrder({ salePrice: 10000 }), prices);
    expect(profit.sale).toBe(10000);
    expect(profit.margin).toBe(10000 - profit.cost);
    expect(profit.vatBasisKnown).toBe(false);
    expect(profit.marginPct).toBeGreaterThan(0);
  });
  it("bağlı teklif için satış ve cam maliyetini KDV hariç karşılaştırır", () => {
    const order = sampleOrder({ salePrice: 12000, vatEnabled: true, vatRate: 20 });
    const costs = calcGlassOrderCost(order, prices);
    const diff = jobGlassProfit(order, prices, 10000);
    expect(diff).toMatchObject({sale:10000, cost:costs.subtotal, margin:10000-costs.subtotal, vatBasisKnown:true});
    expect(jobGlassProfit(order, prices, 0).marginPct).toBeNull();
    expect(jobGlassProfit({...order,unitPriceOverride:null}, prices, 10000).costKnown).toBe(false);
  });
});

describe("sipariş yardımcıları", () => {
  it("renk ve özelliğe göre fiyat eşler", () => {
    expect(matchSupplierPrice(prices, "Bronz", "8mm Temperli")?.pricePerM2).toBe(980);
  });

  it("siparişi yeni kodla çoğaltır", () => {
    const copy = duplicateGlassOrder(sampleOrder(), [sampleOrder()]);
    expect(copy.orderCode).toBe("CAM00002");
    expect(copy.orderStatus).toBe("draft");
    expect(copy.lines).toHaveLength(1);
    expect(copy.id).not.toBe(sampleOrder().id);
  });

  it("WhatsApp özetinde ölçü ve toplam m² bulunur", () => {
    const text = formatGlassWhatsApp(sampleOrder(), prices, "Örnek Yapı");
    expect(text).toContain("CAM ÖLÇÜ TASLAĞI");
    expect(text).toContain(UNVERIFIED_GLASS_WARNING);
    expect(text).toContain("2794 × 822");
    expect(text).not.toContain("Demo Müşteri");
    expect(text).toContain("4.59 m²");
  });

  it("eksik veya geçersiz ölçülerle camcı belgesi hazırlamaz", () => {
    expect(glassSupplierOrderReady(sampleOrder())).toBe(true);
    expect(glassSupplierOrderReady(sampleOrder({ lines: [] }))).toBe(false);
    expect(glassSupplierOrderReady(sampleOrder({ lines: [emptyGlassLine({ widthMm: 0, heightMm: 900, quantity: 1 })] }))).toBe(false);
    expect(glassSupplierOrderReady(sampleOrder({ lines: [{ ...sampleOrder().lines[0], quantity: 1.5 }] }))).toBe(false);
  });

  it("camcı WhatsApp numarasını uluslararası rakama çevirir", () => {
    expect(normalizeWhatsAppDigits("905551112233")).toBe("905551112233");
    expect(normalizeWhatsAppDigits("+90 555 111 22 33")).toBe("905551112233");
    expect(normalizeWhatsAppDigits("0555 111 22 33")).toBe("905551112233");
    expect(normalizeWhatsAppDigits("5551112233")).toBe("905551112233");
    expect(normalizeWhatsAppDigits("")).toBe("");
  });

  it("WhatsApp bağlantısını camcı numarasına veya genel sohbete açar", () => {
    const order = sampleOrder({ customerPhone: "0532 000 00 00" });
    const open = glassWhatsAppUrl(order, prices, "Örnek Yapı");
    expect(open.startsWith("https://wa.me/?text=")).toBe(true);
    expect(open).not.toContain("905320000000");
    const directed = glassWhatsAppUrl(order, prices, "Örnek Yapı", "0555 111 22 33");
    expect(directed.startsWith("https://wa.me/905551112233?text=")).toBe(true);
    expect(directed).not.toContain("5320000000");
  });

  it("sonraki cam sipariş kodunu üretir", () => {
    expect(nextGlassOrderCode([{ orderCode: "CAM00007" }])).toBe("CAM00008");
  });
});

describe("teklif kalemlerinden cam satırı", () => {
  const workshop = { cutAllowanceMm: DEFAULT_WORKSHOP_SETTINGS.cutAllowanceMm };

  it("tek cepheyi glassCutSizeMm payıyla EN × BOY × ADET satırına çevirir", () => {
    const item = { widthCm: 200, heightCm: 140, panels: 4, quantity: 1, glassColor: "Şeffaf", glassType: "8mm", facadeName: "1. Salon Cephesi" };
    const cut = glassCutSizeMm(item.widthCm, item.heightCm, item.panels, workshop.cutAllowanceMm);
    const lines = buildGlassLinesFromQuoteItems([item], workshop, { prices });
    expect(cut).toEqual({ widthMm: 480, heightMm: 1360, quantity: 4 });
    expect(lines).toHaveLength(1);
    expect(lines[0].widthMm).toBe(cut.widthMm);
    expect(lines[0].heightMm).toBe(cut.heightMm);
    expect(lines[0].quantity).toBe(cut.quantity);
    expect(lines[0].note).toBe("1. Salon Cephesi");
    expect(lines[0].glassColor).toBe("Şeffaf");
    expect(lines[0].glassFeature).toBe("8mm Temperli + Rodaj");
  });

  it("birden fazla cepheyi ayrı satırlara böler ve kopya adedini çarpar", () => {
    const lines = buildGlassLinesFromQuoteItems([
      { widthCm: 490, heightCm: 230, panels: 7, quantity: 1, glassColor: "Füme", glassType: "8mm", facadeName: "1. Ön Balkon" },
      { widthCm: 560, heightCm: 240, panels: 3, quantity: 2, glassColor: "Şeffaf+Füme", glassType: "4+12+4", facadeName: "2. Yan Balkon" },
    ], workshop, { prices });
    expect(lines).toHaveLength(2);
    expect(lines[0].quantity).toBe(7);
    expect(lines[0].glassColor).toBe("Füme");
    expect(lines[0].glassFeature).toBe("8mm Temperli + Rodaj");
    expect(lines[1].quantity).toBe(6);
    expect(lines[1].note).toBe("2. Yan Balkon");
    expect(lines[1].glassColor).toBe("Şeffaf+Füme");
    expect(lines[1].glassFeature).toBe("4+12+4 Isıcam Temper+Rodaj");
    const summary = summarizeGlassLines(lines);
    expect(summary.totalQty).toBe(13);
    expect(summary.totalM2).toBeGreaterThan(0);
  });

  it("teklif cam rengini tedarikçi m² fiyatıyla eşler ve borcu hesaplar", () => {
    const order = buildGlassOrderFromQuote({
      id: "quote-demo-1",
      orderCode: "PRJ-DEMO",
      customerName: "Demo Müşteri",
      projectTitle: "Katlanır Cam Balkon",
      items: [{ widthCm: 200, heightCm: 140, panels: 4, quantity: 1, glassColor: "Bronz", glassType: "8mm", glassFeature: "8mm Temperli", facadeName: "1. Teras" }],
    }, [], DEFAULT_WORKSHOP_SETTINGS, { salePrice: 18000, prices });
    const cost = calcGlassOrderCost(order, prices);
    expect(order.quoteId).toBe("quote-demo-1");
    expect(order.quoteCode).toBe("PRJ-DEMO");
    expect(order.salePrice).toBe(18000);
    expect(order.lines[0].glassColor).toBe("Bronz");
    expect(cost.unitPrice).toBe(980);
    expect(cost.totalM2).toBeGreaterThan(0);
    expect(cost.payable).toBe(Math.round(cost.totalM2 * 980));
  });

  it("eksik ölçü ve geçersiz kanat adedinde aktarımı engeller", () => {
    expect(buildGlassLinesFromQuoteItems(null, workshop)).toEqual([]);
    expect(buildGlassLinesFromQuoteItems([], workshop)).toEqual([]);
    expect(buildGlassLinesFromQuoteItems([
      { widthCm: 0, heightCm: 140, panels: 3 },
      { widthCm: 200, heightCm: 0, panels: 3 },
      { widthCm: "x", heightCm: 140, panels: 2 },
      null,
      "bozuk",
    ], workshop)).toEqual([]);
    const recovered = buildGlassLinesFromQuoteItems([
      { widthCm: 200, heightCm: 140, panels: 0, quantity: 1, glassColor: "Şeffaf", glassType: "8mm" },
    ], { cutAllowanceMm: 20 });
    expect(recovered).toEqual([]);
  });

  it("boş ölçü satırını tanır ve dolu satırları teklifle sessizce ezmez", () => {
    expect(glassLinesAreBlank([emptyGlassLine()])).toBe(true);
    expect(glassLinesAreBlank([emptyGlassLine({ widthMm: 800, heightMm: 600 })])).toBe(false);
    const filled = sampleOrder();
    const kept = applyQuoteToGlassOrder(filled, {
      id: "quote-demo-2",
      orderCode: "PRJ-KEEP",
      items: [{ widthCm: 200, heightCm: 140, panels: 4, glassType: "8mm", glassColor: "Şeffaf" }],
    }, workshop, { prices });
    expect(kept.quoteId).toBe("quote-demo-2");
    expect(kept.jobName).toBe("PRJ-KEEP");
    expect(kept.projectTitle).toBe("Katlanır Cam Balkon");
    expect(kept.lines[0].widthMm).toBe(2794);
    const forced = applyQuoteToGlassOrder(filled, {
      id: "quote-demo-2",
      items: [{ widthCm: 200, heightCm: 140, panels: 4, glassType: "8mm", glassColor: "Şeffaf" }],
    }, workshop, { fillLines: true, prices });
    expect(forced.lines[0].widthMm).toBe(480);
  });

  it("aynı teklife bağlı silinmemiş cam siparişini bulur", () => {
    const live = sampleOrder({ quoteId: "quote-demo-3" });
    const deleted = sampleOrder({ id: "33333333-3333-4333-8333-333333333333", quoteId: "quote-demo-3", isDeleted: true });
    expect(findLiveGlassOrderForQuote([deleted, live], "quote-demo-3")?.id).toBe(live.id);
    expect(findLiveGlassOrderForQuote([deleted], "quote-demo-3")).toBeNull();
  });
});

describe("production measurement review", () => {
  const item = { widthCm: 300, heightCm: 250, panels: 5, quantity: 2, mechType: "giyotin" };
  it("shows 2500 / 5 - 20 = 480 on height, transfers ten panes", () => {
    const [row] = quoteGlassEstimates([item], 20);
    expect(row.cut.height).toBe(2500);
    expect(row.cut.heightBase).toBe(500);
    expect(row.cut.heightDeduction).toBe(20);
    expect(buildGlassLinesFromQuoteItems([item], {cutAllowanceMm:20})[0]).toMatchObject({widthMm:2960,heightMm:480,quantity:10});
    expect(glassCutSizeMm(250,300,5,20,"katlanir")).toEqual({widthMm:480,heightMm:2960,quantity:5});
  });
  it("rejects fractional, zero, unknown and partial transfers", () => {
    for (const invalid of [{...item,panels:2.5},{...item,quantity:0},{...item,quantity:1.5},{...item,mechType:"unknown"},{...item,heightCm:0},{...item,panels:undefined}]) {
      expect(buildGlassLinesFromQuoteItems([item,invalid], {cutAllowanceMm:20})).toEqual([]);
    }
    const original = sampleOrder();
    expect(applyQuoteToGlassOrder(original,{items:[{...item,panels:0}]},{cutAllowanceMm:20},{fillLines:true}).lines).toEqual(original.lines);
  });
  it("requires a review and invalidates it for edited measurements, glass specs and order identity", () => {
    const draft = sampleOrder({orderStatus:"draft"});
    const row = reviewGlassLine(draft,draft.lines[0],{widthMm:2794,heightMm:822,quantity:2,evidence:"Gerçek ölçüm 2026-12-27"},"")!;
    const order = {...draft,lines:[row]};
    const approval = glassOrderReviewFingerprint(order);
    expect(glassOrderCanIssue(order,null)).toBe(false);
    expect(glassOrderCanIssue(order,approval)).toBe(true);
    for(const change of [{widthMm:3000},{heightMm:0},{quantity:1.5},{glassFeature:"10mm Temperli"},{holeNote:"Ø12"}]) {
      expect(glassOrderCanIssue({...order,lines:[{...order.lines[0],...change}]},approval)).toBe(false);
    }
    expect(glassOrderCanIssue({...order,id:"other"},approval)).toBe(false);
  });
});

describe("actual Gio-Safe cut verification",()=>{
  const item={widthCm:350,heightCm:280,panels:3,quantity:3,mechType:"giyotin",seriesId:"giosafe-giyotin",
    glassType:"4+12+4",glassColor:"Şeffaf+Füme",aluminumColor:"Antrasit Gri",angleDeg:0,motorized:true,openingDirection:"Yukarı Açılır"};
  const quote={id:"fixture-quote",items:[item]};
  const workshop={...DEFAULT_WORKSHOP_SETTINGS,cutAllowanceMm:20};
  function reviewed(){
    const draft=buildGlassOrderFromQuote(quote,[],workshop);
    const source=quoteGlassSourceFingerprint(quote,20);
    const upper=reviewGlassLine(draft,draft.lines[0],{widthMm:3344,heightMm:852,quantity:6,evidence:"WinNice gerçek imalat fişi"} ,source)!;
    const lower=reviewGlassLine(draft,emptyGlassLine({...draft.lines[0],id:"lower",measureReview:undefined}),{widthMm:3350,heightMm:854,quantity:3,evidence:"WinNice gerçek imalat fişi"},source)!;
    return {...draft,lines:[upper,lower]};
  }
  it("keeps calibrated Winnice rows a preliminary estimate, never a final supplier order",()=>{
    const draft=buildGlassOrderFromQuote(quote,[],workshop);
    expect(draft.lines.map(({widthMm,heightMm,quantity,measureSource})=>[widthMm,heightMm,quantity,measureSource])).toEqual([[3344,852,6,"estimate"],[3350,854,3,"estimate"]]);
    expect(quoteGlassEstimates([item],20)[0].cut).toMatchObject({widthMm:3460,heightMm:913});
    expect(rawGlassAreaM2(draft.lines)).toBeCloseTo(25.677228,6);
    expect(glassOrderCurrentMeasurementsVerified(draft,quote,20)).toBe(false);
    expect(glassOrderCanIssue(draft,glassOrderReviewFingerprint(draft))).toBe(false);
    expect(glassOrderMutationProblem(draft,{...draft,orderStatus:"ordered"},[])).not.toBeNull();
    expect(reviewGlassDocumentLine(draft,draft.lines[0],quote,20)).toBeNull();
    expect(formatGlassWhatsApp(draft,prices)).toContain(UNVERIFIED_GLASS_WARNING);
  });
  it("accepts independently entered actual rows with source, preserves through normalization and blocks stale source",()=>{
    const order=reviewed();
    expect(rawGlassAreaM2(order.lines)).toBeCloseTo(25.677228,4);
    expect(summarizeGlassLines(order.lines).totalQty).toBe(9);
    expect(summarizeGlassLines(order.lines).totalM2).toBe(25.67);
    expect(glassOrderCurrentMeasurementsVerified(order,quote,20)).toBe(true);
    expect(glassOrderCanIssue(order,glassOrderReviewFingerprint(order))).toBe(true);
    expect(glassOrderCurrentMeasurementsVerified(normalizeGlassOrder(JSON.parse(JSON.stringify(order))),quote,20)).toBe(true);
    expect(glassOrderCurrentMeasurementsVerified(order,{...quote,items:[{...item,widthCm:351}]},20)).toBe(false);
    expect(glassOrderCurrentMeasurementsVerified(order,{...quote,items:[{...item,glassType:"8mm"}]},20)).toBe(false);
    expect(glassOrderCurrentMeasurementsVerified(order,quote,21)).toBe(false);
    expect(glassOrderCurrentMeasurementsVerified(order,undefined,20)).toBe(false);
    expect(glassOrderCurrentMeasurementsVerified({...order,lines:order.lines.slice(0,1)},quote,20)).toBe(false);
    expect(glassOrderCurrentMeasurementsVerified({...order,lines:[{...order.lines[0],holeNote:"Delik Ø12"},order.lines[1]]},quote,20)).toBe(false);
    expect(glassOrderCurrentMeasurementsVerified(duplicateGlassOrder(order,[]),quote,20)).toBe(false);
    expect(formatGlassWhatsApp(order,prices)).toContain("CAM SİPARİŞİ");
  });
  it("preserves unverified historical orders and rejects source-less manual confirmation",()=>{
    const draft=buildGlassOrderFromQuote(quote,[],workshop);
    expect(reviewGlassLine(draft,draft.lines[0],{widthMm:3460,heightMm:913,quantity:9,evidence:""},"")).toBeNull();
    expect(reviewGlassLine(draft,draft.lines[0],{widthMm:3460,heightMm:913,quantity:9,evidence:"Gerçek belge"},"")).toBeNull();
    const historic=sampleOrder();
    expect(glassOrderMutationProblem(historic,{...historic,orderStatus:"received"},[])).toBeNull();
    expect(normalizeGlassOrder(historic).lines[0]).not.toHaveProperty("measureReview");
  });
  it("permits only an exact selected document's unchanged row after explicit row comparison",()=>{
    const refQuote={id:"ref",items:[{...item,widthCm:325,heightCm:250,glassReferenceId:"giosafe-3250x2500-3-4+12+4-v1"}]};
    const order=buildGlassOrderFromQuote(refQuote,[],workshop);
    expect(order.lines[0].measureSource).toBe("document");
    expect(glassOrderCurrentMeasurementsVerified(order,refQuote,20)).toBe(false);
    const rows=order.lines.map(row=>reviewGlassDocumentLine(order,row,refQuote,20)!);
    expect(rows.every(Boolean)).toBe(true);
    expect(glassOrderCurrentMeasurementsVerified({...order,lines:rows},refQuote,20)).toBe(true);
    expect(reviewGlassDocumentLine(order,{...order.lines[0],widthMm:3095},refQuote,20)).toBeNull();
  });
});


describe("glass payable VAT range",()=>{
  it("preserves explicit valid VAT rates and does not allow corrupted rates to create negative or inflated debt",()=>{
    const base=sampleOrder({vatEnabled:true,unitPriceOverride:1000,lines:[emptyGlassLine({widthMm:1000,heightMm:1000,quantity:1})]});
    for(const bad of [-100,-1,101,Infinity,NaN,null,""]){
      const order={...base,vatRate:bad as number};
      expect(normalizeGlassOrder(order).vatRate).toBe(20);
      expect(calcGlassOrderCost(order,[])).toMatchObject({subtotal:1000,vatAmount:200,payable:1200});
    }
    for(const rate of [0,1,10,20,100]){
      const order={...base,vatRate:rate};
      expect(normalizeGlassOrder(order).vatRate).toBe(rate);
      expect(calcGlassOrderCost(order,[]).payable).toBe(1000+10*rate);
    }
    expect(calcGlassOrderCost({...base,vatEnabled:false,vatRate:20},[]).payable).toBe(1000);
  });
});
