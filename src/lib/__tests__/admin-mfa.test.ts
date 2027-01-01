import { describe, expect, it } from "vitest";
import { decodeTotpSecret, matchingCounter, mfaMode, sessionMfaAllowed, totpAtCounter } from "../../../supabase/functions/admin-audit-log/admin-mfa";
import { newPasswordProblem } from "../../../supabase/functions/admin-audit-log/password-policy";

const TEST_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"; // public RFC 6238 test vector, NEVER an actual credential
const secret = decodeTotpSecret(TEST_SECRET);
describe("admin TOTP protocol", () => {
  it.each([[59,"287082"],[1111111109,"081804"],[1111111111,"050471"],[1234567890,"005924"],[2000000000,"279037"],[20000000000,"353130"]])("matches RFC 6238 SHA-1 vector %s",async (seconds, code)=>{
    expect(await totpAtCounter(secret, Math.floor(Number(seconds)/30))).toBe(code);
  });
  it("accepts at most one adjacent time slot", async()=>{
    const now = 90000, counter = 3;
    for (const c of [2, 3, 4]) expect(await matchingCounter(secret,await totpAtCounter(secret,c),now)).toBe(c);
    for (const c of [1,5]) expect(await matchingCounter(secret,await totpAtCounter(secret,c),now)).toBeNull();
    expect(await matchingCounter(secret,"1234567",now)).toBeNull();
    expect(await matchingCounter(secret,123456,now)).toBeNull();
  });
  it("rejects malformed/short keys and noncanonical padding",()=>{
    expect(()=>decodeTotpSecret("ABCD")).toThrow();
    expect(()=>decodeTotpSecret(TEST_SECRET+"B")).toThrow();
    expect(()=>decodeTotpSecret(TEST_SECRET.replace("G","0"))).toThrow();
    expect(new TextDecoder().decode(secret)).toBe("12345678901234567890");
  });
});
describe("staged configuration",()=>{
  it("preserves previous login until owner opts into enforcement",()=>{
    expect(mfaMode("")).toBe("off");
    expect(mfaMode("setup")).toBe("setup");
    expect(mfaMode("required")).toBe("required");
    expect(()=>mfaMode("typo")).toThrow();
    expect(sessionMfaAllowed("off",undefined,null)).toBe(true);
    expect(sessionMfaAllowed("setup",undefined,"binding")).toBe(true);
    expect(sessionMfaAllowed("required",undefined,"binding")).toBe(false);
    expect(sessionMfaAllowed("required","old-binding","binding")).toBe(false);
    expect(sessionMfaAllowed("required","binding","binding")).toBe(true);
    expect(sessionMfaAllowed("required","binding",null)).toBe(false);
  });
});
describe("new password controls",()=>{
  it("accepts passphrases and rejects short, oversized, and repeated passwords",()=>{
    expect(newPasswordProblem("Synthetic phrase with spaces")).toBe("");
    expect(newPasswordProblem("short")).toContain("15");
    expect(newPasswordProblem("a".repeat(15))).toContain("Tahmin");
    expect(newPasswordProblem("A".repeat(70)+"🤖")).toContain("72 UTF-8");
  });
});
