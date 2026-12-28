import { beforeEach, describe, expect, it, vi } from "vitest";
const api=vi.hoisted(()=>{
  const requests:{table:string;ops:unknown[][]}[]=[];
  const responses:unknown[]=[];
  return {requests,responses,rpc:vi.fn(),from:vi.fn((table:string)=>{
    const request={table,ops:[] as unknown[][]};requests.push(request);
    const query:any={};
    for(const method of ["select","eq","insert","update","delete"] as const) query[method]=(...args:unknown[])=>{request.ops.push([method,...args]);return query;};
    query.maybeSingle=()=>Promise.resolve(responses.shift());
    return query;
  })};
});
vi.mock("../supabase",()=>({supabase:{rpc:api.rpc,from:api.from}}));
// Validation is tested separately against the full commercial catalog schema.
vi.mock("../giosafe-price-catalog",()=>({normalizeGioSafePriceCatalog:(value:any)=>value?.syntheticValid===true?value:null}));

import { fetchGioSafeCatalog, saveGioSafeCatalog, resetGioSafeCatalog } from "../giosafe-catalog-store";
const tenant="11111111-1111-4111-8111-111111111111",other="22222222-2222-4222-8222-222222222222";
const v1="2099-01-01T11:00:00.123456+00:00",v2="2099-01-01T11:00:00.123457+00:00";
const defaults={syntheticValid:true,label:"test-default"} as any,override={syntheticValid:true,label:"test-override"} as any;
const result=(data:unknown,error:unknown=null)=>({data,error});

describe("private authenticated Gio-Safe catalog storage",()=>{
  beforeEach(()=>{
    api.requests.splice(0);api.responses.splice(0);api.rpc.mockReset();api.from.mockClear();
    api.rpc.mockResolvedValue(result(tenant));
  });
  it("only reads the singleton and current tenant; own override wins without editing defaults",async()=>{
    api.responses.push(result({payload:defaults,updated_at:v1}),result({payload:override,updated_at:v2}));
    expect(await fetchGioSafeCatalog(tenant)).toEqual({defaults,override,catalog:override,defaultVersion:v1,overrideVersion:v2});
    expect(api.requests).toEqual([
      {table:"giosafe_catalog_defaults",ops:[["select","payload,updated_at"],["eq","id",true]]},
      {table:"tenant_giosafe_catalogs",ops:[["select","payload,updated_at"],["eq","tenant_id",tenant]]},
    ]);
    expect(api.rpc.mock.calls).toEqual([["current_tenant_id"],["current_tenant_id"]]);
  });
  it("inherits newly added estimated allowance without replacing old custom prices",async()=>{
    const allowance={netPerSystem:123,sourceDate:"2025-01-01",sourceWidthMm:2800,sourceHeightMm:2301};
    const d={...defaults,accessoryMotorAllowance:allowance};
    api.responses.push(result({payload:d,updated_at:v1}),result({payload:override,updated_at:v2}));
    const snapshot=await fetchGioSafeCatalog(tenant);
    expect(snapshot.override).toEqual(override);
    expect(snapshot.catalog).toEqual({...override,accessoryMotorAllowance:allowance});
    const updated={...override,accessoryMotorAllowance:{...allowance,netPerSystem:200}};
    api.responses.push(result({payload:d,updated_at:v1}),result({payload:updated,updated_at:v2}));
    expect((await fetchGioSafeCatalog(tenant)).catalog).toEqual(updated);
  });
  it("represents missing rows honestly and never embeds a fabricated fallback",async()=>{
    api.responses.push(result(null),result(null));
    expect(await fetchGioSafeCatalog(tenant)).toEqual({defaults:null,override:null,catalog:null,defaultVersion:null,overrideVersion:null});
    api.responses.push(result({payload:defaults,updated_at:v1}),result(null));
    expect((await fetchGioSafeCatalog(tenant)).catalog).toEqual(defaults);
  });
  it("fails closed on missing/mismatched server tenant before reading any private rows",async()=>{
    api.rpc.mockResolvedValueOnce(result(other));
    await expect(fetchGioSafeCatalog(tenant)).rejects.toMatchObject({code:"auth"});
    expect(api.from).not.toHaveBeenCalled();
    await expect(fetchGioSafeCatalog("")).rejects.toMatchObject({code:"auth"});
    expect(api.from).not.toHaveBeenCalled();
  });
  it("discards results when server session changes mid-load",async()=>{
    api.rpc.mockResolvedValueOnce(result(tenant)).mockResolvedValueOnce(result(other));
    api.responses.push(result({payload:defaults,updated_at:v1}),result(null));
    await expect(fetchGioSafeCatalog(tenant)).rejects.toMatchObject({code:"auth"});
  });
  it("does not return malformed payload or raw provider data",async()=>{
    api.responses.push(result({payload:{invalid:true},updated_at:v1}),result(null));
    await expect(fetchGioSafeCatalog(tenant)).rejects.toMatchObject({code:"invalid"});
    api.responses.push(result(null,{code:"PGRST205",message:"private provider detail"}),result(null));
    await expect(fetchGioSafeCatalog(tenant)).rejects.toMatchObject({code:"unavailable",message:expect.not.stringContaining("private provider detail")});
  });
  it("strict insert does not upsert a competing first edit; returns exact server version",async()=>{
    api.responses.push(result({updated_at:v2}));
    expect(await saveGioSafeCatalog(tenant,override,null)).toBe(v2);
    expect(api.requests).toEqual([{table:"tenant_giosafe_catalogs",ops:[["insert",{tenant_id:tenant,payload:override}],["select","updated_at"]]}]);
    api.responses.push(result(null,{code:"23505"}));
    await expect(saveGioSafeCatalog(tenant,override,null)).rejects.toMatchObject({code:"conflict"});
  });
  it("conditional update uses unchanged microsecond timestamp and rejects stale version",async()=>{
    api.responses.push(result({updated_at:v2}));
    expect(await saveGioSafeCatalog(tenant,override,v1)).toBe(v2);
    expect(api.requests).toEqual([{table:"tenant_giosafe_catalogs",ops:[["update",{payload:override}],["eq","tenant_id",tenant],["eq","updated_at",v1],["select","updated_at"]]}]);
    api.responses.push(result(null));
    await expect(saveGioSafeCatalog(tenant,override,v1)).rejects.toMatchObject({code:"conflict"});
  });
  it("invalid edit cannot trigger a write",async()=>{
    await expect(saveGioSafeCatalog(tenant,{invalid:true} as any,null)).rejects.toMatchObject({code:"invalid"});
    expect(api.from).not.toHaveBeenCalled();
  });
  it("reset deletes only the caller's expected override; stale reset is a conflict",async()=>{
    api.responses.push(result({updated_at:v1}));
    await resetGioSafeCatalog(tenant,v1);
    expect(api.requests).toEqual([{table:"tenant_giosafe_catalogs",ops:[["delete"],["eq","tenant_id",tenant],["eq","updated_at",v1],["select","updated_at"]]}]);
    api.responses.push(result(null));
    await expect(resetGioSafeCatalog(tenant,v1)).rejects.toMatchObject({code:"conflict"});
  });
  it("reset of absent override verifies absence instead of deleting a new competing edit",async()=>{
    api.responses.push(result(null));
    await resetGioSafeCatalog(tenant,null);
    expect(api.requests).toEqual([{table:"tenant_giosafe_catalogs",ops:[["select","updated_at"],["eq","tenant_id",tenant]]}]);
    api.responses.push(result({updated_at:v2}));
    await expect(resetGioSafeCatalog(tenant,null)).rejects.toMatchObject({code:"conflict"});
  });
});
