-- Etapa 5: embarque, conclusão, liberação do pagamento, SOS, compartilhamento em tempo real, denúncia/bloqueio.

alter table public.profiles
  add column pix_key text, add column pix_key_type text check (pix_key_type in ('cpf','cnpj','email','phone','random'));
grant update (pix_key, pix_key_type) on public.profiles to authenticated;   -- chave Pix do motorista para receber (privada)

-- Token do link de acompanhamento sem depender de pgcrypto (executável pelo usuário): 2× uuid v4 = 64 hex.
alter table public.trip_shares alter column token set default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

alter table public.trips add column started_at timestamptz, add column completed_at timestamptz;
alter table public.bookings add column boarded_at timestamptz;
alter table public.payments
  add column needs_review boolean not null default false,       -- falta/viagem não encerrada: admin decide
  add column review_reason text,
  add column payout_cents int check (payout_cents >= 0),        -- valor a repassar ao motorista (já sem taxa)
  add column payout_status text check (payout_status in ('pending','processing','paid','failed')),
  add column payout_ref text;

insert into public.platform_settings(key, value) values
  ('start_window_minutes', '60'::jsonb),     -- motorista pode iniciar até N min antes da saída
  ('no_show_wait_minutes', '15'::jsonb),     -- "não compareceu" só após N min da saída
  ('stale_trip_hours', '24'::jsonb),         -- viagem não encerrada após N h → revisão do admin
  ('tracking_retention_days', '7'::jsonb)
on conflict (key) do nothing;

-- ───────────────────────── liberação do pagamento ─────────────────────────
create or replace function public.release_payment_internal(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p public.payments; v_base int; v_payout int;
begin
  select * into p from public.payments where id = p_id for update;
  if not found or p.payout_cents is not null or p.needs_review then return; end if;   -- idempotente
  if p.status not in ('held','partially_refunded') then return; end if;
  v_base := case when p.retained_cents > 0 then p.retained_cents else p.amount_cents end;
  v_payout := v_base - floor(p.fee_cents * v_base / nullif(p.amount_cents, 0))::int;
  update public.payments set payout_cents = v_payout, payout_status = 'pending',
         status = case when v_base = p.amount_cents then 'released' else status end,
         released_at = now()
   where id = p.id;
  perform public.write_audit('payment.released', 'payments', p.id::text, jsonb_build_object('payout_cents', v_payout));
end $$;

-- ───────────────────────── execução da viagem (motorista) ─────────────────────────
create or replace function public.start_trip(p_trip uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t public.trips;
begin
  select * into t from public.trips where id = p_trip for update;
  if not found or t.driver_id is distinct from auth.uid() or not public.has_access() then raise exception 'forbidden'; end if;
  if t.status <> 'published' then raise exception 'invalid_state'; end if;
  if now() < t.departs_at - public.setting_num('start_window_minutes') * interval '1 minute' then raise exception 'too_early'; end if;
  update public.payments set status = 'failed' where status = 'pending'
     and booking_id in (select id from public.bookings where trip_id = t.id and status in ('requested','approved'));
  perform set_config('app.reason', 'Viagem iniciada sem decisão/pagamento', true);
  update public.bookings set status = 'expired', expires_at = null where trip_id = t.id and status in ('requested','approved');
  update public.trips set status = 'in_progress', started_at = now() where id = t.id;
  perform public.write_audit('trip.started', 'trips', t.id::text);
end $$;

create or replace function public.mark_boarded(p_booking uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b public.bookings; t public.trips;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then raise exception 'not_found'; end if;
  select * into t from public.trips where id = b.trip_id;
  if t.driver_id is distinct from auth.uid() then raise exception 'forbidden'; end if;
  if t.status <> 'in_progress' or b.status <> 'confirmed' then raise exception 'invalid_state'; end if;
  update public.bookings set status = 'boarded', boarded_at = now() where id = b.id;
end $$;

-- Falta: o dinheiro NÃO vai automaticamente ao motorista; fica retido e vai para revisão do admin.
create or replace function public.mark_no_show(p_booking uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b public.bookings; t public.trips;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then raise exception 'not_found'; end if;
  select * into t from public.trips where id = b.trip_id;
  if t.driver_id is distinct from auth.uid() then raise exception 'forbidden'; end if;
  if t.status <> 'in_progress' or b.status <> 'confirmed' then raise exception 'invalid_state'; end if;
  if now() < t.departs_at + public.setting_num('no_show_wait_minutes') * interval '1 minute' then raise exception 'too_early'; end if;
  update public.bookings set status = 'no_show' where id = b.id;
  update public.payments set needs_review = true, review_reason = 'no_show' where booking_id = b.id and status = 'held';
  perform public.write_audit('booking.no_show', 'bookings', b.id::text);
end $$;

create or replace function public.complete_trip(p_trip uuid) returns int
language plpgsql security definer set search_path = public as $$
declare t public.trips; b public.bookings; n int := 0; p public.payments;
begin
  select * into t from public.trips where id = p_trip for update;
  if not found or t.driver_id is distinct from auth.uid() then raise exception 'forbidden'; end if;
  if t.status <> 'in_progress' then raise exception 'invalid_state'; end if;
  if exists (select 1 from public.bookings where trip_id = t.id and status = 'confirmed') then raise exception 'pending_passengers'; end if;
  perform set_config('app.reason', 'Viagem concluída', true);
  for b in select * from public.bookings where trip_id = t.id and status = 'boarded' for update loop
    update public.bookings set status = 'completed' where id = b.id;
    for p in select * from public.payments where booking_id = b.id and status = 'held' loop perform public.release_payment_internal(p.id); end loop;
    n := n + 1;
  end loop;
  -- parte retida de cancelamentos tardios de passageiros vai ao motorista que cumpriu a viagem
  for p in select py.* from public.payments py join public.bookings bk on bk.id = py.booking_id
            where bk.trip_id = t.id and bk.status = 'cancelled_by_passenger' and py.retained_cents > 0 and py.payout_cents is null loop
    perform public.release_payment_internal(p.id);
  end loop;
  update public.trips set status = 'completed', completed_at = now() where id = t.id;
  perform public.write_audit('trip.completed', 'trips', t.id::text, jsonb_build_object('passengers', n));
  return n;
end $$;

-- ───────────────────────── admin: decide pagamentos em revisão ─────────────────────────
create or replace function public.admin_resolve_payment(p_payment uuid, p_action text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare p public.payments;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into p from public.payments where id = p_payment for update;
  if not found or not p.needs_review then raise exception 'invalid_state'; end if;
  if p_action = 'release' then
    update public.payments set needs_review = false, review_reason = p_note, retained_cents = amount_cents - refunded_cents - refund_due_cents where id = p.id;
    perform public.release_payment_internal(p.id);
  elsif p_action = 'refund' then
    update public.payments set needs_review = false, review_reason = p_note, refund_due_cents = amount_cents - refunded_cents where id = p.id;
  else raise exception 'invalid_action'; end if;
  perform public.write_audit('payment.review_' || p_action, 'payments', p.id::text, jsonb_build_object('note', p_note));
end $$;

-- Repasse em duas fases para nunca pagar o motorista duas vezes: claim (→ processing) e depois mark (→ paid/failed).
create or replace function public.claim_payout(p_payment uuid) returns boolean
language sql security definer set search_path = public as $$
  with u as (update public.payments set payout_status = 'processing'
              where id = p_payment and payout_status in ('pending','failed') and payout_cents > 0 and not needs_review returning 1)
  select exists (select 1 from u) $$;

create or replace function public.mark_payout(p_payment uuid, p_ref text, p_ok boolean) returns void
language sql security definer set search_path = public as $$
  update public.payments set payout_status = case when p_ok then 'paid' else 'failed' end, payout_ref = coalesce(p_ref, payout_ref)
   where id = p_payment and payout_status = 'processing' $$;

-- Cron: viagens que ninguém encerrou não liberam dinheiro sozinhas → revisão do admin.
create or replace function public.flag_stale_trips() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with u as (
    update public.payments py set needs_review = true, review_reason = 'trip_not_closed'
     where py.status = 'held' and not py.needs_review and py.payout_cents is null
       and py.booking_id in (select b.id from public.bookings b join public.trips t on t.id = b.trip_id
            where b.status in ('confirmed','boarded') and t.status in ('published','in_progress')
              and t.departs_at + public.setting_num('stale_trip_hours') * interval '1 hour' < now())
    returning 1)
  select count(*) into n from u;
  return n;
end $$;

create or replace function public.purge_old_tracking() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with d as (delete from public.trip_tracking where recorded_at < now() - public.setting_num('tracking_retention_days') * interval '1 day' returning 1)
  select count(*) into n from d;
  delete from public.trip_shares where expires_at < now() - interval '1 day';
  return n;
end $$;

-- ───────────────────────── segurança: SOS, veículo, link de acompanhamento ─────────────────────────
create or replace function public.vehicle_plate_for_booking(p_booking uuid) returns text
language plpgsql security definer set search_path = public as $$
declare b public.bookings; v_plate text;
begin
  select * into b from public.bookings where id = p_booking;
  if not found or b.passenger_id <> auth.uid() or b.status not in ('confirmed','boarded') then return null; end if;
  select v.plate into v_plate from public.trips t join public.vehicles v on v.id = t.vehicle_id where t.id = b.trip_id;
  return v_plate;   -- placa só para quem tem reserva confirmada (identificar o carro no embarque)
end $$;

create or replace function public.trigger_sos(p_trip uuid, p_lat double precision default null, p_lng double precision default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.trips; v_role text; r public.routes; v public.vehicles; v_driver text;
begin
  select * into t from public.trips where id = p_trip;
  if not found then raise exception 'not_found'; end if;
  if t.driver_id = auth.uid() then v_role := 'driver';
  elsif exists (select 1 from public.bookings where trip_id = t.id and passenger_id = auth.uid() and status in ('confirmed','boarded')) then v_role := 'passenger';
  else raise exception 'forbidden'; end if;
  if now() < t.departs_at - interval '2 hours' or now() > t.departs_at + interval '24 hours' then raise exception 'outside_window'; end if;
  if p_lat is not null and p_lng is not null then
    insert into public.trip_tracking(trip_id, user_id, lat, lng, kind) values (t.id, auth.uid(), p_lat, p_lng, 'sos');
  end if;
  perform public.write_audit('sos.triggered', 'trips', t.id::text, jsonb_build_object('role', v_role, 'lat', p_lat, 'lng', p_lng));
  select * into r from public.routes where id = t.route_id;
  select * into v from public.vehicles where id = t.vehicle_id;
  select display_name into v_driver from public.profiles where id = t.driver_id;
  return jsonb_build_object('origin', r.origin, 'destination', r.destination, 'departs_at', t.departs_at, 'driver_first_name', v_driver,
    'vehicle', v.brand || ' ' || v.model || ' ' || v.color, 'plate', v.plate, 'role', v_role);
end $$;

-- Posição periódica com validação (a RLS de trip_tracking exige viagem em andamento).
create or replace function public.share_view_position(p_trip uuid, p_user uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('lat', lat, 'lng', lng, 'at', recorded_at)
    from public.trip_tracking where trip_id = p_trip and user_id = p_user and recorded_at > now() - interval '6 hours'
   order by recorded_at desc limit 1 $$;

create or replace function public.trip_share_view(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.trip_shares; t public.trips; r public.routes; v public.vehicles; v_by text; v_driver text; v_pos jsonb;
begin
  select * into s from public.trip_shares where token = p_token and expires_at > now();
  if not found then return null; end if;
  select * into t from public.trips where id = s.trip_id;
  select * into r from public.routes where id = t.route_id;
  select * into v from public.vehicles where id = t.vehicle_id;
  select display_name into v_by from public.profiles where id = s.created_by;
  select display_name into v_driver from public.profiles where id = t.driver_id;
  v_pos := coalesce(public.share_view_position(t.id, s.created_by), public.share_view_position(t.id, t.driver_id));
  return jsonb_build_object('origin', r.origin, 'destination', r.destination, 'departs_at', t.departs_at, 'status', t.status,
    'shared_by', v_by, 'driver_first_name', v_driver, 'vehicle', v.brand || ' ' || v.model || ' ' || v.color, 'plate', v.plate,
    'position', v_pos, 'expires_at', s.expires_at);
end $$;

-- ───────────────────────── contatos de emergência: formato e limite ─────────────────────────
alter table public.emergency_contacts add constraint ec_phone_e164 check (phone ~ '^\+55[1-9][0-9]{9,10}$');
create or replace function public.ec_limit() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.emergency_contacts where user_id = new.user_id) >= 5 then raise exception 'too_many_contacts'; end if;
  return new;
end $$;
create trigger ec_limit before insert on public.emergency_contacts for each row execute function public.ec_limit();

-- ───────────────────────── denúncia e bloqueio a partir de uma reserva ─────────────────────────
create or replace function public.booking_counterpart(p_booking uuid) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare b public.bookings; t public.trips;
begin
  select * into b from public.bookings where id = p_booking;
  if not found then raise exception 'not_found'; end if;
  select * into t from public.trips where id = b.trip_id;
  if auth.uid() = b.passenger_id then return t.driver_id;
  elsif auth.uid() = t.driver_id then return b.passenger_id;
  else raise exception 'forbidden'; end if;
end $$;

create or replace function public.report_user(p_booking uuid, p_reason text, p_details text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_other uuid; b public.bookings;
begin
  v_other := public.booking_counterpart(p_booking);
  if char_length(coalesce(p_reason, '')) not between 3 and 80 then raise exception 'invalid_reason'; end if;
  if (select count(*) from public.reports where reporter_id = auth.uid() and created_at > now() - interval '1 day') >= 5 then raise exception 'rate_limited'; end if;
  select * into b from public.bookings where id = p_booking;
  insert into public.reports(reporter_id, reported_id, trip_id, reason, details) values (auth.uid(), v_other, b.trip_id, p_reason, left(p_details, 2000));
  perform public.write_audit('report.created', 'reports', v_other::text);
end $$;

create or replace function public.block_user(p_booking uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_other uuid;
begin
  v_other := public.booking_counterpart(p_booking);
  insert into public.user_blocks(blocker_id, blocked_id) values (auth.uid(), v_other) on conflict do nothing;
  perform public.write_audit('user.blocked', 'profiles', v_other::text);
end $$;

create view public.my_blocks with (security_barrier = true) as
select ub.blocked_id, p.display_name, ub.created_at from public.user_blocks ub join public.profiles p on p.id = ub.blocked_id where ub.blocker_id = auth.uid();
grant select on public.my_blocks to authenticated;

-- ───────────────────────── permissões ─────────────────────────
revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_admin(), public.has_access() to anon, authenticated;
grant execute on function public.trip_share_view(text) to anon, authenticated;
grant execute on function public.start_trip(uuid), public.mark_boarded(uuid), public.mark_no_show(uuid), public.complete_trip(uuid),
  public.admin_resolve_payment(uuid, text, text), public.vehicle_plate_for_booking(uuid), public.trigger_sos(uuid, double precision, double precision),
  public.report_user(uuid, text, text), public.block_user(uuid) to authenticated;
grant execute on function public.claim_payout(uuid), public.mark_payout(uuid, text, boolean), public.flag_stale_trips(), public.purge_old_tracking() to service_role;
-- regrants das etapas anteriores (o revoke acima é global)
grant execute on function public.redeem_invite(text), public.submit_verification(text, uuid, text[]),
  public.admin_create_invite(text, timestamptz), public.admin_review_verification(uuid, text, text),
  public.admin_set_ban(uuid, boolean, text), public.admin_log_document_view(uuid, text), public.admin_resolve_report(uuid, text),
  public.is_trip_driver(uuid), public.is_trip_passenger(uuid), public.driver_decide_booking(uuid, boolean, text),
  public.cancel_booking(uuid, text), public.cancel_trip(uuid, text), public.refund_preview(uuid),
  public.set_contact_consent(uuid, boolean), public.get_contact_phone(uuid) to authenticated;
grant execute on function public.create_payment_record(uuid, text, text, text), public.confirm_payment(text),
  public.mark_refunded(uuid, int), public.expire_stale_bookings() to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
