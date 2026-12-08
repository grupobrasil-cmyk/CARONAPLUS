-- Etapa 3: publicar/despublicar viagens e busca pública.

-- Despublicar (published → draft) não pode abandonar solicitações/reservas ativas.
-- Cancelamento com reembolso é função própria (etapa 4).
create or replace function public.trips_guard_unpublish() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'published' and new.status = 'draft' and exists (
     select 1 from public.bookings where trip_id = new.id and status in ('requested','approved','confirmed','boarded')) then
    raise exception 'has_active_bookings';
  end if;
  return new;
end $$;
create trigger trips_guard_unpublish before update on public.trips
  for each row execute function public.trips_guard_unpublish();

-- View pública: acrescenta route_id (filtro de busca) ao final, sem quebrar colunas existentes.
create or replace view public.public_trips with (security_barrier = true) as
select
  t.id, r.origin, r.destination, t.departs_at, t.price_cents, t.seats_total,
  greatest(t.seats_total - (select coalesce(sum(b.seats), 0)::int from public.bookings b
            where b.trip_id = t.id and b.status in ('approved','confirmed','boarded','completed')), 0) as seats_available,
  t.women_only, t.allow_luggage, t.allow_pet, t.allow_smoking, t.is_demo,
  p.display_name as driver_first_name,
  exists (select 1 from public.verifications vf where vf.user_id = t.driver_id and vf.kind = 'identity' and vf.status = 'verified') as driver_identity_verified,
  exists (select 1 from public.verifications vf where vf.user_id = t.driver_id and vf.kind = 'cnh' and vf.status = 'verified') as driver_cnh_verified,
  exists (select 1 from public.verifications vf where vf.user_id = t.driver_id and vf.kind = 'vehicle' and vf.vehicle_id = t.vehicle_id and vf.status = 'verified') as vehicle_verified,
  v.brand as vehicle_brand, v.model as vehicle_model, v.color as vehicle_color,
  (select round(avg(rt.score)::numeric, 2) from public.ratings rt where rt.ratee_id = t.driver_id) as driver_rating_avg,
  (select count(*)::int from public.ratings rt where rt.ratee_id = t.driver_id) as driver_rating_count,
  (select count(*)::int from public.trips tt where tt.driver_id = t.driver_id and tt.status = 'completed') as driver_trips_completed,
  p.created_at as driver_member_since,
  t.route_id
from public.trips t
join public.routes r on r.id = t.route_id and r.active
join public.profiles p on p.id = t.driver_id and p.banned_at is null
join public.vehicles v on v.id = t.vehicle_id
where t.status = 'published' and t.departs_at > now();
grant select on public.public_trips to anon, authenticated;
