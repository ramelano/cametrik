-- Emergency non-destructive rollback only after the corresponding application
-- feature is disabled. Retains the private rows for an authorized recovery.
-- Do not DROP or TRUNCATE the catalog tables; this would lose firm edits.
begin;
revoke all on public.giosafe_catalog_defaults, public.tenant_giosafe_catalogs from public, anon, authenticated;
-- Explicit column privileges are separate from table privileges.
revoke insert (tenant_id,payload), update (payload) on public.tenant_giosafe_catalogs from authenticated;
commit;
-- Forward recovery: review the migration and restore ONLY its authenticated
-- SELECT/DELETE/column grants. The RLS policies remain enabled throughout.
