-- Run only on an isolated, disposable PostgreSQL instance with the migration applied.
begin;
do $$
declare firstkey text := repeat('A', 43); secondkey text := repeat('B', 43);
begin
  if has_function_privilege('anon', 'public.marhlab_admin_mfa_claim(text,bigint)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.marhlab_admin_mfa_claim(text,bigint)', 'EXECUTE')
    or not has_function_privilege('service_role', 'public.marhlab_admin_mfa_claim(text,bigint)', 'EXECUTE')
  then raise exception 'MFA replay claim privilege violation'; end if;
  if not public.marhlab_admin_mfa_claim(firstkey,100) then raise exception 'first use rejected'; end if;
  if public.marhlab_admin_mfa_claim(firstkey,100) then raise exception 'replay allowed'; end if;
  if public.marhlab_admin_mfa_claim(firstkey,99) then raise exception 'older code allowed'; end if;
  if not public.marhlab_admin_mfa_claim(firstkey,101) then raise exception 'next code rejected'; end if;
  if not public.marhlab_admin_mfa_claim(secondkey,100) then raise exception 'new key rejected'; end if;
  if public.marhlab_admin_mfa_claim(firstkey,101) then raise exception 'old key replay allowed after rotation'; end if;
  if public.marhlab_admin_mfa_claim('invalid',100) or public.marhlab_admin_mfa_claim(firstkey,-1) then raise exception 'invalid input allowed'; end if;
end $$;
rollback;
