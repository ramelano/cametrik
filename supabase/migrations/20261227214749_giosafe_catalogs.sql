-- Private Winnice pricing: no commercial values are included in migrations,
-- public frontend bundles or repository. Seed the singleton privately only via
-- authorized service_role/admin after the app rollout has been approved.
begin;

create table public.giosafe_catalog_defaults (
  id boolean primary key default true check (id),
  payload jsonb not null,
  updated_at timestamptz not null default clock_timestamp(),
  constraint giosafe_defaults_payload_shape check (coalesce(
    jsonb_typeof(payload) = 'object'
    and payload->'version' = '1'::jsonb
    and payload->>'currency' = 'TRY'
    and jsonb_typeof(payload->'sourceDate') = 'string'
    and jsonb_typeof(payload->'finishes') = 'object'
    and jsonb_typeof(payload->'finishes'->'Eloksal') = 'array'
    and jsonb_typeof(payload->'finishes'->'Bronz') = 'array'
    and jsonb_typeof(payload->'finishes'->'Antrasit Gri') = 'array'
    and jsonb_typeof(payload->'finishes'->'Pres') = 'array'
    and jsonb_typeof(payload->'finishes'->'RAL') = 'array'
    and jsonb_typeof(payload->'glass') = 'array'
    and octet_length(payload::text) <= 1048576, false))
);
create table public.tenant_giosafe_catalogs (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default clock_timestamp(),
  constraint giosafe_override_payload_shape check (coalesce(
    jsonb_typeof(payload) = 'object'
    and payload->'version' = '1'::jsonb
    and payload->>'currency' = 'TRY'
    and jsonb_typeof(payload->'sourceDate') = 'string'
    and jsonb_typeof(payload->'finishes') = 'object'
    and jsonb_typeof(payload->'finishes'->'Eloksal') = 'array'
    and jsonb_typeof(payload->'finishes'->'Bronz') = 'array'
    and jsonb_typeof(payload->'finishes'->'Antrasit Gri') = 'array'
    and jsonb_typeof(payload->'finishes'->'Pres') = 'array'
    and jsonb_typeof(payload->'finishes'->'RAL') = 'array'
    and jsonb_typeof(payload->'glass') = 'array'
    and octet_length(payload::text) <= 1048576, false))
);

alter table public.giosafe_catalog_defaults enable row level security;
alter table public.tenant_giosafe_catalogs enable row level security;
-- Explicit grants prevent both legacy automatic exposure and new opt-in defaults.
revoke all on public.giosafe_catalog_defaults, public.tenant_giosafe_catalogs from public, anon, authenticated, service_role;
grant select on public.giosafe_catalog_defaults to authenticated;
grant select, delete on public.tenant_giosafe_catalogs to authenticated;
grant insert (tenant_id,payload), update (payload) on public.tenant_giosafe_catalogs to authenticated;
grant select, insert, update, delete on public.giosafe_catalog_defaults, public.tenant_giosafe_catalogs to service_role;

-- Existing current_tenant_id() maps auth.uid() to an active firm, never user_metadata.
-- An ordinary authenticated account with no active firm is not allowed even to read defaults.
create policy active_firm_read_giosafe_defaults on public.giosafe_catalog_defaults
  for select to authenticated using ((select public.current_tenant_id()) is not null);
create policy own_giosafe_override_select on public.tenant_giosafe_catalogs
  for select to authenticated using (tenant_id = (select public.current_tenant_id()));
create policy own_giosafe_override_insert on public.tenant_giosafe_catalogs
  for insert to authenticated with check (tenant_id = (select public.current_tenant_id()));
create policy own_giosafe_override_update on public.tenant_giosafe_catalogs
  for update to authenticated using (tenant_id = (select public.current_tenant_id()))
  with check (tenant_id = (select public.current_tenant_id()));
create policy own_giosafe_override_delete on public.tenant_giosafe_catalogs
  for delete to authenticated using (tenant_id = (select public.current_tenant_id()));

-- Database-owned monotonic version for optimistic concurrency. The client
-- supplies the expected old version in UPDATE/DELETE filters, never a new one.
-- Both scoped authenticated writes and admin seed updates use the trigger.
create function public.stamp_giosafe_catalog_version()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.updated_at := clock_timestamp();
  else
    new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  end if;
  return new;
end;
$$;
revoke all on function public.stamp_giosafe_catalog_version() from public, anon, authenticated, service_role;
grant execute on function public.stamp_giosafe_catalog_version() to authenticated, service_role;
create trigger stamp_giosafe_defaults_version before insert or update on public.giosafe_catalog_defaults
  for each row execute function public.stamp_giosafe_catalog_version();
create trigger stamp_giosafe_override_version before insert or update on public.tenant_giosafe_catalogs
  for each row execute function public.stamp_giosafe_catalog_version();

commit;
