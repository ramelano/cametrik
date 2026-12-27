-- Run only against a migrated, disposable test database.
-- The edge function is the sole gateway; no member or anon role can directly
-- inspect, fabricate, edit, or delete a report, even one from its own tenant.
begin;
do $$
declare role_name text; privilege_name text;
begin
  if not (select relrowsecurity from pg_class where oid = 'public.bug_reports'::regclass) then
    raise exception 'bug_reports RLS is disabled';
  end if;
  foreach role_name in array array['anon','authenticated'] loop
    foreach privilege_name in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
      if has_table_privilege(role_name, 'public.bug_reports', privilege_name) then
        raise exception '% unexpectedly has % on bug_reports', role_name, privilege_name;
      end if;
    end loop;
  end loop;
  foreach privilege_name in array array['SELECT','INSERT','UPDATE'] loop
    if not has_table_privilege('service_role','public.bug_reports',privilege_name) then
      raise exception 'service_role lacks % on bug_reports', privilege_name;
    end if;
  end loop;
end $$;
rollback;
