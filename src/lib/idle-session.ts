// Inactivity policy for this browser's current session, not an absolute session lifetime.
// Admin sessions are per tab; member sessions share their local sign-in marker across tabs.
export type IdleRole = "admin" | "member";
export const IDLE_TIMEOUT_MS: Record<IdleRole, number> = { admin: 30 * 60_000, member: 60 * 60_000 };
export const IDLE_WARNING_MS = 60_000;
export const idleStorageKey = (role: IdleRole) => "marhlab.idle.v1." + role;
export type IdleStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type IdleState = { status: "active" | "warning" | "expired"; remainingMs: number };

export function memberIdleIdentity(session: { username: string; at: string } | null) {
  return session ? session.username.toLowerCase() + ":" + session.at : "";
}

export function idleState(role: IdleRole, lastActivity: number, now: number): IdleState {
  const remainingMs = Math.max(0, IDLE_TIMEOUT_MS[role] - Math.max(0, now - lastActivity));
  return { remainingMs, status: remainingMs <= 0 ? "expired" : remainingMs <= IDLE_WARNING_MS ? "warning" : "active" };
}

export function readIdleActivity(storage: IdleStorage | null, role: IdleRole, identity: string, now: number): number | null {
  try {
    const value = JSON.parse(storage?.getItem(idleStorageKey(role)) || "null");
    if (value?.identity !== identity || typeof value.lastActivity !== "number" || !Number.isFinite(value.lastActivity) || value.lastActivity < 0) return null;
    return Math.min(value.lastActivity, now);
  } catch { return null; }
}

export function writeIdleActivity(storage: IdleStorage | null, role: IdleRole, identity: string, lastActivity: number) {
  try { storage?.setItem(idleStorageKey(role), JSON.stringify({ identity, lastActivity })); }
  catch { /* the mounted timer remains active even when persistence is unavailable */ }
}

export function clearIdleActivity(storage: IdleStorage | null, role: IdleRole, identity: string) {
  try {
    const value = JSON.parse(storage?.getItem(idleStorageKey(role)) || "null");
    if (value?.identity === identity) storage?.removeItem(idleStorageKey(role));
  } catch { /* storage unavailable */ }
}

export function idleStorage(role: IdleRole): IdleStorage | null {
  try { return role === "admin" ? window.sessionStorage : window.localStorage; }
  catch { return null; }
}

export function startIdleActivity(role: IdleRole, identity: string) {
  writeIdleActivity(idleStorage(role), role, identity, Date.now());
}
