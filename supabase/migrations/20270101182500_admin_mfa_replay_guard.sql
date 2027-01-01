-- Additive. Nothing is enforced until the owner opts into required MFA in Edge secrets.
begin;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.admin_mfa_replay (
  key_fingerprint text primary key,
  last_counter bigint not null check (last_counter >= 0)
);
alter table private.admin_mfa_replay enable row level security;
revoke all on table private.admin_mfa_replay from public, anon, authenticated;

-- Single atomic claim per key/counter across Edge instances (including during secret rotation).
-- Only the server-side service role can invoke it.
create or replace function public.marhlab_admin_mfa_claim(p_key text, p_counter bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_key is null or p_key !~ '^[A-Za-z0-9_-]{43}$' or p_counter is null or p_counter < 0 then
    return false;
  end if;
  insert into private.admin_mfa_replay as r (key_fingerprint, last_counter)
  values (p_key, p_counter)
  on conflict (key_fingerprint) do update set last_counter = excluded.last_counter
  where r.last_counter < excluded.last_counter;
  return found;
end;
$$;
revoke all on function public.marhlab_admin_mfa_claim(text, bigint) from public, anon, authenticated;
grant execute on function public.marhlab_admin_mfa_claim(text, bigint) to service_role;
commit;
