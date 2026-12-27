import { afterEach, describe, expect, it, vi } from "vitest";
import { starterSupplierPrices, scopeStarterSupplierPrice, distinctSupplierPrices, updateSupplierPriceGroup, supplierPriceProblem, emptyGlassLine, resolveUnitPrice, matchSupplierPrice, type GlassSupplierPrice } from "../glass-order";
import { glassStoragePrefix, mergeSupplierPrices, readLocalGlassBundle, writeLocalGlassBundle } from "../glass-store";

const now = "2026-12-24T00:00:00.000Z";
const copied = (row: GlassSupplierPrice, id: string, changes: Partial<GlassSupplierPrice> = {}) => ({ ...row, starterSpecKey: undefined, id, updatedAt: now, ...changes });
const order = (color: string, feature: string) => ({ unitPriceOverride: null, lines: [emptyGlassLine({widthMm: 1000, heightMm: 1000, quantity: 1, glassColor: color, glassFeature: feature})] });
afterEach(() => vi.unstubAllGlobals());

describe("tenant glass price initialization", () => {
  it("generates eight stable, UUID-shaped IDs per tenant, disjoint across tenants", () => {
    const a = starterSupplierPrices(undefined, "firm_a");
    const b = starterSupplierPrices(undefined, "FIRM_A");
    const c = starterSupplierPrices(undefined, "firm_b");
    expect(a).toEqual(b);
    expect(new Set(a.map(row => row.id)).size).toBe(8);
    expect(a.every(row => /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(row.id))).toBe(true);
    expect(c.some(row => a.some(other => row.id === other.id))).toBe(false);
  });
  it("scopes even the same username's local seed to the actual tenant UUID before cloud storage", () => {
    const local = starterSupplierPrices(undefined, "same_username");
    const tenantA = "11111111-1111-4111-8111-111111111111";
    const tenantB = "22222222-2222-4222-8222-222222222222";
    const a = mergeSupplierPrices(local, [], tenantA), b = mergeSupplierPrices(local, [], tenantB);
    expect(a.map(row=>row.id)).not.toEqual(b.map(row=>row.id));
    expect(a).toEqual(mergeSupplierPrices(local, [], tenantA));
    const edited = {...local[0], pricePerM2: 926, updatedAt: now};
    expect(scopeStarterSupplierPrice(edited,tenantA).id).toBe(a[0].id);
    expect(scopeStarterSupplierPrice(edited,tenantA).pricePerM2).toBe(926);
  });
  it("does not replace an intentional empty list or mix local tenants", () => {
    const values = new Map<string,string>();
    vi.stubGlobal("localStorage", { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value:string) => values.set(key,value) });
    const a = readLocalGlassBundle("a");
    const b = readLocalGlassBundle("b");
    expect(a.prices).toHaveLength(8);
    expect(a.prices.map(p=>p.id)).not.toEqual(b.prices.map(p=>p.id));
    writeLocalGlassBundle("a", {prices:[],orders:[],payments:[]});
    expect(readLocalGlassBundle("a").prices).toEqual([]);
    expect(readLocalGlassBundle("b").prices).toEqual(b.prices);
    expect(values.has(glassStoragePrefix("a")+"glass-prices")).toBe(true);
  });
  it("does not upload untouched sample prices when tenant already has cloud records", () => {
    const local = starterSupplierPrices(undefined,"a");
    const remote = [copied(local[0], "cloud", {pricePerM2: 999}), copied(local[1], "tombstone", {isDeleted:true})];
    expect(mergeSupplierPrices(local, remote)).toEqual(remote);
    expect(mergeSupplierPrices(local, remote.map(r=>({...r,isDeleted:true})))).toEqual(remote.map(r=>({...r,isDeleted:true})));
  });
  it("retains local edits and distinct competing historical prices", () => {
    const local = starterSupplierPrices(undefined,"a");
    local[0] = {...local[0],pricePerM2: 1111, updatedAt:now};
    const remote = [copied(local[1], "remote")];
    expect(mergeSupplierPrices(local, remote)).toEqual([local[0],remote[0]]);
  });
});

describe("exact-copy display and edit grouping", () => {
  it("collapses 72 seeded catalog rows to exactly 8 without deleting underlying cloud identities", () => {
    const rows = starterSupplierPrices(undefined,"a");
    const remote = Array.from({length:9}, (_, i)=>rows.map(r=>copied(r,i+"-"+r.id))).flat();
    const merged = mergeSupplierPrices(starterSupplierPrices(undefined,"a"), remote);
    expect(merged).toHaveLength(72);
    expect(distinctSupplierPrices(merged)).toHaveLength(8);
  });
  it("retains label, spec, or price conflicts and never shows tombstones", () => {
    const base = starterSupplierPrices()[0];
    const rows = [base, copied(base,"same"), copied(base,"custom-label",{label:"Supplier B"}), copied(base,"other-spec",{specKey:"new-spec"}), copied(base,"conflict",{pricePerM2:999}), copied(base,"deleted",{isDeleted:true})];
    expect(distinctSupplierPrices(rows)).toHaveLength(4);
    expect(rows).toHaveLength(6);
  });
  it("updates/deletes only identical copies, leaving conflicting entries untouched", () => {
    const base = starterSupplierPrices()[0];
    const alias = copied(base,"alias");
    const different = copied(base,"different",{pricePerM2:1350});
    const rows = [base,alias,different];
    const changed = updateSupplierPriceGroup(rows,{...base,pricePerM2:900,updatedAt:now});
    expect(changed.map(row=>row.pricePerM2)).toEqual([900,900,1350]);
    expect(distinctSupplierPrices(changed)).toHaveLength(2);
    const deleted=updateSupplierPriceGroup(changed,{...changed[0],isDeleted:true});
    expect(deleted.map(row=>!!row.isDeleted)).toEqual([true,true,false]);
    expect(distinctSupplierPrices(deleted)).toEqual([different]);
  });
  it("does not add another identical custom price", () => {
    const base = starterSupplierPrices()[0];
    expect(updateSupplierPriceGroup([base],copied(base,"new"))).toEqual([base]);
  });
  it("drops redundant unsynced exact local copy but keeps remote alias history", () => {
    const base = starterSupplierPrices()[0];
    const remote = [copied(base,"remote"),copied(base,"remote2")];
    expect(mergeSupplierPrices([copied(base,"local")],remote)).toEqual(remote);
  });
});

describe("exact supplier lookup", () => {
  const rows = starterSupplierPrices();
  it("never invents a price for missing exact feature", () => {
    const missing = order("Şeffaf","4+22+4 Isıcam Temper+Rodaj");
    expect(matchSupplierPrice(rows,"Şeffaf","4+22+4 Isıcam Temper+Rodaj")).toBeNull();
    expect(supplierPriceProblem(missing,rows)).toBe("missing");
    expect(resolveUnitPrice(missing,rows)).toBe(0);
  });
  it("never arbitrarily chooses among conflicting rates", () => {
    const conflicting = [...rows, copied(rows[0],"other",{pricePerM2:900})];
    const exact = order(rows[0].glassColor,rows[0].glassFeature);
    expect(supplierPriceProblem(exact,conflicting)).toBe("conflict");
    expect(resolveUnitPrice(exact,conflicting)).toBe(0);
    expect(resolveUnitPrice({...exact,unitPriceOverride:925},conflicting)).toBe(925);
  });
  it("accepts identical copies and exact rate; mixed specifications require explicit input", () => {
    const exact = order(rows[0].glassColor,rows[0].glassFeature);
    expect(resolveUnitPrice(exact,[...rows,copied(rows[0],"same")])).toBe(rows[0].pricePerM2);
    const mixed = {...exact,lines:[...exact.lines,...order(rows[1].glassColor,rows[1].glassFeature).lines]};
    expect(supplierPriceProblem(mixed,rows)).toBe("mixed");
    expect(resolveUnitPrice(mixed,rows)).toBe(0);
    expect(resolveUnitPrice({...mixed,unitPriceOverride:1000},rows)).toBe(1000);
  });
});
