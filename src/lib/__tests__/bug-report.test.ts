import { describe, expect, it, vi } from "vitest";
import { bugReportContext } from "../bug-report";
import { handleMember, handleAdmin, type Ctx } from "../../../supabase/functions/admin-audit-log/extras";

const tenantA="d0fbc12f-dc1b-4d18-9f41-9e94e116ffb3";
const tenantB="d0fbc12f-dc1b-4d18-9f41-9e94e116ffb4";
const user="8bc290a0-ad88-42cd-a8a4-911e2a264aac";
const submission="a58110b2-10a7-45cd-b0da-f768d812ebaa";
const input={submission_id:submission,description:"Sentetik hata açıklaması",screen:"studio",app_version:"abcdef012345-123-1"};

function fakeContext(options: { jwt?:boolean; active?:boolean; matchUser?:boolean; allowed?:boolean } = {}) {
  const tenant = { id:tenantA, username:"sample",auth_user_id:options.matchUser===false?"other":user,is_active:options.active!==false };
  const upsert=vi.fn(async()=>({data:null,error:null}));
  const terminal = { data:[{id:submission}],error:null,count:7 };
  const query:any = { select:vi.fn(()=>query),eq:vi.fn(()=>query),order:vi.fn(()=>query),range:vi.fn(()=>Promise.resolve(terminal)),maybeSingle:vi.fn(()=>Promise.resolve({data:{id:submission},error:null})),update:vi.fn(()=>query),upsert,then:(resolve:any)=>Promise.resolve(terminal).then(resolve) };
  const service={auth:{getUser:vi.fn(async()=>({data:{user:{id:user,app_metadata:{tenant_id:tenantA}}},error:null}))},from:vi.fn((table:string)=>table==="tenants"?{select:()=>({eq:()=>({maybeSingle:async()=>({data:tenant,error:null})})})}:query)};
  const ctx:Ctx={service,req:new Request("https://example.invalid",{headers:options.jwt===false?{}:{authorization:"Bearer aaa.bbb.ccc"}}),json:(body,status=200)=>Response.json(body,{status}),fail:(code,status,detail)=>({code,status,detail}),dbFailure:e=>e,rateLimit:vi.fn(async()=>options.allowed!==false),clientIp:()=>{throw Error("PII accessed");},clientKey:async()=>{throw Error("PII accessed");},location:()=>{throw Error("PII accessed");},adminActor:"qa"};
  return {ctx,upsert,query,service};
}

describe("bug report privacy, validation and access",()=>{
  it("allows only controlled screen and build metadata",()=>{
    expect(bugReportContext("studio","test-1")).toEqual({screen:"studio",app_version:"test-1"});
    expect(bugReportContext("studio?private=secret","https://example.invalid/?token=secret")).toEqual({screen:"unknown",app_version:"unknown"});
  });
  it("binds tenant from verified JWT, ignores client-supplied identity/private fields, deduplicates",async()=>{
    const {ctx,upsert}=fakeContext();
    const response=await handleMember("member_bug_report",{...input,tenant_id:tenantB,status:"resolved",auth_user_id:"private",screenshot:"private",ip:"private"},ctx);
    expect(response?.status).toBe(200);
    expect(upsert).toHaveBeenCalledWith({...input,tenant_id:tenantA},{onConflict:"tenant_id,submission_id",ignoreDuplicates:true});
  });
  it.each([{jwt:false},{active:false},{matchUser:false},{allowed:false}])("rejects unauthenticated, inactive, mismatched or throttled members (%j)",async(options)=>{
    const {ctx,upsert}=fakeContext(options);
    const response=await handleMember("member_bug_report",input,ctx);
    expect(response?.ok).toBe(false);expect(upsert).not.toHaveBeenCalled();
  });
  it.each([{description:"short"},{description:"a".repeat(2001)},{screen:"studio?q=secret"},{app_version:"token/url"},{submission_id:"bad"}])("rejects invalid payload (%j)",async(patch)=>{
    const {ctx,upsert}=fakeContext();
    const response=await handleMember("member_bug_report",{...input,...patch},ctx);
    expect(response?.status).toBe(400);expect(upsert).not.toHaveBeenCalled();
  });
  it("member ops cannot list or update other reports",async()=>{
    const {ctx,upsert}=fakeContext();
    expect((await handleMember("member_bug_reports_list",{},ctx))?.status).toBe(400);
    expect(await handleMember("bug_reports_list",{},ctx)).toBeNull();
    expect(upsert).not.toHaveBeenCalled();
  });
  it("admin list provides paginated reports and separate new count; status writes only accepted values",async()=>{
    const {ctx,query}=fakeContext();
    const list=await handleAdmin("bug_reports_list",{status:"in_review",offset:50},ctx);
    expect(await list?.json()).toMatchObject({ok:true,new_count:7});
    expect(query.eq).toHaveBeenCalledWith("status","in_review");
    expect(query.eq).toHaveBeenCalledWith("status","new");
    expect(query.range).toHaveBeenCalledWith(50,99);
    expect((await handleAdmin("bug_report_update",{id:submission,status:"hidden"},ctx))?.status).toBe(400);
    expect(query.update).not.toHaveBeenCalled();
    expect((await handleAdmin("bug_report_update",{id:submission,status:"resolved",tenant_id:tenantB},ctx))?.status).toBe(200);
    expect(query.update).toHaveBeenCalledWith({status:"resolved",updated_at:expect.any(String)});
  });
});
