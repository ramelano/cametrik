import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  db: new Map<string, Map<string, any>>(), pending: new Map<string, any[]>(), calls: [] as {table:string; rows:any[]; options:any}[], failed:false
}));
vi.mock("../supabase",()=>({supabase:{from(table:string){
  let rows:any[]=[];
  const chain:any={
    select:()=>{rows=[...(state.db.get(table)?.values() || [])];return chain;},
    eq:(key:string,value:unknown)=>{rows=rows.filter(row=>row[key]===value);return chain;},
    order:()=>chain,range:async(start:number,end:number)=>({error:null,data:rows.slice(start,end+1)}),
    limit:async(limit:number)=>({error:null,data:rows.slice(0,limit)}),
    maybeSingle:async()=>({error:null,data:rows[0] || null}),
  }; return chain;
}}}));
vi.mock("../cloud-sync",()=>({
  readQueuedRows:(table:string,tenantId:string)=>(state.pending.get(table)||[]).filter(row=>row.tenant_id===tenantId),
  queueUpsert:async(table:string, rows:any[], _key:string, _announce:boolean, options:any = {})=>{
    state.calls.push({table,rows,options});
    if(state.failed){state.pending.set(table,rows);return false;}
    const existing=state.db.get(table)||new Map();state.db.set(table,existing);
    for(const row of rows){const id=row.id||row.tenant_id;if(options.ignoreDuplicates&&existing.has(id))continue;existing.set(id,row);}
    return true;
  }
}));
import { commitGlassPaymentCloud, fetchGlassCloud, syncGlassCloud, orderToRow } from "../glass-store";
import { starterSupplierPrices, normalizeGlassOrder, duplicateGlassOrder, resetDraftPriceOnSpecificationChange, glassOrderMutationProblem, glassPaymentProblem, hasRecordedGlassCost, type GlassOrderPayment } from "../glass-order";
import { summarizeHome } from "../home-summary";
import { DEFAULT_WORKSHOP_SETTINGS } from "../workshop-settings";
const tenant="11111111-1111-4111-8111-111111111111", orderId="22222222-2222-4222-8222-222222222222";
const oldDate="2026-12-26T00:00:00.000Z", newDate="2026-12-27T00:00:00.000Z";
const order=normalizeGlassOrder({id:orderId,orderStatus:"ordered",issuedAt:oldDate,unitPriceOverride:1000,lines:[{widthMm:1000,heightMm:1000,quantity:1}],createdAt:oldDate,updatedAt:oldDate});
const payment:GlassOrderPayment={id:"33333333-3333-4333-8333-333333333333",orderId,amount:1000,paidAt:"2026-12-26",method:"Nakit",note:"",updatedAt:oldDate};
const prices=starterSupplierPrices(oldDate,"fixture");
const bundle={orders:[order],payments:[payment],prices,workshop:DEFAULT_WORKSHOP_SETTINGS};
function useStorage(map=new Map<string,string>()){
  vi.stubGlobal("localStorage",{getItem:(key:string)=>map.get(key)||null,setItem:(key:string,value:string)=>map.set(key,value)});
  return map;
}
beforeEach(()=>{state.db.clear();state.pending.clear();state.calls.length=0;state.failed=false;useStorage();});
describe("glass sync and financial acknowledgement",()=>{
  it("does not send stale unchanged prices or payments when another device changes an order",async()=>{
    const a=useStorage();expect(await syncGlassCloud(tenant,bundle)).toBe(true);
    const b=useStorage();await fetchGlassCloud(tenant);
    useStorage(a);
    expect(await syncGlassCloud(tenant,{...bundle,prices:prices.map((p,i)=>i===0?{...p,pricePerM2:2200,updatedAt:newDate}:p),payments:[{...payment,isDeleted:true,updatedAt:newDate}]})).toBe(true);
    useStorage(b);state.calls.length=0;
    expect(await syncGlassCloud(tenant,{...bundle,orders:[{...order,deliveryDate:"2026-12-28",updatedAt:newDate}]})).toBe(true);
    expect(state.calls.map(c=>c.table)).toEqual(["glass_orders"]);
    expect([...state.db.get("glass_supplier_prices")!.values()].some(row=>row.price_per_m2===2200)).toBe(true);
    expect(state.db.get("glass_order_payments")!.get(payment.id).is_deleted).toBe(true);
  });
  it("attempts real writes even without an online probe and reports queued failure",async()=>{
    state.failed=true;
    expect(await syncGlassCloud(tenant,bundle)).toBe(false);
    expect(state.calls.some(c=>c.table==="glass_order_payments")).toBe(true);
    expect(state.calls.every(c=>!c.options.bestEffort)).toBe(true);
    expect(state.pending.get("glass_order_payments")).toHaveLength(1);
  });
  it("does not replace a queued issue with the previous draft snapshot",async()=>{
    const draft={...order,orderStatus:"draft" as const,issuedAt:null,unitPriceOverride:null};
    const queued=orderToRow(tenant,{...order,updatedAt:newDate});
    state.pending.set("glass_orders",[queued]);
    expect(await syncGlassCloud(tenant,{...bundle,orders:[draft],payments:[]})).toBe(false);
    expect(state.calls.some(c=>c.table==="glass_orders")).toBe(false);
    expect(state.pending.get("glass_orders")?.[0].order_status).toBe("ordered");
  });
  it("requires cloud confirmation and blocks a second unacknowledged payment on same order",async()=>{
    state.failed=true;
    expect(await commitGlassPaymentCloud(tenant,payment)).toBeNull();
    state.calls.length=0;
    expect(await commitGlassPaymentCloud(tenant,{...payment,id:"44444444-4444-4444-8444-444444444444"})).toBeNull();
    expect(state.calls).toHaveLength(0);
    state.failed=false;state.pending.clear();await fetchGlassCloud(tenant);
    expect((await commitGlassPaymentCloud(tenant,payment))?.id).toBe(payment.id);
  });
  it("fetches every page of supplier history",async()=>{
    const map=new Map<string,any>();
    for(let i=0;i<203;i++){const id="row"+i;map.set(id,{id,tenant_id:tenant,spec_key:id,label:id,glass_color:"Şeffaf",glass_feature:"8mm Temperli",price_per_m2:i+1,updated_at:oldDate});}
    state.db.set("glass_supplier_prices",map);
    expect((await fetchGlassCloud(tenant)).prices).toHaveLength(203);
  });
});
describe("historical glass order model",()=>{
  it("freezes issued measure, VAT, rate and quote attribution",()=>{
    expect(glassOrderMutationProblem(order,{...order,lines:[{...order.lines[0],quantity:2}]},[payment])).not.toBeNull();
    expect(glassOrderMutationProblem(order,{...order,unitPriceOverride:2000},[payment])).not.toBeNull();
    expect(glassOrderMutationProblem(order,{...order,vatEnabled:true},[])).not.toBeNull();
    expect(glassOrderMutationProblem(order,{...order,quoteId:"changed"},[])).not.toBeNull();
    expect(glassOrderMutationProblem(order,{...order,deliveryDate:"2026-12-29"},[])).toBeNull();
  });
  it("explicit unpaid reopen and one-time legacy price correction are permitted",()=>{
    const draft={...order,orderStatus:"draft" as const,issuedAt:null,unitPriceOverride:null};
    expect(glassOrderMutationProblem(order,draft,[],"normal")).not.toBeNull();
    expect(glassOrderMutationProblem(order,draft,[payment],"return")).not.toBeNull();
    expect(glassOrderMutationProblem(order,draft,[],"return")).toBeNull();
    const legacy={...order,issuedAt:null,unitPriceOverride:null};
    expect(glassOrderMutationProblem(legacy,{...legacy,unitPriceOverride:900},[payment],"legacy-price")).not.toBeNull();
    expect(glassOrderMutationProblem(legacy,{...legacy,unitPriceOverride:1200},[payment],"legacy-price")).toBeNull();
  });
  it("never carries quote/spec override or issue date into a copied or changed draft",()=>{
    const copy=duplicateGlassOrder(order,[order]);
    expect(copy.unitPriceOverride).toBeNull();expect(copy.issuedAt).toBeNull();
    const manual={...copy,unitPriceOverride:1000};
    expect(resetDraftPriceOnSpecificationChange(manual,{...manual,lines:[{...manual.lines[0],glassFeature:"4+22+4 Isıcam Temper+Rodaj"}]}).unitPriceOverride).toBeNull();
    expect(resetDraftPriceOnSpecificationChange(manual,{...manual,quoteId:"different"}).unitPriceOverride).toBeNull();
    expect(resetDraftPriceOnSpecificationChange(manual,{...manual,lines:[{...manual.lines[0],quantity:2}]}).unitPriceOverride).toBe(1000);
  });
  it("validates remaining confirmed debt and rejects partially invalid historic measure sets",()=>{
    expect(glassPaymentProblem(order,payment,[])).toBeNull();
    expect(glassPaymentProblem(order,{...payment,id:"other"},[payment])).not.toBeNull();
    expect(hasRecordedGlassCost({...order,lines:[...order.lines,{...order.lines[0],quantity:0}]},[])).toBe(false);
  });
  it("does not expose current list fallback as recorded recent home amount",()=>{
    const event=summarizeHome([],[],new Date("2026-12-27"),[{id:orderId,date:oldDate,amount:850,amountKnown:false,dateKnown:false}]).recent[0];
    expect(event.amount).toBe(0);expect(event.amountKnown).toBe(false);expect(event.detail).toContain("tarihi doğrulanmadı");
  });
});
