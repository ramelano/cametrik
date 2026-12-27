import { describe, expect, it } from "vitest";
import { IDLE_TIMEOUT_MS, IDLE_WARNING_MS, idleState, idleStorageKey, readIdleActivity, writeIdleActivity, clearIdleActivity, memberIdleIdentity, type IdleStorage } from "../idle-session";
const memory = (): IdleStorage => {
  const data = new Map<string,string>();
  return { getItem: key => data.get(key) ?? null, setItem: (key,value) => { data.set(key,value); }, removeItem: key => { data.delete(key); } };
};

describe("inactivity policy", () => {
  it("uses the approved 30 minute admin and 60 minute member deadlines", () => {
    expect(IDLE_TIMEOUT_MS).toEqual({ admin: 1_800_000, member: 3_600_000 });
    for (const role of ["admin", "member"] as const) {
      const start = 10_000, expiry = start + IDLE_TIMEOUT_MS[role];
      expect(idleState(role, start, expiry-IDLE_WARNING_MS-1).status).toBe("active");
      expect(idleState(role, start, expiry-IDLE_WARNING_MS)).toEqual({ status:"warning", remainingMs:60_000 });
      expect(idleState(role, start, expiry-1)).toEqual({ status:"warning", remainingMs:1 });
      expect(idleState(role, start, expiry)).toEqual({ status:"expired", remainingMs:0 });
      expect(idleState(role, start, expiry+300_000).status).toBe("expired");
    }
  });

  it("stores activity per current sign-in without resetting on reload", () => {
    const storage = memory();
    const identity = memberIdleIdentity({ username:"Firma", at:"2026-12-27T07:00:00Z" });
    expect(identity).toBe("firma:2026-12-27T07:00:00Z");
    writeIdleActivity(storage,"member",identity,10_000);
    expect(readIdleActivity(storage,"member",identity,3_610_000)).toBe(10_000);
    expect(idleState("member", readIdleActivity(storage,"member",identity,3_610_000)!,3_610_000).status).toBe("expired");
    expect(readIdleActivity(storage,"member","other-session",3_610_000)).toBeNull();
    expect(readIdleActivity(storage,"admin",identity,3_610_000)).toBeNull();
  });

  it("shares newer activity with the same session but never clears another session", () => {
    const storage = memory();
    writeIdleActivity(storage,"member","first",10_000);
    writeIdleActivity(storage,"member","first",20_000);
    expect(readIdleActivity(storage,"member","first",30_000)).toBe(20_000);
    writeIdleActivity(storage,"member","second",30_000);
    clearIdleActivity(storage,"member","first");
    expect(readIdleActivity(storage,"member","second",40_000)).toBe(30_000);
    clearIdleActivity(storage,"member","second");
    expect(readIdleActivity(storage,"member","second",40_000)).toBeNull();
  });

  it("handles corrupt, unavailable and future values safely", () => {
    const storage = memory();
    storage.setItem(idleStorageKey("admin"), "{bad");
    expect(readIdleActivity(storage,"admin","admin",10_000)).toBeNull();
    writeIdleActivity(storage,"admin","admin",20_000);
    expect(readIdleActivity(storage,"admin","admin",10_000)).toBe(10_000);
    expect(readIdleActivity(null,"admin","admin",10_000)).toBeNull();
    expect(() => writeIdleActivity(null,"admin","admin",10_000)).not.toThrow();
  });
});
