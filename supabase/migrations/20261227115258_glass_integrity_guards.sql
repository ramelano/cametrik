-- Additive, no backfill or data deletion. Existing legacy orders retain NULL
-- issued_at, and existing overpaid/invalid historical rows remain inspectable.
-- All validation functions run as the caller; existing tenant RLS remains active.
alter table public.glass_orders add column if not exists issued_at timestamptz, add column if not exists reopened_at timestamptz;

-- Mirrors the published positive-measure calculation: round each m² line
-- to two decimals, then whole-TRY subtotal, then separately rounded VAT.
-- NULL means the recorded cost basis cannot be verified.
create or replace function public.glass_recorded_payable(
  p_lines jsonb, p_unit numeric, p_vat_enabled boolean, p_vat_rate numeric
) returns numeric
language plpgsql immutable security invoker set search_path = ''
as $$
declare
  item jsonb; w numeric; h numeric; q numeric; m2 double precision := 0; n double precision; subtotal numeric;
begin
  if p_unit is null or p_unit <= 0 or p_unit::text in ('NaN','Infinity','-Infinity')
      or p_lines is null or jsonb_typeof(p_lines) <> 'array' then return null; end if;
  if jsonb_array_length(p_lines) = 0 then return null; end if;
  for item in select value from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(item) <> 'object' then return null; end if;
    begin
      w := (item->>'widthMm')::numeric;
      h := (item->>'heightMm')::numeric;
      q := (item->>'quantity')::numeric;
    exception when invalid_text_representation or numeric_value_out_of_range then return null;
    end;
    if w is null or h is null or q is null or w::text in ('NaN','Infinity','-Infinity')
        or h::text in ('NaN','Infinity','-Infinity') or q::text in ('NaN','Infinity','-Infinity')
        or w <= 0 or h <= 0 or q < 1 or q <> trunc(q) or q > 9007199254740991 then return null; end if;
    -- Mirror JavaScript operation ordering and Math.round, including binary
    -- half-boundaries (e.g. 100 × 350 mm) rather than rounding exact numeric.
    n := (w::double precision / 1000.0::double precision) * (h::double precision / 1000.0::double precision) * q::double precision * 100.0::double precision;
    m2 := m2 + (floor(n) + case when n - floor(n) >= 0.5 then 1 else 0 end) / 100.0::double precision;
  end loop;
  n := m2 * 100.0::double precision;
  m2 := (floor(n) + case when n-floor(n) >= 0.5 then 1 else 0 end) / 100.0::double precision;
  n := m2 * p_unit::double precision;
  subtotal := (floor(n) + case when n-floor(n) >= 0.5 then 1 else 0 end)::numeric;
  if subtotal <= 0 then return null; end if;
  if p_vat_enabled then
    if p_vat_rate is null or p_vat_rate < 0 or p_vat_rate > 100 or p_vat_rate::text in ('NaN','Infinity','-Infinity') then return null; end if;
    n := subtotal::double precision * p_vat_rate::double precision / 100.0::double precision;
    return subtotal + (floor(n) + case when n-floor(n) >= 0.5 then 1 else 0 end)::numeric;
  end if;
  return subtotal;
end;
$$;
revoke all on function public.glass_recorded_payable(jsonb,numeric,boolean,numeric) from public, anon;
grant execute on function public.glass_recorded_payable(jsonb,numeric,boolean,numeric) to authenticated, service_role;

-- Older whole-snapshot clients and delayed queued rows must not resurrect an
-- old supplier rate or deleted price. A stale/equal-timestamp update is a no-op.
create or replace function public.glass_price_guard()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.id <> old.id or new.tenant_id <> old.tenant_id then
    raise exception 'Cam fiyatının firma ve kayıt kimliği değiştirilemez.' using errcode='23514';
  end if;
  if new.updated_at <= old.updated_at or (old.is_deleted and not new.is_deleted) then return old; end if;
  return new;
end;
$$;

create or replace function public.glass_order_guard()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare paid numeric; payable numeric;
begin
  if tg_op = 'INSERT' then
    if new.order_status = 'draft' then new.issued_at := null;
    elsif new.issued_at is not null and public.glass_recorded_payable(new.lines,new.unit_price_override,new.vat_enabled,new.vat_rate) is null then
      raise exception 'Siparişin geçerli ölçü ve doğrulanmış maliyeti olmalıdır.' using errcode='23514';
    end if;
    -- A legacy insert without an issue timestamp is not proof of a historical date.
    return new;
  end if;
  if new.id <> old.id or new.tenant_id <> old.tenant_id then
    raise exception 'Cam siparişinin firma ve kayıt kimliği değiştirilemez.' using errcode='23514';
  end if;
  if new.updated_at <= old.updated_at then return old; end if;
  if old.is_deleted and not new.is_deleted then return old; end if;

  if old.order_status = 'draft' then
    if new.order_status = 'draft' then new.issued_at := null;
    else
      if new.is_deleted or public.glass_recorded_payable(new.lines,new.unit_price_override,new.vat_enabled,new.vat_rate) is null then
        raise exception 'Siparişin geçerli ölçü ve doğrulanmış maliyeti olmalıdır.' using errcode='23514';
      end if;
      new.issued_at := coalesce(new.issued_at, statement_timestamp());
    end if;
    return new;
  end if;

  -- The parent row is already locked for this UPDATE. Payment insert/update
  -- obtains this same parent lock before inspecting the available balance.
  if new.is_deleted and not old.is_deleted then
    raise exception 'Verilmiş cam siparişi silinemez.' using errcode='23514';
  end if;
  if new.order_status = 'draft' then
    if new.reopened_at is null or new.reopened_at is not distinct from old.reopened_at
        or new.reopened_at < old.updated_at or new.reopened_at > new.updated_at then
      raise exception 'Verilmiş cam siparişi yalnız onaylı düzeltme işlemiyle taslağa dönebilir.' using errcode='23514';
    end if;
    if exists(select 1 from public.glass_order_payments p where p.tenant_id=old.tenant_id and p.order_id=old.id and not p.is_deleted) then
      raise exception 'Ödemesi bulunan cam siparişi taslağa çevrilemez.' using errcode='23514';
    end if;
    new.issued_at := null; new.unit_price_override := null;
    return new;
  end if;

  if row(new.order_code,new.quote_id,new.quote_code,new.customer_id,new.sale_price,new.vat_enabled,new.vat_rate,new.lines)
      is distinct from row(old.order_code,old.quote_id,old.quote_code,old.customer_id,old.sale_price,old.vat_enabled,old.vat_rate,old.lines) then
    raise exception 'Verilmiş cam siparişinin ölçü ve maliyet alanları kilitlidir.' using errcode='23514';
  end if;
  if new.issued_at is distinct from old.issued_at or new.reopened_at is distinct from old.reopened_at then
    raise exception 'Verilmiş cam siparişinin tarihi değiştirilemez.' using errcode='23514';
  end if;
  if new.unit_price_override is distinct from old.unit_price_override then
    -- Only the one-time correction of a missing legacy rate is allowed.
    payable := public.glass_recorded_payable(new.lines,new.unit_price_override,new.vat_enabled,new.vat_rate);
    select coalesce(sum(p.amount),0) into paid from public.glass_order_payments p
      where p.tenant_id=old.tenant_id and p.order_id=old.id and not p.is_deleted;
    if coalesce(old.unit_price_override,0)>0 or payable is null or payable < round(paid,2) then
      raise exception 'Verilmiş cam fiyatı değiştirilemez veya doğrulanan maliyet ödemeden düşük.' using errcode='23514';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.glass_payment_guard()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  parent public.glass_orders%rowtype;
  existing public.glass_order_payments%rowtype;
  paid numeric; payable numeric; closed_until date;
begin
  if tg_op = 'UPDATE' then
    if new.id <> old.id or new.tenant_id <> old.tenant_id or new.order_id <> old.order_id then
      raise exception 'Cam ödemesinin firma ve kayıt kimliği değiştirilemez.' using errcode='23514';
    end if;
    if new.updated_at <= old.updated_at then return old; end if;
    if old.is_deleted and not new.is_deleted then return old; end if;
    if row(new.amount,new.paid_at,new.method,new.note) is distinct from row(old.amount,old.paid_at,old.method,old.note) then
      raise exception 'Cam ödemesi değiştirilemez; izinli iptal ve yeni kayıt kullanın.' using errcode='23514';
    end if;
    if new.is_deleted = old.is_deleted then return new; end if;
  end if;

  -- All financial mutations of the same order serialize on this existing
  -- tenant-scoped parent row. RLS is checked with the caller's identity.
  select * into parent from public.glass_orders o
    where o.id=new.order_id and o.tenant_id=new.tenant_id for update;
  if not found then
    if new.is_deleted then return new; end if;
    raise exception 'Ödeme için geçerli cam siparişi bulunamadı.' using errcode='23514';
  end if;

  if tg_op = 'INSERT' then
    -- PostgreSQL executes BEFORE INSERT even on an upsert conflict. An
    -- existing immutable id is checked/handled by BEFORE UPDATE instead.
    select * into existing from public.glass_order_payments p where p.id=new.id and p.tenant_id=new.tenant_id;
    if found then
      if existing.order_id <> new.order_id then
        raise exception 'Cam ödeme kaydı başka siparişe taşınamaz.' using errcode='23514';
      end if;
      return new;
    end if;
    if new.is_deleted then return new; end if;
  end if;

  select s.finance_locked_until into closed_until from public.tenant_settings s where s.tenant_id=new.tenant_id;
  if closed_until is not null and new.paid_at <= closed_until then
    raise exception 'Kapanmış dönem cam ödemesi değiştirilemez.' using errcode='23514';
  end if;
  if new.is_deleted then return new; end if;

  payable := public.glass_recorded_payable(parent.lines,parent.unit_price_override,parent.vat_enabled,parent.vat_rate);
  if parent.is_deleted or parent.order_status = 'draft' or payable is null then
    raise exception 'Ödeme için doğrulanmış verilmiş cam siparişi gereklidir.' using errcode='23514';
  end if;
  if new.amount is null or new.amount <= 0 or new.amount <> round(new.amount,2) or new.amount::text in ('NaN','Infinity','-Infinity') then
    raise exception 'Cam ödeme tutarı geçersiz.' using errcode='23514';
  end if;
  select coalesce(sum(p.amount),0) into paid from public.glass_order_payments p
    where p.tenant_id=new.tenant_id and p.order_id=new.order_id and not p.is_deleted and p.id<>new.id;
  if round(paid,2)+new.amount > payable then
    raise exception 'Cam ödemesi kalan borcu aşamaz; güncel borcu tekrar kontrol edin.' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function public.glass_price_guard() from public, anon;
revoke all on function public.glass_order_guard() from public, anon;
revoke all on function public.glass_payment_guard() from public, anon;
grant execute on function public.glass_price_guard() to authenticated, service_role;
grant execute on function public.glass_order_guard() to authenticated, service_role;
grant execute on function public.glass_payment_guard() to authenticated, service_role;

drop trigger if exists glass_price_integrity_guard on public.glass_supplier_prices;
create trigger glass_price_integrity_guard before update on public.glass_supplier_prices
for each row execute function public.glass_price_guard();
drop trigger if exists glass_order_integrity_guard on public.glass_orders;
create trigger glass_order_integrity_guard before insert or update on public.glass_orders
for each row execute function public.glass_order_guard();
drop trigger if exists glass_payment_integrity_guard on public.glass_order_payments;
create trigger glass_payment_integrity_guard before insert or update on public.glass_order_payments
for each row execute function public.glass_payment_guard();

create or replace function public.glass_workshop_guard()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.tenant_id <> old.tenant_id then
    raise exception 'Atölye ayarının firma kimliği değiştirilemez.' using errcode='23514';
  end if;
  if new.updated_at <= old.updated_at then return old; end if;
  return new;
end;
$$;
revoke all on function public.glass_workshop_guard() from public, anon;
grant execute on function public.glass_workshop_guard() to authenticated, service_role;
drop trigger if exists glass_workshop_integrity_guard on public.workshop_settings;
create trigger glass_workshop_integrity_guard before update on public.workshop_settings
for each row execute function public.glass_workshop_guard();

-- The member app only uses is_deleted tombstones. Physical deletion is
-- deliberately not an authenticated Data API operation; service-role tenant
-- lifecycle/admin cleanup and tenant FK cascades remain available.
revoke delete on public.glass_supplier_prices, public.glass_orders, public.glass_order_payments from authenticated;
