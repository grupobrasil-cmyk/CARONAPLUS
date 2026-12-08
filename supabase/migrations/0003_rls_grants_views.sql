-- RLS em TODAS as tabelas (negar por padrão), grants mínimos, views públicas e storage privado.

-- ───────────────────────── privilégios base ─────────────────────────
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- Helpers security definer: evitam recursão de RLS entre trips ↔ bookings.
create or replace function public.is_trip_driver(p_trip uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.trips where id = p_trip and driver_id = auth.uid()) $$;
create or replace function public.is_trip_passenger(p_trip uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.bookings where trip_id = p_trip and passenger_id = auth.uid()) $$;
revoke execute on function public.is_trip_driver(uuid), public.is_trip_passenger(uuid) from public;

grant usage on schema public to anon, authenticated;
grant execute on function public.is_trip_driver(uuid), public.is_trip_passenger(uuid) to authenticated;
grant execute on function public.is_admin(), public.has_access() to anon, authenticated;
grant execute on function public.redeem_invite(text), public.submit_verification(text, uuid, text[]),
      public.admin_create_invite(text, timestamptz), public.admin_review_verification(uuid, text, text),
      public.admin_set_ban(uuid, boolean, text) to authenticated;

-- ───────────────────────── habilitar RLS ─────────────────────────
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ───────────────────────── profiles ─────────────────────────
grant select on public.profiles to authenticated;
grant update (full_name, display_name, phone, gender, avatar_url, bio) on public.profiles to authenticated;
create policy profiles_select on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
-- role, banned_at, invite_redeemed_at, is_demo: sem grant de coluna → só funções/service_role alteram.

-- ───────────────────────── invites (apenas admin lê; criação via função) ─────────────────────────
grant select on public.invites to authenticated;
create policy invites_admin_select on public.invites for select to authenticated using (public.is_admin());

-- ───────────────────────── vehicles ─────────────────────────
grant select, insert, update, delete on public.vehicles to authenticated;
create policy vehicles_select on public.vehicles for select to authenticated using (owner_id = auth.uid() or public.is_admin());
create policy vehicles_insert on public.vehicles for insert to authenticated with check (owner_id = auth.uid() and public.has_access());
create policy vehicles_update on public.vehicles for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy vehicles_delete on public.vehicles for delete to authenticated using (owner_id = auth.uid());

-- ───────────────────────── verifications (somente leitura para o dono; escrita por funções) ─────────────────────────
grant select on public.verifications to authenticated;
create policy verifications_select on public.verifications for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- ───────────────────────── routes ─────────────────────────
grant select on public.routes to anon, authenticated;
grant update (active, price_cap_enabled, price_cap_cents) on public.routes to authenticated;
create policy routes_select_active on public.routes for select to anon, authenticated using (active or public.is_admin());
create policy routes_admin_update on public.routes for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ───────────────────────── trips ─────────────────────────
grant select, insert on public.trips to authenticated;
grant update (departs_at, seats_total, price_cents, meeting_point, allow_luggage, allow_pet, allow_smoking, women_only, notes, status)
  on public.trips to authenticated;
create policy trips_select on public.trips for select to authenticated using (
  driver_id = auth.uid() or public.is_admin() or public.is_trip_passenger(id));
create policy trips_insert on public.trips for insert to authenticated with check (
  driver_id = auth.uid() and public.has_access() and status in ('draft','published') and not is_demo);
create policy trips_update on public.trips for update to authenticated
  using (driver_id = auth.uid() and public.has_access() and status in ('draft','published'))
  with check (driver_id = auth.uid() and status in ('draft','published'));
-- cancelamento/início/conclusão: funções dedicadas (etapas 4–5), pois afetam reservas e pagamentos.

-- ───────────────────────── bookings ─────────────────────────
grant select, insert (trip_id, passenger_id, seats) on public.bookings to authenticated;
create policy bookings_select on public.bookings for select to authenticated using (
  passenger_id = auth.uid() or public.is_admin() or public.is_trip_driver(trip_id));
create policy bookings_insert on public.bookings for insert to authenticated with check (
  passenger_id = auth.uid() and public.has_access());
-- transições de estado (aprovar, recusar, cancelar, embarcar…) só por funções security definer.

grant select on public.booking_status_history to authenticated;
create policy history_select on public.booking_status_history for select to authenticated using (
  exists (select 1 from public.bookings b where b.id = booking_id));   -- herda a RLS de bookings

-- ───────────────────────── payments (somente leitura) ─────────────────────────
grant select on public.payments to authenticated;
create policy payments_select on public.payments for select to authenticated using (
  exists (select 1 from public.bookings b where b.id = booking_id) or public.is_admin());

-- ───────────────────────── ratings ─────────────────────────
grant select, insert (booking_id, rater_id, ratee_id, score, comment) on public.ratings to authenticated;
create policy ratings_select on public.ratings for select to authenticated using (rater_id = auth.uid() or ratee_id = auth.uid() or public.is_admin());
create policy ratings_insert on public.ratings for insert to authenticated with check (rater_id = auth.uid() and public.has_access());

-- ───────────────────────── reports / blocks ─────────────────────────
grant select, insert (reporter_id, reported_id, trip_id, reason, details) on public.reports to authenticated;
grant update (status) on public.reports to authenticated;
create policy reports_select on public.reports for select to authenticated using (reporter_id = auth.uid() or public.is_admin());
create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid());
create policy reports_admin_update on public.reports for update to authenticated using (public.is_admin()) with check (public.is_admin());

grant select, insert, delete on public.user_blocks to authenticated;
create policy blocks_select on public.user_blocks for select to authenticated using (blocker_id = auth.uid());
create policy blocks_insert on public.user_blocks for insert to authenticated with check (blocker_id = auth.uid());
create policy blocks_delete on public.user_blocks for delete to authenticated using (blocker_id = auth.uid());

-- ───────────────────────── emergência / rastreio ─────────────────────────
grant select, insert, update, delete on public.emergency_contacts to authenticated;
create policy ec_all on public.emergency_contacts for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert on public.trip_tracking to authenticated;
create policy tracking_select on public.trip_tracking for select to authenticated using (
  user_id = auth.uid() or public.is_admin()
  or public.is_trip_driver(trip_id));
create policy tracking_insert on public.trip_tracking for insert to authenticated with check (
  user_id = auth.uid() and exists (
    select 1 from public.trips t where t.id = trip_id and t.status = 'in_progress'
      and (t.driver_id = auth.uid() or exists (select 1 from public.bookings b
            where b.trip_id = t.id and b.passenger_id = auth.uid() and b.status in ('confirmed','boarded')))));

grant select, insert, delete on public.trip_shares to authenticated;
create policy shares_select on public.trip_shares for select to authenticated using (created_by = auth.uid());
create policy shares_insert on public.trip_shares for insert to authenticated with check (
  created_by = auth.uid() and expires_at <= now() + interval '24 hours' and exists (
    select 1 from public.trips t where t.id = trip_id and (t.driver_id = auth.uid() or exists (
      select 1 from public.bookings b where b.trip_id = t.id and b.passenger_id = auth.uid() and b.status in ('confirmed','boarded')))));
create policy shares_delete on public.trip_shares for delete to authenticated using (created_by = auth.uid());

-- ───────────────────────── Fase 2 ─────────────────────────
grant select, insert, update, delete on public.routines to authenticated;
create policy routines_all on public.routines for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, delete on public.interests to authenticated;
create policy interests_select on public.interests for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy interests_insert on public.interests for insert to authenticated with check (user_id = auth.uid() and not is_demo);
create policy interests_delete on public.interests for delete to authenticated using (user_id = auth.uid());

grant select, insert, delete on public.waitlist to authenticated;
create policy waitlist_select on public.waitlist for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy waitlist_insert on public.waitlist for insert to authenticated with check (user_id = auth.uid() and public.has_access());
create policy waitlist_delete on public.waitlist for delete to authenticated using (user_id = auth.uid());

-- ───────────────────────── configurações / auditoria ─────────────────────────
grant select, update (value) on public.platform_settings to authenticated;
create policy settings_admin_select on public.platform_settings for select to authenticated using (public.is_admin());
create policy settings_admin_update on public.platform_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.audit_log to authenticated;
create policy audit_admin_select on public.audit_log for select to authenticated using (public.is_admin());
-- sem insert/update/delete: só write_audit() (security definer) grava; registros são imutáveis.

-- ───────────────────────── view pública da viagem (exposição mínima) ─────────────────────────
-- Roda com privilégios do dono (ignora RLS) e expõe SÓ campos públicos: sem telefone, documentos, placa, sobrenome ou ponto de encontro.
create view public.public_trips with (security_barrier = true) as
select
  t.id,
  r.origin, r.destination,
  t.departs_at,
  t.price_cents,
  t.seats_total,
  greatest(t.seats_total - (select coalesce(sum(b.seats), 0)::int from public.bookings b
            where b.trip_id = t.id and b.status in ('approved','confirmed','boarded','completed')), 0) as seats_available,
  t.women_only, t.allow_luggage, t.allow_pet, t.allow_smoking,
  t.is_demo,
  p.display_name as driver_first_name,
  exists (select 1 from public.verifications vf where vf.user_id = t.driver_id and vf.kind = 'identity' and vf.status = 'verified') as driver_identity_verified,
  exists (select 1 from public.verifications vf where vf.user_id = t.driver_id and vf.kind = 'cnh' and vf.status = 'verified') as driver_cnh_verified,
  exists (select 1 from public.verifications vf where vf.user_id = t.driver_id and vf.kind = 'vehicle' and vf.vehicle_id = t.vehicle_id and vf.status = 'verified') as vehicle_verified,
  v.brand as vehicle_brand, v.model as vehicle_model, v.color as vehicle_color,
  (select round(avg(rt.score)::numeric, 2) from public.ratings rt where rt.ratee_id = t.driver_id) as driver_rating_avg,
  (select count(*)::int from public.ratings rt where rt.ratee_id = t.driver_id) as driver_rating_count,
  (select count(*)::int from public.trips tt where tt.driver_id = t.driver_id and tt.status = 'completed') as driver_trips_completed,
  p.created_at as driver_member_since
from public.trips t
join public.routes r on r.id = t.route_id and r.active
join public.profiles p on p.id = t.driver_id and p.banned_at is null
join public.vehicles v on v.id = t.vehicle_id
where t.status = 'published' and t.departs_at > now();
grant select on public.public_trips to anon, authenticated;

-- ───────────────────────── storage: bucket privado de documentos ─────────────────────────
insert into storage.buckets (id, name, public) values ('documents', 'documents', false)
on conflict (id) do update set public = false;

-- Usuário só envia para a própria pasta ({uid}/...); NINGUÉM além do admin lê.
create policy documents_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text and public.has_access());
create policy documents_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'documents' and public.is_admin());
