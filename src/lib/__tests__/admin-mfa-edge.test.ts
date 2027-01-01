import { describe, expect, it, vi } from "vitest";
import { build } from "esbuild";
import { decodeTotpSecret, totpAtCounter } from "../../../supabase/functions/admin-audit-log/admin-mfa";

describe("actual admin Edge authentication handler with networkless fixtures",()=>{
  it("rejects old password-only sessions after enforcement and rejects invalid, replayed and unavailable codes",async()=>{
    const env = new Map<string,string>([
      ["SUPABASE_URL","https://fixture.invalid"],
      ["SUPABASE_SERVICE_ROLE_KEY","fixture-only"],
      ["MARHLAB_ADMIN_PASSWORD","synthetic-fixture-password"],
      ["MARHLAB_ADMIN_USERNAME","marhlab-admin"],
      ["MARHLAB_AUDIT_SECRET","synthetic-fixture-hmac"],
      ["MARHLAB_ADMIN_TOTP_SECRET","GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"],
    ]);
    const replay = new Map<string,number>();
    let limiterAvailable = true;
    let replayAvailable = true;
    let handler: (req: Request)=>Promise<Response>;
    vi.stubGlobal("Deno", {env:{get:(name:string)=>env.get(name)},serve:(fn:typeof handler)=>{handler=fn;}});
    vi.stubGlobal("__fixtureMfaDb", {
      from:(table:string)=>{
        if(table!=="admin_session_control") throw Error("unexpected data access");
        return {select:()=>({eq:()=>({single:async()=>({data:{epoch:1},error:null})})})};
      },
      rpc:async(name:string,args:any)=>{
        if(name==="marhlab_rate_limit_hit") return {data:limiterAvailable ? true : null,error:limiterAvailable ? null : {}};
        if(name==="marhlab_admin_mfa_claim"){
          if(!replayAvailable)return {error:{}};
          const old=replay.get(args.p_key)??-1;
          if(args.p_counter<=old)return {data:false,error:null};
          replay.set(args.p_key,args.p_counter);
          return {data:true,error:null};
        }
        throw Error("unexpected RPC");
      },
    });
    const built=await build({
      entryPoints:[decodeURIComponent(new URL("../../../supabase/functions/admin-audit-log/index.ts",import.meta.url).pathname).replace(/^\/(?=[A-Za-z]:\/)/, "")],
      bundle:true,write:false,platform:"node",format:"iife",
      plugins:[{name:"fixture-supabase",setup(b){
        b.onResolve({filter:/^https:\/\/esm\.sh\/.*$/},()=>({path:"fixture-db",namespace:"fixture"}));
        b.onLoad({filter:/.*/,namespace:"fixture"},()=>({contents:"export const createClient = () => globalThis.__fixtureMfaDb;"}));
      }}],
    });
    try {
      new Function(built.outputFiles[0].text)();
      const request=async(operation:string,params:Record<string,unknown>={},token?:string)=>{
        const response=await handler(new Request("https://fixture.invalid",{method:"POST",headers:{"Content-Type":"application/json",...(token ? {Authorization:"Bearer "+token}:{}),"x-forwarded-for":"192.0.2."+Math.floor(1+Math.random()*250)},body:JSON.stringify({operation,...params})}));
        return {status:response.status,body:await response.json()};
      };
      const auth=(otp?:string)=>request("authenticate",{username:"marhlab-admin",password:"synthetic-fixture-password",...(otp ? {otp}:{})});
      const old=await auth(); expect(old.status).toBe(200); expect(old.body.mfa_verified).toBe(false);
      expect((await request("unknown_fixture",{},old.body.token)).body.error).toBe("invalid_operation");
      env.set("MARHLAB_ADMIN_MFA_MODE","setup");
      env.set("MARHLAB_ADMIN_TOTP_SECRET","malformed");
      expect((await auth()).status).toBe(200);
      expect((await request("unknown_fixture",{},old.body.token)).body.error).toBe("invalid_operation");
      expect((await auth("123456")).body.error).toBe("admin_mfa_config");
      env.set("MARHLAB_ADMIN_TOTP_SECRET","GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
      expect((await auth()).status).toBe(200);
      const now=Math.floor(Date.now()/30000);
      const code=await totpAtCounter(decodeTotpSecret(env.get("MARHLAB_ADMIN_TOTP_SECRET")!),now);
      const invalid=code==="000000"?"000001":"000000";
      expect((await auth(invalid)).body.error).toBe("admin_mfa_invalid");
      const verified=await auth(code);expect(verified.status).toBe(200);expect(verified.body.mfa_verified).toBe(true);
      expect((await auth(code)).body.error).toBe("admin_mfa_invalid");
      env.set("MARHLAB_ADMIN_MFA_MODE","required");
      expect((await auth()).body.error).toBe("admin_mfa_required");
      expect((await request("unknown_fixture",{},old.body.token)).body.error).toBe("admin_session_required");
      expect((await request("unknown_fixture",{},verified.body.token)).body.error).toBe("invalid_operation");
      limiterAvailable=false;
      expect((await auth(code)).body.error).toBe("admin_mfa_unavailable");
      limiterAvailable=true;
      replayAvailable=false;
      expect((await auth(code)).body.error).toBe("admin_mfa_unavailable");
      replayAvailable=true;
      env.set("MARHLAB_ADMIN_TOTP_SECRET","bad");
      expect((await auth(code)).body.error).toBe("admin_mfa_config");
      expect((await request("unknown_fixture",{},verified.body.token)).body.error).toBe("admin_session_required");
    } finally { vi.unstubAllGlobals(); }
  });
});
