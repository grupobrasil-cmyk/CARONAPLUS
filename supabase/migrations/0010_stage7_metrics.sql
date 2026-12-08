-- Etapa 7: métricas por sentido (só admin), custos variáveis registrados, dados de demonstração isolados.
-- Convenção de janela: buscas/interesses/pedidos de vaga pela data de criação; ofertas, viagens, reservas e taxas pela data de SAÍDA da viagem.
-- Dados de demonstração (is_demo) nunca entram: toda função abaixo filtra `not is_demo`.

-- ───────────────────────── demonstração derivada do usuário (não depende do cliente) ─────────────────────────
alter table public.search_events add column is_demo boolean not null default false;

create or replace function public.trips_demo() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.is_demo := new.is_demo or coalesce((select is_demo from public.profiles where id = new.driver_id), false);
  return new;
end $$;
create trigger trips_a_demo before insert on public.trips for each row execute function public.trips_demo();

-- executa depois de bookings_validate (ordem alfabética dos triggers): demo se a viagem OU a pessoa for demo
create or replace function public.bookings_demo() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.is_demo := new.is_demo or coalesce((select is_demo from public.profiles where id = new.passenger_id), false);
  return new;
end $$;
create trigger bookings_z_demo before insert on public.bookings for each row execute function public.bookings_demo();

create or replace function public.interests_validate() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.desired_date < current_date or new.desired_date > current_date + 90 then raise exception 'date_out_of_range'; end if;
  if (select count(*) from public.interests where user_id = new.user_id and desired_date >= current_date) >= 20 then raise exception 'too_many_interests'; end if;
  new.is_demo := new.is_demo or coalesce((select is_demo from public.profiles where id = new.user_id), false);
  return new;
end $$;

-- ───────────────────────── custos variáveis registrados (manual; o admin lança) ─────────────────────────
create table public.cost_entries (
  id uuid primary key default gen_random_uuid(),
  route_id uuid references public.routes(id),               -- null = custo geral (não alocado a um sentido)
  kind text not null check (kind in ('gateway','sms','email','hospedagem','outro')),
  amount_cents int not null check (amount_cents > 0),
  occurred_on date not null,
  note text check (char_length(note) <= 200),
  is_demo boolean not null default false,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index on public.cost_entries(occurred_on);
alter table public.cost_entries enable row level security;
grant select on public.cost_entries to authenticated;
create policy cost_entries_admin_select on public.cost_entries for select to authenticated using (public.is_admin());

create or replace function public.admin_add_cost(p_route uuid, p_kind text, p_amount int, p_on date, p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_on is null or p_on > current_date + 1 or p_on < current_date - 800 then raise exception 'invalid_range'; end if;
  insert into public.cost_entries(route_id, kind, amount_cents, occurred_on, note, created_by)
  values (p_route, p_kind, p_amount, p_on, nullif(trim(p_note), ''), auth.uid()) returning id into v_id;
  perform public.write_audit('cost.added', 'cost_entries', v_id::text, jsonb_build_object('kind', p_kind, 'amount_cents', p_amount));
  return v_id;
end $$;

create or replace function public.admin_delete_cost(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  delete from public.cost_entries where id = p_id and not is_demo;
  perform public.write_audit('cost.deleted', 'cost_entries', p_id::text);
end $$;

-- ───────────────────────── métricas por sentido ─────────────────────────
create or replace function public.metrics_window(p_from date, p_to date, out t0 timestamptz, out t1 timestamptz) language plpgsql immutable as $$
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then raise exception 'invalid_range'; end if;
  t0 := (p_from::timestamp + interval '3 hours') at time zone 'UTC';          -- 00:00 em Tocantins (UTC-3)
  t1 := ((p_to + 1)::timestamp + interval '3 hours') at time zone 'UTC';
end $$;

create or replace function public.admin_metrics(p_from date, p_to date) returns table (
  route_id uuid, origin text, destination text, active boolean,
  searches int, searches_no_result int, interested_people int, interests int,
  drivers_with_offers int, trips_offered int,
  requests int, accepted int, rejected int, confirmed int,
  trips_completed int, seats_offered int, seats_used int,
  cancelled_after_confirm int, trips_cancelled int, no_shows int,
  fee_cents bigint, cost_cents bigint)
language plpgsql stable security definer set search_path = public as $$
declare w record;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into w from public.metrics_window(p_from, p_to);
  return query
  select r.id, r.origin, r.destination, r.active,
    (select count(*)::int from public.search_events s where s.route_id = r.id and not s.is_demo and s.created_at >= w.t0 and s.created_at < w.t1),
    (select count(*)::int from public.search_events s where s.route_id = r.id and not s.is_demo and s.results = 0 and s.created_at >= w.t0 and s.created_at < w.t1),
    (select count(distinct i.user_id)::int from public.interests i where i.route_id = r.id and not i.is_demo and i.created_at >= w.t0 and i.created_at < w.t1),
    (select count(*)::int from public.interests i where i.route_id = r.id and not i.is_demo and i.created_at >= w.t0 and i.created_at < w.t1),
    (select count(distinct t.driver_id)::int from public.trips t where t.route_id = r.id and not t.is_demo and t.status <> 'draft' and t.departs_at >= w.t0 and t.departs_at < w.t1),
    (select count(*)::int from public.trips t where t.route_id = r.id and not t.is_demo and t.status <> 'draft' and t.departs_at >= w.t0 and t.departs_at < w.t1),
    (select count(*)::int from public.bookings b join public.trips t on t.id = b.trip_id
       where t.route_id = r.id and not t.is_demo and not b.is_demo and t.departs_at >= w.t0 and t.departs_at < w.t1),
    (select count(*)::int from public.bookings b join public.trips t on t.id = b.trip_id
       where t.route_id = r.id and not t.is_demo and not b.is_demo and t.departs_at >= w.t0 and t.departs_at < w.t1
         and exists (select 1 from public.booking_status_history h where h.booking_id = b.id and h.to_status = 'approved')),
    (select count(*)::int from public.bookings b join public.trips t on t.id = b.trip_id
       where t.route_id = r.id and not t.is_demo and not b.is_demo and t.departs_at >= w.t0 and t.departs_at < w.t1
         and exists (select 1 from public.booking_status_history h where h.booking_id = b.id and h.to_status = 'rejected')),
    (select count(*)::int from public.bookings b join public.trips t on t.id = b.trip_id
       where t.route_id = r.id and not t.is_demo and not b.is_demo and t.departs_at >= w.t0 and t.departs_at < w.t1
         and exists (select 1 from public.booking_status_history h where h.booking_id = b.id and h.to_status = 'confirmed')),
    (select count(*)::int from public.trips t where t.route_id = r.id and not t.is_demo and t.status = 'completed' and t.departs_at >= w.t0 and t.departs_at < w.t1),
    (select coalesce(sum(t.seats_total), 0)::int from public.trips t where t.route_id = r.id and not t.is_demo and t.status = 'completed' and t.departs_at >= w.t0 and t.departs_at < w.t1),
    (select coalesce(sum(b.seats), 0)::int from public.bookings b join public.trips t on t.id = b.trip_id
       where t.route_id = r.id and not t.is_demo and not b.is_demo and t.status = 'completed' and b.status = 'completed' and t.departs_at >= w.t0 and t.departs_at < w.t1),
    (select count(*)::int from public.bookings b join public.trips t on t.id = b.trip_id
       where t.route_id = r.id and not t.is_demo and not b.is_demo and t.departs_at >= w.t0 and t.departs_at < w.t1
         and b.status in ('cancelled_by_passenger', 'cancelled_by_driver')
         and exists (select 1 from public.booking_status_history h where h.booking_id = b.id and h.to_status = 'confirmed')),
    (select count(*)::int from public.trips t where t.route_id = r.id and not t.is_demo and t.status = 'cancelled' and t.departs_at >= w.t0 and t.departs_at < w.t1),
    (select count(*)::int from public.bookings b join public.trips t on t.id = b.trip_id
       where t.route_id = r.id and not t.is_demo and not b.is_demo and b.status = 'no_show' and t.departs_at >= w.t0 and t.departs_at < w.t1),
    -- taxa reconhecida quando o pagamento é liberado: (valor liberado) − (repasse ao motorista)
    (select coalesce(sum((case when p.retained_cents > 0 then p.retained_cents else p.amount_cents end) - p.payout_cents), 0)::bigint
       from public.payments p join public.bookings b on b.id = p.booking_id join public.trips t on t.id = b.trip_id
       where t.route_id = r.id and not t.is_demo and not b.is_demo and p.payout_cents is not null and t.departs_at >= w.t0 and t.departs_at < w.t1),
    (select coalesce(sum(c.amount_cents), 0)::bigint from public.cost_entries c
       where c.route_id = r.id and not c.is_demo and c.occurred_on between p_from and p_to)
  from public.routes r order by r.origin, r.destination;
end $$;

-- custos gerais (sem sentido) no período
create or replace function public.admin_costs_general(p_from date, p_to date) returns bigint
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  perform public.metrics_window(p_from, p_to);
  return (select coalesce(sum(amount_cents), 0) from public.cost_entries where route_id is null and not is_demo and occurred_on between p_from and p_to);
end $$;

-- Reutilização: pessoas (passageiros ou motoristas) cuja 1ª viagem concluída caiu na janela e que voltaram a viajar em 7 / 30 dias.
-- Só entram na coorte quem já teve tempo de voltar (1ª viagem + prazo ≤ agora); mostramos o tamanho da coorte.
create or replace function public.admin_reuse(p_from date, p_to date) returns table (
  route_id uuid, cohort7 int, returned7 int, cohort30 int, returned30 int)
language plpgsql stable security definer set search_path = public as $$
declare w record;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into w from public.metrics_window(p_from, p_to);
  return query
  with parts as (
    select b.passenger_id as user_id, t.id as trip_id, t.route_id as rid, t.departs_at as dep
      from public.bookings b join public.trips t on t.id = b.trip_id
     where b.status = 'completed' and t.status = 'completed' and not b.is_demo and not t.is_demo
    union all
    select t.driver_id, t.id, t.route_id, t.departs_at
      from public.trips t
     where t.status = 'completed' and not t.is_demo
       and exists (select 1 from public.bookings b where b.trip_id = t.id and b.status = 'completed' and not b.is_demo)
  ), firsts as (
    select distinct on (user_id) user_id, trip_id, rid, dep from parts order by user_id, dep
  ), f as (
    select fi.rid, fi.dep,
      exists (select 1 from parts q where q.user_id = fi.user_id and q.trip_id <> fi.trip_id and q.dep > fi.dep and q.dep <= fi.dep + interval '7 days') as back7,
      exists (select 1 from parts q where q.user_id = fi.user_id and q.trip_id <> fi.trip_id and q.dep > fi.dep and q.dep <= fi.dep + interval '30 days') as back30
    from firsts fi where fi.dep >= w.t0 and fi.dep < w.t1
  )
  select r.id,
    (select count(*)::int from f where f.rid = r.id and f.dep + interval '7 days' <= now()),
    (select count(*)::int from f where f.rid = r.id and f.dep + interval '7 days' <= now() and f.back7),
    (select count(*)::int from f where f.rid = r.id and f.dep + interval '30 days' <= now()),
    (select count(*)::int from f where f.rid = r.id and f.dep + interval '30 days' <= now() and f.back30)
  from public.routes r order by r.origin, r.destination;
end $$;

-- Procura agregada por sentido × dia da semana (0 = domingo) × hora (null = sem horário). Sem identificar pessoas.
create or replace function public.admin_demand(p_from date, p_to date) returns table (
  route_id uuid, source text, weekday int, hour int, n int)
language plpgsql stable security definer set search_path = public as $$
declare w record;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into w from public.metrics_window(p_from, p_to);
  return query
  select d.rid, d.src, d.wd, d.hr, count(*)::int from (
    select s.route_id as rid, 'busca'::text as src,
           extract(dow from coalesce(s.desired_date, ((s.created_at at time zone 'UTC') - interval '3 hours')::date))::int as wd, null::int as hr
      from public.search_events s where not s.is_demo and s.created_at >= w.t0 and s.created_at < w.t1
    union all
    select i.route_id, 'interesse', extract(dow from i.desired_date)::int, extract(hour from i.time_from)::int
      from public.interests i where not i.is_demo and i.created_at >= w.t0 and i.created_at < w.t1
    union all
    select t.route_id, 'solicitacao',
           extract(dow from ((t.departs_at at time zone 'UTC') - interval '3 hours'))::int,
           extract(hour from ((t.departs_at at time zone 'UTC') - interval '3 hours'))::int
      from public.bookings b join public.trips t on t.id = b.trip_id
     where not b.is_demo and not t.is_demo and b.created_at >= w.t0 and b.created_at < w.t1
  ) d group by d.rid, d.src, d.wd, d.hr order by 1, 2, 3, 4;
end $$;

-- Quanto de demonstração existe (e portanto foi deixado de fora das métricas)
create or replace function public.admin_demo_counts() returns table (trips int, bookings int, interests int, searches int, costs int, people int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query select
    (select count(*)::int from public.trips where is_demo), (select count(*)::int from public.bookings where is_demo),
    (select count(*)::int from public.interests where is_demo), (select count(*)::int from public.search_events where is_demo),
    (select count(*)::int from public.cost_entries where is_demo), (select count(*)::int from public.profiles where is_demo);
end $$;

-- ───────────────────────── permissões ─────────────────────────
revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_admin(), public.has_access() to anon, authenticated;
grant execute on function public.trip_share_view(text) to anon, authenticated;
grant execute on function public.join_waitlist(uuid), public.leave_waitlist(uuid), public.waitlist_position(uuid),
  public.trip_waitlist_count(uuid), public.copy_trip(uuid, jsonb) to authenticated;
grant execute on function public.redeem_invite(text), public.submit_verification(text, uuid, text[]),
  public.admin_create_invite(text, timestamptz), public.admin_review_verification(uuid, text, text),
  public.admin_set_ban(uuid, boolean, text), public.admin_log_document_view(uuid, text), public.admin_resolve_report(uuid, text),
  public.is_trip_driver(uuid), public.is_trip_passenger(uuid), public.driver_decide_booking(uuid, boolean, text),
  public.cancel_booking(uuid, text), public.cancel_trip(uuid, text), public.refund_preview(uuid),
  public.set_contact_consent(uuid, boolean), public.get_contact_phone(uuid), public.start_trip(uuid), public.mark_boarded(uuid),
  public.mark_no_show(uuid), public.complete_trip(uuid), public.admin_resolve_payment(uuid, text, text), public.vehicle_plate_for_booking(uuid),
  public.trigger_sos(uuid, double precision, double precision), public.report_user(uuid, text, text), public.block_user(uuid) to authenticated;
grant execute on function public.admin_add_cost(uuid, text, int, date, text), public.admin_delete_cost(uuid),
  public.admin_metrics(date, date), public.admin_costs_general(date, date), public.admin_reuse(date, date),
  public.admin_demand(date, date), public.admin_demo_counts() to authenticated;
grant execute on function public.create_payment_record(uuid, text, text, text), public.confirm_payment(text), public.mark_refunded(uuid, int),
  public.expire_stale_bookings(), public.claim_payout(uuid), public.mark_payout(uuid, text, boolean), public.flag_stale_trips(), public.purge_old_tracking() to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
