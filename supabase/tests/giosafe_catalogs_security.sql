-- Metadata-only security assertions; no private values, no tenant data reads.
-- Run after migration in a disposable staging project (or read-only verification).
begin;
do $$
declare table_name text; privilege_name text;
begin
  foreach table_name in array array['public.giosafe_catalog_defaults','public.tenant_giosafe_catalogs'] loop
    if not (select relrowsecurity from pg_class where oid=table_name::regclass) then raise exception 'RLS disabled: %',table_name; end if;
    foreach privilege_name in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
      if has_table_privilege('anon',table_name,privilege_name) then
        raise exception 'Anonymous privilege leaked: % %',table_name,privilege_name;
      end if;
    end loop;
    foreach privilege_name in array array['SELECT','INSERT','UPDATE','REFERENCES'] loop
      if has_any_column_privilege('anon',table_name,privilege_name) then raise exception 'Anonymous column privilege leaked: % %',table_name,privilege_name; end if;
    end loop;
    foreach privilege_name in array array['SELECT','INSERT','UPDATE','DELETE'] loop
      if not has_table_privilege('service_role',table_name,privilege_name) then raise exception 'service role access missing: % %',table_name,privilege_name; end if;
    end loop;
  end loop;
  if not has_table_privilege('authenticated','public.giosafe_catalog_defaults','SELECT') then raise exception 'Missing default read grant'; end if;
  foreach privilege_name in array array['INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
    if has_table_privilege('authenticated','public.giosafe_catalog_defaults',privilege_name) then raise exception 'Default mutation privilege leaked: %',privilege_name; end if;
  end loop;
  if not has_table_privilege('authenticated','public.tenant_giosafe_catalogs','SELECT') or
     not has_table_privilege('authenticated','public.tenant_giosafe_catalogs','DELETE') or
     not has_column_privilege('authenticated','public.tenant_giosafe_catalogs','payload','INSERT') or
     not has_column_privilege('authenticated','public.tenant_giosafe_catalogs','payload','UPDATE') or
     not has_column_privilege('authenticated','public.tenant_giosafe_catalogs','tenant_id','INSERT') then
    raise exception 'Own catalog rights missing';
  end if;
  if has_column_privilege('authenticated','public.tenant_giosafe_catalogs','tenant_id','UPDATE') or
     has_column_privilege('authenticated','public.tenant_giosafe_catalogs','updated_at','INSERT') or
     has_column_privilege('authenticated','public.tenant_giosafe_catalogs','updated_at','UPDATE') then
    raise exception 'Tenant identity or timestamp mutable';
  end if;
  if (select count(*) from pg_policies where schemaname='public' and tablename='tenant_giosafe_catalogs' and roles='{authenticated}') <> 4 then
    raise exception 'Expected exactly four authenticated tenant policies';
  end if;
  if (select count(*) from pg_policies where schemaname='public' and tablename='giosafe_catalog_defaults' and roles='{authenticated}' and cmd='SELECT') <> 1 then
    raise exception 'Expected only authenticated scoped read policy on defaults';
  end if;
end $$;
rollback;
