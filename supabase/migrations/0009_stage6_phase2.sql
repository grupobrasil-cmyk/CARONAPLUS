-- Etapa 6 (Fase 2): rotina, copiar viagem, interesse, lista de espera, avisos no app, registro de buscas.
-- Nada aqui cria reserva, cobrança ou garantia de vaga automaticamente.

create or replace function public.trips_validate() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_route public.routes; v_vehicle public.vehicles; v_driver public.profiles;
        v_publishing boolean := new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published');
begin
  if tg_op = 'UPDATE' and (new.driver_id, new.route_id, new.vehicle_id) is distinct from (old.driver_id, old.route_id, old.vehicle_id) then
    raise exception 'immutable_trip_fields';
  end if;
  select * into v_vehicle from public.vehicles where id = new.vehicle_id;
  if not found or v_vehicle.owner_id <> new.driver_id then raise exception 'vehicle_not_owned'; end if;
  if new.seats_total > v_vehicle.seats then raise exception 'too_many_seats'; end if;
  select * into v_route from public.routes where id = new.route_id;
  if not found then raise exception 'route_not_found'; end if;
  select * into v_driver from public.profiles where id = new.driver_id;

  if tg_op = 'INSERT' or v_publishing then
    if not v_route.active then raise exception 'route_inactive'; end if;
    if new.departs_at <= now() then raise exception 'departure_in_past'; end if;
  end if;
  if v_publishing then   -- motorista só publica com identidade, CNH e veículo conferidos
    if not (public.is_verified(new.driver_id, 'identity') and public.is_verified(new.driver_id, 'cnh')
            and public.is_verified(new.driver_id, 'vehicle', new.vehicle_id)) then
      raise exception 'driver_not_verified';
    end if;
  end if;
  if v_route.price_cap_enabled and v_route.price_cap_cents is not null and new.price_cents > v_route.price_cap_cents then
    raise exception 'price_above_cap';
  end if;
  if new.women_only and v_driver.gender <> 'feminino' then raise exception 'women_only_requires_woman_driver'; end if;
  if tg_op = 'UPDATE' and new.seats_total < public.seats_taken(new.id) then raise exception 'seats_below_booked'; end if;
  -- um motorista não pode estar em duas viagens ao mesmo tempo (±2 h): vale também para cópias
  if v_publishing and exists (
       select 1 from public.trips o where o.driver_id = new.driver_id and o.id <> new.id and o.status in ('published','in_progress')
          and abs(extract(epoch from (o.departs_at - new.departs_at))) < 7200) then
    raise exception 'overlapping_trip';
  end if;
  return new;
end $$;

-- ───────────────────────── rotina ("minha rotina"): só preferência de busca ─────────────────────────
alter table public.routines
  add constraint routines_time_order check (time_from < time_to),
  add constraint routines_days check (cardinality(weekdays) between 1 and 7),
  add constraint routines_points check (cardinality(meeting_points) <= 3),
  add constraint routines_return check (return_preference is null or return_preference in ('none','same_day','next_day'));
create or replace function public.routines_limit() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.routines where user_id = new.user_id) >= 5 then raise exception 'too_many_routines'; end if;
  return new;
end $$;
create trigger routines_limit before insert on public.routines for each row execute function public.routines_limit();
drop policy routines_all on public.routines;
create policy routines_select on public.routines for select to authenticated using (user_id = auth.uid());
create policy routines_insert on public.routines for insert to authenticated with check (user_id = auth.uid() and public.has_access());
create policy routines_update on public.routines for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy routines_delete on public.routines for delete to authenticated using (user_id = auth.uid());

-- ───────────────────────── interesse (NÃO é reserva) ─────────────────────────
alter table public.interests add constraint interests_time_order check (time_from is null or time_to is null or time_from <= time_to);
create or replace function public.interests_validate() returns trigger language plpgsql as $$
begin
  if new.desired_date < current_date or new.desired_date > current_date + 90 then raise exception 'date_out_of_range'; end if;
  if (select count(*) from public.interests where user_id = new.user_id and desired_date >= current_date) >= 20 then raise exception 'too_many_interests'; end if;
  return new;
end $$;
create trigger interests_validate before insert on public.interests for each row execute function public.interests_validate();
drop policy interests_insert on public.interests;
create policy interests_insert on public.interests for insert to authenticated with check (user_id = auth.uid() and not is_demo and public.has_access());

-- ───────────────────────── registro de buscas (agregado; só service_role) ─────────────────────────
create table public.search_events (
  id bigint generated always as identity primary key,
  route_id uuid references public.routes(id),
  desired_date date,
  results int not null check (results >= 0),
  created_at timestamptz not null default now()
);
create index on public.search_events(route_id, created_at);
alter table public.search_events enable row level security;   -- sem policies: invisível ao cliente; sem user_id (sem rastrear pessoas)

-- ───────────────────────── avisos no app ─────────────────────────
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text check (link is null or link like '/%'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications(user_id, created_at desc);
alter table public.notifications enable row level security;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy notifications_select on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text) returns void
language sql security definer set search_path = public as $$
  insert into public.notifications(user_id, kind, title, body, link) values (p_user, p_kind, p_title, p_body, p_link) $$;

-- ───────────────────────── lista de espera ─────────────────────────
-- ordem da fila: clock_timestamp() (now() é igual para tudo dentro de uma transação e geraria empates)
alter table public.waitlist alter column created_at set default clock_timestamp();
drop policy waitlist_insert on public.waitlist;
revoke insert on public.waitlist from authenticated;   -- entra só por join_waitlist (valida elegibilidade)

create or replace function public.join_waitlist(p_trip uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t public.trips; me public.profiles;
begin
  if auth.uid() is null or not public.has_access() then raise exception 'forbidden'; end if;
  select * into t from public.trips where id = p_trip for update;
  if not found or t.status <> 'published' or t.departs_at <= now() then raise exception 'trip_unavailable'; end if;
  select * into me from public.profiles where id = auth.uid();
  if t.driver_id = auth.uid() then raise exception 'own_trip'; end if;
  if not public.is_verified(auth.uid(), 'identity') then raise exception 'identity_not_verified'; end if;
  if t.women_only and me.gender <> 'feminino' then raise exception 'women_only'; end if;
  if exists (select 1 from public.user_blocks where (blocker_id = t.driver_id and blocked_id = auth.uid()) or (blocker_id = auth.uid() and blocked_id = t.driver_id)) then
    raise exception 'trip_unavailable'; end if;
  if exists (select 1 from public.bookings where trip_id = t.id and passenger_id = auth.uid() and status in ('requested','approved','confirmed','boarded')) then raise exception 'duplicate'; end if;
  if t.seats_total - public.seats_taken(t.id) > 0 then raise exception 'seats_available'; end if;   -- há vaga: reserve pelo fluxo normal
  if (select count(*) from public.waitlist where trip_id = t.id) >= 30 then raise exception 'waitlist_full'; end if;
  insert into public.waitlist(trip_id, user_id) values (t.id, auth.uid()) on conflict do nothing;
end $$;

create or replace function public.leave_waitlist(p_trip uuid) returns void
language sql security definer set search_path = public as $$ delete from public.waitlist where trip_id = p_trip and user_id = auth.uid() $$;

create or replace function public.waitlist_position(p_trip uuid) returns int
language sql stable security definer set search_path = public as $$
  select pos::int from (select user_id, row_number() over (order by created_at, id) as pos from public.waitlist where trip_id = p_trip) q where user_id = auth.uid() $$;

create or replace function public.trip_waitlist_count(p_trip uuid) returns int
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.trips where id = p_trip and driver_id = auth.uid()) then raise exception 'forbidden'; end if;
  return (select count(*)::int from public.waitlist where trip_id = p_trip);
end $$;

-- ───────────────────────── avisos de reserva + vaga liberada para a lista de espera ─────────────────────────
create or replace function public.bookings_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare t public.trips; r public.routes; v_name text; v_label text; w record; v_free int;
begin
  select * into t from public.trips where id = new.trip_id;
  select * into r from public.routes where id = t.route_id;
  v_label := r.origin || ' → ' || r.destination;
  if tg_op = 'INSERT' then
    select coalesce(display_name, 'Alguém') into v_name from public.profiles where id = new.passenger_id;
    perform public.notify(t.driver_id, 'booking_requested', 'Nova solicitação de vaga', v_name || ' pediu ' || new.seats || ' vaga(s) em ' || v_label || '.', '/conta/viagens/' || t.id);
    delete from public.waitlist where trip_id = new.trip_id and user_id = new.passenger_id;
    return new;
  end if;
  if new.status is not distinct from old.status then return new; end if;
  if new.status = 'approved' then perform public.notify(new.passenger_id, 'booking_approved', 'Solicitação aprovada', 'Pague o Pix para garantir a vaga em ' || v_label || '.', '/conta/reservas/' || new.id);
  elsif new.status = 'rejected' then perform public.notify(new.passenger_id, 'booking_rejected', 'Solicitação recusada', 'O motorista não pôde aceitar sua solicitação em ' || v_label || '.', '/conta/reservas/' || new.id);
  elsif new.status = 'confirmed' then perform public.notify(t.driver_id, 'booking_confirmed', 'Reserva confirmada', 'Pagamento recebido para ' || v_label || '.', '/conta/viagens/' || t.id);
  elsif new.status = 'cancelled_by_passenger' then perform public.notify(t.driver_id, 'booking_cancelled', 'Reserva cancelada', 'Um passageiro cancelou em ' || v_label || '.', '/conta/viagens/' || t.id);
  elsif new.status = 'cancelled_by_driver' then perform public.notify(new.passenger_id, 'booking_cancelled', 'Reserva cancelada pelo motorista', 'Seu valor será devolvido. ' || v_label, '/conta/reservas/' || new.id);
  elsif new.status = 'expired' then perform public.notify(new.passenger_id, 'booking_expired', 'Solicitação expirada', 'O prazo acabou para ' || v_label || '.', '/conta/reservas/' || new.id);
  end if;
  -- vaga liberada → avisa a lista de espera (a vaga só é confirmada pelo fluxo normal de reserva)
  if old.status in ('approved','confirmed') and new.status in ('cancelled_by_passenger','cancelled_by_driver','expired') and t.status = 'published' and t.departs_at > now() then
    v_free := t.seats_total - public.seats_taken(t.id);
    if v_free > 0 then
      for w in select user_id from public.waitlist where trip_id = t.id order by created_at limit 10 loop
        perform public.notify(w.user_id, 'seat_freed', 'Abriu uma vaga!', 'Uma vaga abriu em ' || v_label || '. Solicite agora: quem pedir primeiro leva.', '/v/' || t.id);
      end loop;
    end if;
  end if;
  return new;
end $$;
create trigger bookings_notify after insert or update of status on public.bookings for each row execute function public.bookings_notify();

-- ───────────────────────── copiar viagem para novas datas ─────────────────────────
-- SECURITY INVOKER: cada cópia passa pelas mesmas RLS e triggers (verificação, teto, rota ativa, sobreposição). Tudo ou nada.
create or replace function public.copy_trip(p_source uuid, p_items jsonb) returns uuid[]
language plpgsql security invoker set search_path = public as $$
declare s public.trips; it jsonb; v_id uuid; v_ids uuid[] := '{}'; v_dep timestamptz;
begin
  select * into s from public.trips where id = p_source and driver_id = auth.uid();
  if not found then raise exception 'forbidden'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 8 then raise exception 'invalid_items'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    v_dep := (it ->> 'departs_at')::timestamptz;
    if v_dep is null or v_dep <= now() or v_dep > now() + interval '60 days' then raise exception 'date_out_of_range'; end if;
    insert into public.trips(driver_id, route_id, vehicle_id, departs_at, seats_total, price_cents, meeting_point,
                             allow_luggage, allow_pet, allow_smoking, women_only, notes, status, copied_from)
    values (s.driver_id, s.route_id, s.vehicle_id, v_dep, coalesce((it ->> 'seats_total')::int, s.seats_total),
            coalesce((it ->> 'price_cents')::int, s.price_cents), s.meeting_point, s.allow_luggage, s.allow_pet, s.allow_smoking,
            s.women_only, s.notes, 'published', s.id)
    returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;
  return v_ids;
end $$;

-- ───────────────────────── permissões ─────────────────────────
revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_admin(), public.has_access() to anon, authenticated;
grant execute on function public.trip_share_view(text) to anon, authenticated;
grant execute on function public.join_waitlist(uuid), public.leave_waitlist(uuid), public.waitlist_position(uuid),
  public.trip_waitlist_count(uuid), public.copy_trip(uuid, jsonb) to authenticated;
-- regrants de etapas anteriores (revoke global acima)
grant execute on function public.redeem_invite(text), public.submit_verification(text, uuid, text[]),
  public.admin_create_invite(text, timestamptz), public.admin_review_verification(uuid, text, text),
  public.admin_set_ban(uuid, boolean, text), public.admin_log_document_view(uuid, text), public.admin_resolve_report(uuid, text),
  public.is_trip_driver(uuid), public.is_trip_passenger(uuid), public.driver_decide_booking(uuid, boolean, text),
  public.cancel_booking(uuid, text), public.cancel_trip(uuid, text), public.refund_preview(uuid),
  public.set_contact_consent(uuid, boolean), public.get_contact_phone(uuid), public.start_trip(uuid), public.mark_boarded(uuid),
  public.mark_no_show(uuid), public.complete_trip(uuid), public.admin_resolve_payment(uuid, text, text), public.vehicle_plate_for_booking(uuid),
  public.trigger_sos(uuid, double precision, double precision), public.report_user(uuid, text, text), public.block_user(uuid) to authenticated;
grant execute on function public.create_payment_record(uuid, text, text, text), public.confirm_payment(text), public.mark_refunded(uuid, int),
  public.expire_stale_bookings(), public.claim_payout(uuid), public.mark_payout(uuid, text, boolean), public.flag_stale_trips(), public.purge_old_tracking() to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
