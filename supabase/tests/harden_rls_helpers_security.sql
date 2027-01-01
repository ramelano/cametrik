-- Metadata-only assertions for a staging database. No data reads or writes.
begin;
do $$
declare
  helper regprocedure;
  policy_count integer;
  table_name text;
begin
  if to_regprocedure('public.tenant_finance_enabled(uuid)') is not null then
    raise exception 'Finance helper remains in exposed API schema';
  end if;
  if to_regprocedure('public.current_tenant_id()') is null or
     (select prosecdef from pg_proc where oid='public.current_tenant_id()'::regprocedure) then
    raise exception 'Public identity RPC missing or still SECURITY DEFINER';
  end if;
  foreach helper in array array[
      'private.current_tenant_id()'::regprocedure,
      'private.tenant_finance_enabled(uuid)'::regprocedure,
      'public.current_tenant_id()'::regprocedure
    ] loop
    if has_function_privilege('anon', helper, 'EXECUTE') or
       not has_function_privilege('authenticated', helper, 'EXECUTE') or
       not has_function_privilege('service_role', helper, 'EXECUTE') then
      raise exception 'Unexpected function grants: %', helper;
    end if;
    if not coalesce((select 'search_path=""' = any(proconfig) from pg_proc where oid=helper),false) then
      raise exception 'Function search path not locked down: %', helper;
    end if;
  end loop;
  if has_schema_privilege('authenticated','private','USAGE') or
     has_schema_privilege('anon','private','USAGE') or
     has_schema_privilege('authenticated','private','CREATE') or
     has_schema_privilege('anon','private','CREATE') then
    raise exception 'Private schema is accessible to a client';
  end if;
  if not (select prosecdef from pg_proc where oid='private.current_tenant_id()'::regprocedure)
     or not (select prosecdef from pg_proc where oid='private.tenant_finance_enabled(uuid)'::regprocedure) then
    raise exception 'Private policy helper no longer SECURITY DEFINER';
  end if;

  -- Ensure all finance policies stay restrictive and bound to the moved helper,
  -- rather than accidentally becoming OR-ed with ownership policies.
  foreach table_name in array array[
    'finance_accounts','finance_bills','finance_cash_counts','finance_cheques',
    'finance_installments','finance_parties','finance_recurring','finance_transfers',
    'financial_transaction_tombstones','financial_transactions'
  ] loop
    if not exists (
      select 1 from pg_policies p
      where p.schemaname='public' and p.tablename=table_name
        and p.policyname='finance_feature_'||table_name and p.permissive='RESTRICTIVE'
    ) then
      raise exception 'Missing restrictive feature policy for %',table_name;
    end if;
  end loop;
  select count(distinct p.oid) into policy_count
  from pg_policy p join pg_depend d
    on d.classid='pg_policy'::regclass and d.objid=p.oid
  where d.refclassid='pg_proc'::regclass
    and d.refobjid='private.tenant_finance_enabled(uuid)'::regprocedure;
  if policy_count < 14 then
    raise exception 'Finance or receipt policies lost dependency (expected >=14, got %)',policy_count;
  end if;
end $$;
rollback;
