-- Additive guard: stale/old clients cannot issue an unverified new glass order.
-- Existing issued/received historical records, prices and payments are untouched.
-- This validates recorded review metadata and the exact row fingerprint, not the
-- physical accuracy or authenticity of a customer's external technical source.
-- Live quote freshness and facade count are additionally checked by the app.
create or replace function public.glass_measure_review_gate()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  line jsonb;
  review jsonb;
  fingerprint jsonb;
  source text;
  first_source text;
begin
  -- AFTER trigger avoids validating INSERT attempts that become ON CONFLICT UPDATE.
  -- Historical issued rows may still be received or have permitted legacy corrections.
  if new.order_status = 'draft' then return new; end if;
  if tg_op = 'UPDATE' then
    if old.order_status <> 'draft' then return new; end if;
  end if;
  if new.is_deleted or new.lines is null or jsonb_typeof(new.lines) <> 'array' then
    raise exception 'Cam siparişi için gerçek kesim ölçüsü doğrulaması gerekli.' using errcode='23514';
  end if;
  if jsonb_array_length(new.lines) < 1 then
    raise exception 'Cam siparişi için en az bir doğrulanmış kesim satırı gerekli.' using errcode='23514';
  end if;
  for line in select value from jsonb_array_elements(new.lines) loop
    review := line->'measureReview';
    if not coalesce(line->>'measureSource' in ('manual','document'), false)
       or jsonb_typeof(review) is distinct from 'object'
       or jsonb_typeof(review->'evidence') is distinct from 'string'
       or jsonb_typeof(review->'fingerprint') is distinct from 'string'
       or jsonb_typeof(review->'quoteFingerprint') is distinct from 'string'
       or char_length(btrim(review->>'evidence')) not between 5 and 300 then
      raise exception 'Her cam satırı gerçek teknik kaynaktan doğrulanmalıdır.' using errcode='23514';
    end if;
    source := review->>'quoteFingerprint';
    if (coalesce(new.quote_id,'') <> '' and source = '')
       or (coalesce(new.quote_id,'') = '' and source <> '')
       or (first_source is not null and first_source <> source) then
      raise exception 'Cam satırı bağlı teklif doğrulaması geçerli değil.' using errcode='23514';
    end if;
    first_source := source;
    begin
      fingerprint := (review->>'fingerprint')::jsonb;
    exception when invalid_text_representation then
      raise exception 'Cam satırının ölçü doğrulaması geçerli değil.' using errcode='23514';
    end;
    if fingerprint is distinct from jsonb_build_array(new.id::text,coalesce(new.quote_id,''),line->'id',
      line->'widthMm',line->'heightMm',line->'quantity',line->'glassColor',line->'glassFeature',
      line->'note',line->'holeNote',line->'measureSource') then
      raise exception 'Cam ölçüsü veya cam özelliği değişmiş; yeniden gerçek kesim ölçüsü doğrulayın.' using errcode='23514';
    end if;
  end loop;
  -- Existing order trigger validates payable on transition; new inserts need a
  -- valid payable as well, including attempts to omit issued_at as old clients did.
  if public.glass_recorded_payable(new.lines,new.unit_price_override,new.vat_enabled,new.vat_rate) is null then
    raise exception 'Cam siparişinin doğrulanmış maliyeti gerekli.' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function public.glass_measure_review_gate() from public, anon;
grant execute on function public.glass_measure_review_gate() to authenticated, service_role;
drop trigger if exists glass_measure_review_gate on public.glass_orders;
create trigger glass_measure_review_gate after insert or update on public.glass_orders
for each row execute function public.glass_measure_review_gate();
