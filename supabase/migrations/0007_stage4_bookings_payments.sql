-- Etapa 4: solicitação/aprovação, pagamento Pix retido, cancelamento com reembolso proporcional.
-- Regras vivem no banco (security definer) e são auditadas; o servidor Next só orquestra o provedor Pix.

alter table public.bookings add column expires_at timestamptz;   -- prazo de resposta (requested) ou de pagamento (approved)
alter table public.payments
  add column refund_due_cents int not null default 0 check (refund_due_cents >= 0),  -- a devolver ao passageiro (pendente no provedor)
  add column retained_cents int not null default 0 check (retained_cents >= 0);      -- parte retida após cancelamento tardio
create unique index payments_one_live_per_booking on public.payments(booking_id) where status in ('pending','held');

-- ───────────────────────── parâmetros (sugestões aprovadas; ajustáveis pelo admin) ─────────────────────────
insert into public.platform_settings(key, value) values
  ('request_ttl_hours', '12'::jsonb),
  ('min_hours_before_departure', '2'::jsonb),     -- solicitação expira, no máximo, N h antes da saída
  ('payment_ttl_hours', '2'::jsonb),              -- prazo para pagar após a aprovação (premissa a validar)
  ('refund_policy', '[{"hours_before":24,"percent":100},{"hours_before":6,"percent":50},{"hours_before":0,"percent":0}]'::jsonb),
  ('driver_cancel_refund_percent', '100'::jsonb)
on conflict (key) do nothing;

create or replace function public.setting_num(p_key text) returns numeric
language sql stable security definer set search_path = public as $$
  select (value #>> '{}')::numeric from public.platform_settings where key = p_key $$;

create or replace function public.refund_percent(p_departs timestamptz, p_now timestamptz default now()) returns int
language plpgsql stable security definer set search_path = public as $$
declare h numeric := extract(epoch from (p_departs - p_now)) / 3600; e jsonb;
begin
  for e in select x from public.platform_settings ps, jsonb_array_elements(ps.value) x where ps.key = 'refund_policy'
           order by (x ->> 'hours_before')::numeric desc loop
    if h >= (e ->> 'hours_before')::numeric then return (e ->> 'percent')::int; end if;
  end loop;
  return 0;
end $$;

-- ───────────────────────── histórico com motivo ─────────────────────────
create or replace function public.bookings_history() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.booking_status_history(booking_id, from_status, to_status, actor_id, reason)
    values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status, auth.uid(), nullif(current_setting('app.reason', true), ''));
  end if;
  return new;
end $$;

-- ───────────────────────── solicitação: prazo de resposta ─────────────────────────
create or replace function public.bookings_validate() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_trip public.trips; v_pax public.profiles; v_exp timestamptz;
begin
  select * into v_trip from public.trips where id = new.trip_id for update;
  if not found or v_trip.status <> 'published' or v_trip.departs_at <= now() then raise exception 'trip_unavailable'; end if;
  select * into v_pax from public.profiles where id = new.passenger_id;
  if v_pax.banned_at is not null then raise exception 'forbidden'; end if;
  if new.passenger_id = v_trip.driver_id then raise exception 'own_trip'; end if;
  if not public.is_verified(new.passenger_id, 'identity') then raise exception 'identity_not_verified'; end if;
  if v_trip.women_only and v_pax.gender <> 'feminino' then raise exception 'women_only'; end if;
  if exists (select 1 from public.user_blocks
             where (blocker_id = v_trip.driver_id and blocked_id = new.passenger_id)
                or (blocker_id = new.passenger_id and blocked_id = v_trip.driver_id)) then
    raise exception 'trip_unavailable';
  end if;
  if new.seats > v_trip.seats_total - public.seats_taken(new.trip_id) then raise exception 'no_seats'; end if;
  v_exp := least(now() + public.setting_num('request_ttl_hours') * interval '1 hour',
                 v_trip.departs_at - public.setting_num('min_hours_before_departure') * interval '1 hour');
  if v_exp <= now() then raise exception 'trip_unavailable'; end if;   -- saída próxima demais para solicitar
  new.expires_at := v_exp;
  new.price_cents := v_trip.price_cents;
  new.status := 'requested';
  new.passenger_contact_consent := false;
  new.driver_contact_consent := false;
  new.is_demo := v_trip.is_demo;
  return new;
end $$;

-- ───────────────────────── visibilidade: ponto de encontro só após aprovação ─────────────────────────
create or replace function public.is_trip_passenger(p_trip uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.bookings where trip_id = p_trip and passenger_id = auth.uid()
                 and status in ('approved','confirmed','boarded','completed')) $$;

-- Pagamento (inclui código Pix): só o passageiro pagador e o admin.
drop policy payments_select on public.payments;
create policy payments_select on public.payments for select to authenticated using (
  public.is_admin() or exists (select 1 from public.bookings b where b.id = booking_id and b.passenger_id = auth.uid()));

-- Visões por papel (sem telefone, sem sobrenome).
create view public.my_bookings with (security_barrier = true) as
select b.id, b.trip_id, b.status, b.seats, b.price_cents, (b.price_cents * b.seats) as total_cents, b.expires_at, b.created_at,
       b.passenger_contact_consent, b.driver_contact_consent,
       r.origin, r.destination, t.departs_at, t.status as trip_status, t.women_only,
       p.display_name as driver_first_name,
       case when b.status in ('approved','confirmed','boarded','completed') then t.meeting_point end as meeting_point,
       (select py.status from public.payments py where py.booking_id = b.id order by py.created_at desc limit 1) as payment_status
from public.bookings b
join public.trips t on t.id = b.trip_id
join public.routes r on r.id = t.route_id
join public.profiles p on p.id = t.driver_id
where b.passenger_id = auth.uid();
grant select on public.my_bookings to authenticated;

create view public.driver_booking_requests with (security_barrier = true) as
select b.id, b.trip_id, b.status, b.seats, b.price_cents, b.expires_at, b.created_at,
       b.passenger_contact_consent, b.driver_contact_consent,
       pp.display_name as passenger_first_name, pp.gender = 'feminino' as passenger_is_woman,
       (select round(avg(rt.score)::numeric, 2) from public.ratings rt where rt.ratee_id = b.passenger_id) as passenger_rating_avg,
       (select count(*)::int from public.ratings rt where rt.ratee_id = b.passenger_id) as passenger_rating_count,
       pp.created_at as passenger_member_since
from public.bookings b
join public.trips t on t.id = b.trip_id and t.driver_id = auth.uid()
join public.profiles pp on pp.id = b.passenger_id;
grant select on public.driver_booking_requests to authenticated;

-- ───────────────────────── motorista aprova/recusa ─────────────────────────
create or replace function public.driver_decide_booking(p_booking uuid, p_approve boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare b public.bookings; t public.trips; v_exp timestamptz;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then raise exception 'not_found'; end if;
  select * into t from public.trips where id = b.trip_id for update;
  if t.driver_id is distinct from auth.uid() or not public.has_access() then raise exception 'forbidden'; end if;
  if b.status <> 'requested' then raise exception 'invalid_state'; end if;
  if b.expires_at <= now() then raise exception 'request_expired'; end if;
  perform set_config('app.reason', coalesce(p_reason, ''), true);
  if not p_approve then
    update public.bookings set status = 'rejected', expires_at = null where id = b.id;
  else
    if t.status <> 'published' or t.departs_at <= now() then raise exception 'trip_unavailable'; end if;
    if b.seats > t.seats_total - public.seats_taken(t.id) then raise exception 'no_seats'; end if;
    v_exp := least(now() + public.setting_num('payment_ttl_hours') * interval '1 hour', t.departs_at - interval '30 minutes');
    if v_exp <= now() then raise exception 'too_late'; end if;
    update public.bookings set status = 'approved', expires_at = v_exp where id = b.id;
  end if;
  perform public.write_audit(case when p_approve then 'booking.approved' else 'booking.rejected' end, 'bookings', b.id::text);
end $$;

-- ───────────────────────── pagamento (somente service_role) ─────────────────────────
create or replace function public.create_payment_record(p_booking uuid, p_provider text, p_ref text, p_pix text)
returns uuid language plpgsql security definer set search_path = public as $$
declare b public.bookings; v_amount int; v_fee int; v_id uuid;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.status <> 'approved' or b.expires_at <= now() then raise exception 'booking_not_payable'; end if;
  v_amount := b.price_cents * b.seats;
  v_fee := round(v_amount * coalesce(public.setting_num('fee_bps'), 0) / 10000.0);
  insert into public.payments(booking_id, provider, provider_ref, amount_cents, fee_cents, status, pix_payload)
  values (p_booking, p_provider, p_ref, v_amount, v_fee, 'pending', p_pix) returning id into v_id;
  return v_id;
end $$;

-- Confirmação (webhook). Idempotente. Pagamento tardio/inválido vira devolução integral pendente.
create or replace function public.confirm_payment(p_ref text) returns text
language plpgsql security definer set search_path = public as $$
declare p public.payments; b public.bookings;
begin
  select * into p from public.payments where provider_ref = p_ref for update;
  if not found then raise exception 'payment_not_found'; end if;
  if p.status in ('held','released','refunded','partially_refunded') then return 'already_processed'; end if;
  select * into b from public.bookings where id = p.booking_id for update;
  if b.status = 'approved' and p.status = 'pending' then
    update public.payments set status = 'held', held_at = now() where id = p.id;
    perform set_config('app.reason', 'Pagamento Pix confirmado', true);
    update public.bookings set status = 'confirmed', expires_at = null where id = b.id;
    perform public.write_audit('payment.held', 'payments', p.id::text);
    return 'confirmed';
  end if;
  update public.payments set status = 'held', held_at = now(), refund_due_cents = p.amount_cents where id = p.id;
  perform public.write_audit('payment.late_refund_due', 'payments', p.id::text);
  return 'refund_due';
end $$;

create or replace function public.mark_refunded(p_payment uuid, p_cents int) returns void
language plpgsql security definer set search_path = public as $$
declare p public.payments;
begin
  select * into p from public.payments where id = p_payment for update;
  if not found then raise exception 'payment_not_found'; end if;
  if p_cents <= 0 or p_cents > p.refund_due_cents then raise exception 'invalid_refund_amount'; end if;
  update public.payments set refunded_cents = refunded_cents + p_cents, refund_due_cents = refund_due_cents - p_cents,
     status = case when refunded_cents + p_cents >= amount_cents then 'refunded' else 'partially_refunded' end
   where id = p.id;
  perform public.write_audit('payment.refunded', 'payments', p.id::text, jsonb_build_object('cents', p_cents));
end $$;

-- ───────────────────────── cancelamento ─────────────────────────
create or replace function public.refund_preview(p_booking uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b public.bookings; t public.trips; v_pct int; v_paid int;
begin
  select * into b from public.bookings where id = p_booking;
  select * into t from public.trips where id = b.trip_id;
  if not found or auth.uid() not in (b.passenger_id, t.driver_id) then raise exception 'forbidden'; end if;
  v_pct := case when auth.uid() = t.driver_id then public.setting_num('driver_cancel_refund_percent')::int
                else public.refund_percent(t.departs_at) end;
  select coalesce(sum(amount_cents), 0) into v_paid from public.payments where booking_id = b.id and status = 'held';
  return jsonb_build_object('percent', v_pct, 'paid_cents', v_paid, 'refund_cents', floor(v_paid * v_pct / 100.0)::int);
end $$;

create or replace function public.cancel_booking_internal(b public.bookings, t public.trips, p_by_driver boolean, p_reason text)
returns int language plpgsql security definer set search_path = public as $$
declare p public.payments; v_pct int; v_refund int := 0;
begin
  perform set_config('app.reason', coalesce(p_reason, ''), true);
  update public.bookings set status = case when p_by_driver then 'cancelled_by_driver' else 'cancelled_by_passenger' end, expires_at = null where id = b.id;
  select * into p from public.payments where booking_id = b.id and status in ('pending','held') for update;
  if found then
    if p.status = 'pending' then
      update public.payments set status = 'failed' where id = p.id;
    else
      v_pct := case when p_by_driver then public.setting_num('driver_cancel_refund_percent')::int else public.refund_percent(t.departs_at) end;
      v_refund := floor(p.amount_cents * v_pct / 100.0)::int;
      update public.payments set refund_due_cents = v_refund, retained_cents = p.amount_cents - v_refund where id = p.id;
    end if;
  end if;
  perform public.write_audit('booking.cancelled', 'bookings', b.id::text, jsonb_build_object('by_driver', p_by_driver, 'refund_cents', v_refund));
  return v_refund;
end $$;

create or replace function public.cancel_booking(p_booking uuid, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b public.bookings; t public.trips; v_refund int; v_by_driver boolean;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then raise exception 'not_found'; end if;
  select * into t from public.trips where id = b.trip_id for update;
  if auth.uid() is null or auth.uid() not in (b.passenger_id, t.driver_id) then raise exception 'forbidden'; end if;
  if b.status not in ('requested','approved','confirmed') then raise exception 'cannot_cancel'; end if;
  if t.departs_at <= now() then raise exception 'trip_started'; end if;
  v_by_driver := auth.uid() = t.driver_id;
  v_refund := public.cancel_booking_internal(b, t, v_by_driver, p_reason);
  return jsonb_build_object('refund_cents', v_refund);
end $$;

create or replace function public.cancel_trip(p_trip uuid, p_reason text default null) returns int
language plpgsql security definer set search_path = public as $$
declare t public.trips; b public.bookings; n int := 0;
begin
  select * into t from public.trips where id = p_trip for update;
  if not found or t.driver_id is distinct from auth.uid() then raise exception 'forbidden'; end if;
  if t.status not in ('draft','published') then raise exception 'cannot_cancel'; end if;
  for b in select * from public.bookings where trip_id = t.id and status in ('requested','approved','confirmed') for update loop
    perform public.cancel_booking_internal(b, t, true, coalesce(p_reason, 'Viagem cancelada pelo motorista'));
    n := n + 1;
  end loop;
  update public.trips set status = 'cancelled' where id = t.id;
  perform public.write_audit('trip.cancelled', 'trips', t.id::text, jsonb_build_object('bookings', n));
  return n;
end $$;

-- Manutenção periódica (cron): expira solicitações sem resposta e aprovações sem pagamento.
create or replace function public.expire_stale_bookings() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform set_config('app.reason', 'Prazo expirado', true);
  update public.payments set status = 'failed'
   where status = 'pending' and booking_id in (select id from public.bookings where status = 'approved' and expires_at <= now());
  with u as (update public.bookings set status = 'expired' where status in ('requested','approved') and expires_at <= now() returning 1)
  select count(*) into n from u;
  return n;
end $$;

-- ───────────────────────── contato direto (wa.me) só com reserva confirmada + consentimento das duas partes ─────────────────────────
create or replace function public.set_contact_consent(p_booking uuid, p_consent boolean) returns void
language plpgsql security definer set search_path = public as $$
declare b public.bookings; t public.trips;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then raise exception 'not_found'; end if;
  select * into t from public.trips where id = b.trip_id;
  if b.status not in ('confirmed','boarded') then raise exception 'invalid_state'; end if;
  if auth.uid() = b.passenger_id then update public.bookings set passenger_contact_consent = p_consent where id = b.id;
  elsif auth.uid() = t.driver_id then update public.bookings set driver_contact_consent = p_consent where id = b.id;
  else raise exception 'forbidden'; end if;
  perform public.write_audit('contact.consent', 'bookings', b.id::text, jsonb_build_object('consent', p_consent));
end $$;

create or replace function public.get_contact_phone(p_booking uuid) returns text
language plpgsql security definer set search_path = public as $$
declare b public.bookings; t public.trips; v_other uuid; v_phone text;
begin
  select * into b from public.bookings where id = p_booking;
  if not found then raise exception 'not_found'; end if;
  select * into t from public.trips where id = b.trip_id;
  if auth.uid() not in (b.passenger_id, t.driver_id) then raise exception 'forbidden'; end if;
  if b.status not in ('confirmed','boarded') or not (b.passenger_contact_consent and b.driver_contact_consent) then return null; end if;
  v_other := case when auth.uid() = b.passenger_id then t.driver_id else b.passenger_id end;
  select phone into v_phone from public.profiles where id = v_other;
  perform public.write_audit('contact.released', 'bookings', b.id::text);
  return v_phone;
end $$;

-- ───────────────────────── permissões ─────────────────────────
revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_admin(), public.has_access() to anon, authenticated;
grant execute on function public.driver_decide_booking(uuid, boolean, text), public.cancel_booking(uuid, text),
  public.cancel_trip(uuid, text), public.refund_preview(uuid), public.set_contact_consent(uuid, boolean),
  public.get_contact_phone(uuid) to authenticated;
grant execute on function public.create_payment_record(uuid, text, text, text), public.confirm_payment(text),
  public.mark_refunded(uuid, int), public.expire_stale_bookings() to service_role;
-- (os grants anteriores a authenticated das etapas 1–2 foram reaplicados abaixo, pois o revoke acima é global)
grant execute on function public.redeem_invite(text), public.submit_verification(text, uuid, text[]),
  public.admin_create_invite(text, timestamptz), public.admin_review_verification(uuid, text, text),
  public.admin_set_ban(uuid, boolean, text), public.admin_log_document_view(uuid, text), public.admin_resolve_report(uuid, text),
  public.is_trip_driver(uuid), public.is_trip_passenger(uuid) to authenticated;
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
