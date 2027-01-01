-- Move privileged RLS lookups out of the exposed API schema.
-- Preserve policy dependencies: ALTER ... SET SCHEMA retains the function OID.
-- Keep the GioSafe client's current_tenant_id RPC unchanged using an INVOKER
-- SQL-standard body (pre-bound at definition time, not a runtime schema lookup).
-- No table data, grants on tables, or unrelated schemas are modified.
begin;

-- The existing private schema also stores security internals. Do not grant
-- broader schema access just to allow execution of the two bound RLS helpers.
do $$
begin
  if to_regnamespace('private') is null then
    raise exception 'Required private schema is missing';
  end if;
  if has_schema_privilege('anon', 'private', 'USAGE')
     or has_schema_privilege('authenticated', 'private', 'USAGE')
     or has_schema_privilege('anon', 'private', 'CREATE')
     or has_schema_privilege('authenticated', 'private', 'CREATE') then
    raise exception 'Unexpected client privileges on private schema; review before migration';
  end if;
end $$;

alter function public.current_tenant_id() set schema private;
alter function public.tenant_finance_enabled(uuid) set schema private;

-- Continue resolving exclusively from the platform-verified Auth identity.
-- Keep legacy NULL is_active behavior for compatibility.
create or replace function private.current_tenant_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.id
  from public.tenants t
  where t.auth_user_id = auth.uid()
    and coalesce(t.is_active, true)
  limit 1
$$;

-- Do not reveal another tenant's feature flag, even if a future policy or
-- wrapper accidentally supplies a different tenant ID. Preserve the historic
-- missing-feature-row default only for the caller's own active tenant.
create or replace function private.tenant_finance_enabled(p_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_tenant = (select private.current_tenant_id()) then
      coalesce((select f.finance_enabled from public.tenant_features f
                where f.tenant_id = p_tenant), true)
    else false
  end
$$;

revoke all on function private.current_tenant_id() from public, anon;
revoke all on function private.tenant_finance_enabled(uuid) from public, anon;
-- Existing RLS policies require EXECUTE; they are already bound to the moved
-- OIDs and need no schema USAGE. Keep service_role's existing executable grant.
grant execute on function private.current_tenant_id() to authenticated, service_role;
grant execute on function private.tenant_finance_enabled(uuid) to authenticated, service_role;

-- The public API must still support rpc('current_tenant_id'). This wrapper
-- itself runs as the caller and exposes no arbitrary tenant input. PostgreSQL
-- 14+ parses the RETURN expression at creation time, so a caller does not
-- need access to the private schema (the helper's EXECUTE grant is sufficient).
create function public.current_tenant_id()
returns uuid
language sql
stable
security invoker
set search_path = ''
return private.current_tenant_id();

revoke all on function public.current_tenant_id() from public, anon;
grant execute on function public.current_tenant_id() to authenticated, service_role;

-- The finance feature helper was never a client RPC; no public wrapper.
notify pgrst, 'reload schema';

commit;
