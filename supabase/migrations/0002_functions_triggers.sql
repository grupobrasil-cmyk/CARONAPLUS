-- Funções auxiliares, regras de negócio em triggers e funções security definer.
-- Toda mudança sensível (verificação, convite, banimento) passa por aqui e gera audit_log.

-- ───────────────────────── helpers de identidade/acesso ─────────────────────────
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and banned_at is null)
$$;

create or replace function public.has_access() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and invite_redeemed_at is not null and banned_at is null)
$$;

create or replace function public.is_verified(p_user uuid, p_kind text, p_vehicle uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.verifications v
                 where v.user_id = p_user and v.kind = p_kind and v.status = 'verified'
                   and v.vehicle_id is not distinct from p_vehicle)
$$;

create or replace function public.seats_taken(p_trip uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(seats), 0)::int from public.bookings
  where trip_id = p_trip and status in ('approved','confirmed','boarded','completed')
$$;

create or replace function public.write_audit(p_action text, p_entity text, p_entity_id text, p_details jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.audit_log(actor_id, action, entity, entity_id, details)
  values (auth.uid(), p_action, p_entity, p_entity_id, coalesce(p_details, '{}'))
$$;

-- ───────────────────────── novo usuário → profile ─────────────────────────
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text := nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), '');
begin
  insert into public.profiles(id, full_name, display_name, phone)
  values (new.id, v_name, nullif(split_part(coalesce(v_name,''), ' ', 1), ''), nullif(new.phone, ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── convites (piloto fechado) ─────────────────────────
create or replace function public.redeem_invite(p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare v_inv public.invites;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and banned_at is not null) then
    raise exception 'invite_invalid';
  end if;
  select * into v_inv from public.invites
   where code = lower(trim(p_code)) and used_by is null and (expires_at is null or expires_at > now())
   for update;
  if not found then raise exception 'invite_invalid'; end if;   -- mensagem genérica (sem enumeração)
  update public.invites set used_by = auth.uid(), used_at = now() where id = v_inv.id;
  update public.profiles set invite_redeemed_at = coalesce(invite_redeemed_at, now()) where id = auth.uid();
  perform public.write_audit('invite.redeemed', 'invites', v_inv.id::text);
end $$;

create or replace function public.admin_create_invite(p_note text default null, p_expires_at timestamptz default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  insert into public.invites(note, created_by, expires_at) values (p_note, auth.uid(), p_expires_at) returning code into v_code;
  perform public.write_audit('invite.created', 'invites', v_code, jsonb_build_object('note', p_note));
  return v_code;
end $$;

-- ───────────────────────── verificações ─────────────────────────
-- Usuário apenas SOLICITA (status sempre 'pending'). Nunca altera status diretamente.
create or replace function public.submit_verification(p_kind text, p_vehicle_id uuid default null, p_paths text[] default '{}')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_existing public.verifications; v_path text;
begin
  if auth.uid() is null or not public.has_access() then raise exception 'forbidden'; end if;
  if p_kind not in ('identity','cnh','vehicle') then raise exception 'kind_not_available'; end if; -- transport_auth inativa no MVP
  if p_kind = 'vehicle' then
    if not exists (select 1 from public.vehicles where id = p_vehicle_id and owner_id = auth.uid()) then
      raise exception 'vehicle_not_found';
    end if;
  else
    p_vehicle_id := null;
  end if;
  foreach v_path in array coalesce(p_paths, '{}') loop
    if split_part(v_path, '/', 1) <> auth.uid()::text then raise exception 'invalid_document_path'; end if;
  end loop;

  select * into v_existing from public.verifications
   where user_id = auth.uid() and kind = p_kind and vehicle_id is not distinct from p_vehicle_id for update;
  if found then
    if v_existing.status = 'verified' then raise exception 'already_verified'; end if;
    update public.verifications set status = 'pending', document_paths = p_paths,
           reviewed_by = null, reviewed_at = null, review_note = null where id = v_existing.id
    returning id into v_id;
  else
    insert into public.verifications(user_id, kind, vehicle_id, status, document_paths)
    values (auth.uid(), p_kind, p_vehicle_id, 'pending', p_paths) returning id into v_id;
  end if;
  perform public.write_audit('verification.submitted', 'verifications', v_id::text, jsonb_build_object('kind', p_kind));
  return v_id;
end $$;

create or replace function public.admin_review_verification(p_id uuid, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_status not in ('verified','rejected','revoked') then raise exception 'invalid_status'; end if;
  select status into v_old from public.verifications where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  update public.verifications set status = p_status, reviewed_by = auth.uid(), reviewed_at = now(), review_note = p_note where id = p_id;
  perform public.write_audit('verification.reviewed', 'verifications', p_id::text,
          jsonb_build_object('from', v_old, 'to', p_status, 'note', p_note));
end $$;

-- Alterar dados que identificam o veículo invalida a conferência anterior.
create or replace function public.vehicle_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.plate, new.brand, new.model, new.year) is distinct from (old.plate, old.brand, old.model, old.year) then
    update public.verifications set status = 'pending', reviewed_by = null, reviewed_at = null
     where vehicle_id = new.id and status = 'verified';
  end if;
  return new;
end $$;
create trigger vehicles_changed after update on public.vehicles for each row execute function public.vehicle_changed();

-- ───────────────────────── banimento ─────────────────────────
create or replace function public.admin_set_ban(p_user uuid, p_banned boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_user = auth.uid() then raise exception 'cannot_ban_self'; end if;
  update public.profiles set banned_at = case when p_banned then now() end, ban_reason = case when p_banned then p_reason end where id = p_user;
  perform public.write_audit(case when p_banned then 'user.banned' else 'user.unbanned' end, 'profiles', p_user::text,
          jsonb_build_object('reason', p_reason));
end $$;

-- ───────────────────────── auditoria de rotas ─────────────────────────
create or replace function public.routes_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.active, new.price_cap_enabled, new.price_cap_cents) is distinct from (old.active, old.price_cap_enabled, old.price_cap_cents) then
    perform public.write_audit('route.updated', 'routes', new.id::text, jsonb_build_object(
      'origin', new.origin, 'destination', new.destination,
      'active', jsonb_build_array(old.active, new.active),
      'cap_enabled', jsonb_build_array(old.price_cap_enabled, new.price_cap_enabled),
      'cap_cents', jsonb_build_array(old.price_cap_cents, new.price_cap_cents)));
  end if;
  return new;
end $$;
create trigger routes_audit after update on public.routes for each row execute function public.routes_audit();

-- ───────────────────────── regras de viagem ─────────────────────────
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
  return new;
end $$;
create trigger trips_validate before insert or update on public.trips for each row execute function public.trips_validate();

-- ───────────────────────── regras de reserva ─────────────────────────
create or replace function public.bookings_validate() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_trip public.trips; v_pax public.profiles;
begin
  select * into v_trip from public.trips where id = new.trip_id for update;   -- serializa solicitações da mesma viagem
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
  new.price_cents := v_trip.price_cents;           -- preço congelado; cliente não define
  new.status := 'requested';
  new.passenger_contact_consent := false;
  new.driver_contact_consent := false;
  new.is_demo := v_trip.is_demo;
  return new;
end $$;
create trigger bookings_validate before insert on public.bookings for each row execute function public.bookings_validate();

create or replace function public.bookings_history() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.booking_status_history(booking_id, from_status, to_status, actor_id)
    values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status, auth.uid());
  end if;
  return new;
end $$;
create trigger bookings_history after insert or update on public.bookings for each row execute function public.bookings_history();

-- ───────────────────────── regras de avaliação ─────────────────────────
create or replace function public.ratings_validate() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_b public.bookings; v_driver uuid;
begin
  select b.* into v_b from public.bookings b where b.id = new.booking_id;
  if not found or v_b.status <> 'completed' then raise exception 'booking_not_completed'; end if;
  select driver_id into v_driver from public.trips where id = v_b.trip_id;
  if not ((new.rater_id = v_b.passenger_id and new.ratee_id = v_driver)
       or (new.rater_id = v_driver and new.ratee_id = v_b.passenger_id)) then
    raise exception 'invalid_rating_parties';
  end if;
  return new;
end $$;
create trigger ratings_validate before insert on public.ratings for each row execute function public.ratings_validate();
