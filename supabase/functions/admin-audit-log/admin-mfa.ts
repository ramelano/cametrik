// RFC 6238 TOTP (SHA-1, 6 digits, 30 seconds), interoperable with authenticator apps.
export type AdminMfaMode = "off" | "setup" | "required";
export function mfaMode(value: string): AdminMfaMode {
  if (!value || value === "off") return "off";
  if (value === "setup" || value === "required") return value;
  throw new Error("invalid_mfa_mode");
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function decodeTotpSecret(value: string): Uint8Array {
  const normalized = value.trim().replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z2-7]{32,104}$/.test(normalized)) throw new Error("invalid_mfa_secret");
  let buffer = 0, count = 0;
  const out: number[] = [];
  for (const char of normalized) {
    buffer = (buffer << 5) | ALPHABET.indexOf(char);
    count += 5;
    if (count >= 8) { count -= 8; out.push((buffer >>> count) & 255); buffer &= (1 << count) - 1; }
  }
  // At least 160 random bits; canonical zero padding only.
  if (out.length < 20 || buffer !== 0 || Math.ceil(out.length * 8 / 5) !== normalized.length) throw new Error("invalid_mfa_secret");
  return Uint8Array.from(out);
}

export async function totpAtCounter(secret: Uint8Array, counter: number): Promise<string> {
  if (!Number.isSafeInteger(counter) || counter < 0) throw new Error("invalid_mfa_counter");
  const counterBytes = new Uint8Array(8);
  new DataView(counterBytes.buffer).setBigUint64(0, BigInt(counter), false);
  const key = await crypto.subtle.importKey("raw", new Uint8Array(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const hmac = new Uint8Array(await crypto.subtle.sign("HMAC", key, counterBytes));
  const offset = hmac[hmac.length - 1] & 15;
  const binary = ((hmac[offset] & 127) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(binary % 1000000).padStart(6, "0");
}

export async function matchingCounter(secret: Uint8Array, provided: unknown, nowMs = Date.now()): Promise<number | null> {
  if (typeof provided !== "string" || !/^\d{6}$/.test(provided)) return null;
  const current = Math.floor(nowMs / 30000);
  let matched: number | null = null;
  for (const counter of [current - 1, current, current + 1]) {
    if (counter < 0) continue;
    const expected = await totpAtCounter(secret, counter);
    let diff = 0;
    for (let index = 0; index < 6; index++) diff |= expected.charCodeAt(index) ^ provided.charCodeAt(index);
    if (diff === 0) matched = counter;
  }
  return matched;
}

/** Existing password-only sessions are intentionally invalid after enforcement. */
export function sessionMfaAllowed(mode: AdminMfaMode, claim: unknown, binding: string | null) {
  return mode !== "required" || (typeof claim === "string" && Boolean(binding) && claim === binding);
}
