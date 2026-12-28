import { supabase } from "./supabase";
import { normalizeGioSafePriceCatalog, type GioSafePriceCatalog } from "./giosafe-price-catalog";

export type GioSafeCatalogSnapshot = {
  defaults: GioSafePriceCatalog | null;
  override: GioSafePriceCatalog | null;
  catalog: GioSafePriceCatalog | null;
  defaultVersion: string | null;
  overrideVersion: string | null;
};

export class GioSafeCatalogError extends Error {
  constructor(public readonly code: "auth" | "conflict" | "unavailable" | "invalid", message: string) {
    super(message); this.name = "GioSafeCatalogError";
  }
}
const authError = () => new GioSafeCatalogError("auth", "Fiyat kataloğu için aktif firma oturumu gerekli.");
const conflict = () => new GioSafeCatalogError("conflict", "Katalog başka cihazda değişmiş. Yeniden yükleyip düzenlemeyi tekrar kontrol edin.");
const unavailable = () => new GioSafeCatalogError("unavailable", "Fiyat kataloğuna ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.");
const invalid = () => new GioSafeCatalogError("invalid", "Fiyat kataloğu eksik veya geçersiz. Kaydedilmedi; katalog yöneticisiyle kontrol edin.");

function requireClient() {
  if (!supabase) throw unavailable();
  return supabase;
}
type Client = ReturnType<typeof requireClient>;

/** Verify the server's authenticated tenant, not a local username or editable JWT
 * metadata. The RLS policies independently enforce this for every table request. */
async function assertTenant(client: Client, tenantId: string) {
  if (!tenantId || !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(tenantId)) throw authError();
  const result = await client.rpc("current_tenant_id");
  if (result.error) throw mapError(result.error);
  if (String(result.data || "").toLowerCase() !== tenantId.toLowerCase()) throw authError();
}
function mapError(error: { code?: string } | null): GioSafeCatalogError {
  if (error?.code === "23505") return conflict();
  if (error?.code === "42501" || error?.code === "PGRST301" || error?.code === "PGRST303") return authError();
  if (error?.code === "23514" || error?.code === "22023") return invalid();
  return unavailable();
}
function validVersion(value: unknown): value is string {
  // Keep the exact server timestamp string (including microseconds) for compare-and-swap.
  return typeof value === "string" && value.length <= 64 && Number.isFinite(Date.parse(value));
}
function readRow(row: any): {catalog:GioSafePriceCatalog|null;version:string|null} {
  if (row == null) return {catalog:null,version:null};
  const catalog = normalizeGioSafePriceCatalog(row.payload);
  if (!catalog || !validVersion(row.updated_at)) throw invalid();
  return {catalog,version:row.updated_at};
}
function sanitizeFailure(error: unknown): never {
  // Never include private payload, headers or raw provider diagnostics in user-facing errors.
  throw error instanceof GioSafeCatalogError ? error : unavailable();
}

/** No private values in public bundles, localStorage, shared snapshot or offline
 * cache. Fetch only for an authenticated active tenant, and verify context again
 * before returning. The caller must discard results on session change. */
export async function fetchGioSafeCatalog(tenantId: string): Promise<GioSafeCatalogSnapshot> {
  try {
    const client = requireClient();
    await assertTenant(client,tenantId);
    const [defaults,override] = await Promise.all([
      client.from("giosafe_catalog_defaults").select("payload,updated_at").eq("id",true).maybeSingle(),
      client.from("tenant_giosafe_catalogs").select("payload,updated_at").eq("tenant_id",tenantId).maybeSingle(),
    ]);
    if (defaults.error || override.error) throw mapError(defaults.error || override.error);
    await assertTenant(client,tenantId);
    const base = readRow(defaults.data);
    const own = readRow(override.data);
    // New allowance defaults are inherited by legacy firm overrides only when
    // that optional field is absent. Previously saved prices remain untouched.
    const effective=own.catalog&&!own.catalog.accessoryMotorAllowance&&base.catalog?.accessoryMotorAllowance
      ? {...own.catalog,accessoryMotorAllowance:base.catalog.accessoryMotorAllowance}
      : own.catalog??base.catalog;
    return {defaults:base.catalog,override:own.catalog,catalog:effective,defaultVersion:base.version,overrideVersion:own.version};
  } catch (error) { return sanitizeFailure(error); }
}

/** A full tenant override, only from an explicit user action. No upsert: a
 * previously absent override must still be absent; a previous version must
 * still match, or the operation fails without silently overwriting another edit. */
export async function saveGioSafeCatalog(tenantId: string, catalog: GioSafePriceCatalog, expectedVersion: string | null): Promise<string> {
  try {
    const client = requireClient();
    await assertTenant(client,tenantId);
    const payload = normalizeGioSafePriceCatalog(catalog);
    if (!payload || (expectedVersion !== null && !validVersion(expectedVersion))) throw invalid();
    const result = expectedVersion === null
      ? await client.from("tenant_giosafe_catalogs").insert({tenant_id:tenantId,payload}).select("updated_at").maybeSingle()
      : await client.from("tenant_giosafe_catalogs").update({payload}).eq("tenant_id",tenantId).eq("updated_at",expectedVersion).select("updated_at").maybeSingle();
    if (result.error) throw mapError(result.error);
    if (!result.data) throw conflict();
    if (!validVersion(result.data.updated_at)) throw unavailable();
    await assertTenant(client,tenantId);
    return result.data.updated_at;
  } catch (error) { return sanitizeFailure(error); }
}

/** Revert this firm's custom tariff to the private global default. No global
 * row changes. Do not remove a newer override that appeared on a second device. */
export async function resetGioSafeCatalog(tenantId:string, expectedVersion:string|null):Promise<void> {
  try {
    const client = requireClient();
    await assertTenant(client,tenantId);
    if (expectedVersion === null) {
      const result=await client.from("tenant_giosafe_catalogs").select("updated_at").eq("tenant_id",tenantId).maybeSingle();
      if(result.error)throw mapError(result.error);
      if(result.data)throw conflict();
    }else{
      if(!validVersion(expectedVersion))throw invalid();
      const result=await client.from("tenant_giosafe_catalogs").delete().eq("tenant_id",tenantId).eq("updated_at",expectedVersion).select("updated_at").maybeSingle();
      if(result.error)throw mapError(result.error);
      if(!result.data)throw conflict();
    }
    await assertTenant(client,tenantId);
  }catch(error){return sanitizeFailure(error);}
}
