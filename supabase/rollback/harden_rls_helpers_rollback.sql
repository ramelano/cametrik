-- Revert only 20270101182711_harden_rls_helpers.sql.
-- Old public behavior is intentionally restored, including the previous
-- broad finance flag lookup. Use only to recover compatibility; do not leave
-- this rollback deployed as a long-term security posture.
begin;

-- Drop only the compatibility wrapper. RESTRICT is deliberate: if a later
-- migration added dependencies, abort instead of cascading away policies.
drop function public.current_tenant_id() restrict;
alter function private.current_tenant_id() set schema public;
alter function private.tenant_finance_enabled(uuid) set schema public;

create or replace function public.current_tenant_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select t.id
  from public.tenants t
  where t.auth_user_id = auth.uid()
    and coalesce(t.is_active, true)
  limit 1
$$;

create or replace function public.tenant_finance_enabled(p_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((select f.finance_enabled from public.tenant_features f
                   where f.tenant_id = p_tenant), true)
$$;

revoke all on function public.current_tenant_id() from public, anon;
revoke all on function public.tenant_finance_enabled(uuid) from public, anon;
grant execute on function public.current_tenant_id() to authenticated, service_role;
grant execute on function public.tenant_finance_enabled(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
