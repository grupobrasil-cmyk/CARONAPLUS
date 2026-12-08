\set ON_ERROR_STOP off
begin;
-- 1) carrega a demonstração (supabase/seed/demo.sql) para provar que ela NUNCA entra nas métricas reais
\ir ../../seed/demo.sql

insert into auth.users(id, phone) values
 ('a7000000-0000-0000-0000-000000000001', '+5563900000071'),
 ('d7000000-0000-0000-0000-000000000002', '+5563900000072'),
 ('b7000000-0000-0000-0000-000000000003', '+5563900000073'),
 ('c7000000-0000-0000-0000-000000000004', '+5563900000074'),
 ('e7000000-0000-0000-0000-000000000005', '+5563900000075');
update public.profiles set role='admin', invite_redeemed_at=now() where id='a7000000-0000-0000-0000-000000000001';
update public.profiles set invite_redeemed_at=now(), display_name='Davi' where id='d7000000-0000-0000-0000-000000000002';
update public.profiles set invite_redeemed_at=now(), display_name='Paulo' where id='b7000000-0000-0000-0000-000000000003';
update public.profiles set invite_redeemed_at=now(), display_name='Paula' where id='c7000000-0000-0000-0000-000000000004';
update public.profiles set invite_redeemed_at=now(), display_name='Pedro' where id='e7000000-0000-0000-0000-000000000005';

create or replace function t.paid_booking(p_trip uuid, p_pax uuid, p_drv uuid, p_ref text, p_seats int default 1) returns uuid language plpgsql as $$
declare bk uuid;
begin
  perform t.as_user(p_pax);
  insert into public.bookings(trip_id, passenger_id, seats) values (p_trip, p_pax, p_seats) returning id into bk;
  perform t.as_user(p_drv); perform public.driver_decide_booking(bk, true);
  perform t.as_super(); execute 'set local role service_role';
  perform public.create_payment_record(bk, 'fake', p_ref, 'X'); perform public.confirm_payment(p_ref);
  perform t.as_super();
  return bk;
end $$;

-- viagem completa (publica → reserva paga → inicia → embarca → conclui) e depois "volta no tempo" a data de saída
create or replace function t.done_trip(p_drv uuid, p_route uuid, p_veh uuid, p_pax uuid, p_ago int, p_ref text, p_day int) returns uuid language plpgsql as $$
declare tr uuid; bk uuid;
begin
  perform t.as_user(p_drv);
  insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
    values (p_drv,p_route,p_veh, now() + (p_day || ' days')::interval, 3, 9000, 'Posto', 'published') returning id into tr;
  bk := t.paid_booking(tr, p_pax, p_drv, p_ref);
  perform t.as_super(); update public.trips set departs_at = now() + interval '30 minutes' where id = tr;
  perform t.as_user(p_drv); perform public.start_trip(tr); perform public.mark_boarded(bk); perform public.complete_trip(tr);
  perform t.as_super(); update public.trips set departs_at = now() - (p_ago || ' days')::interval where id = tr;
  return tr;
end $$;

do $$
declare adm uuid := 'a7000000-0000-0000-0000-000000000001'; drv uuid := 'd7000000-0000-0000-0000-000000000002';
        p1 uuid := 'b7000000-0000-0000-0000-000000000003'; p2 uuid := 'c7000000-0000-0000-0000-000000000004'; p3 uuid := 'e7000000-0000-0000-0000-000000000005';
        demo_drv uuid := 'de000000-0000-4000-8000-000000000001'; demo_px uuid := 'de000000-0000-4000-8000-000000000003';
        rp uuid; ri uuid; veh uuid; ver uuid; t4 uuid; t5 uuid; t6 uuid; bk uuid; bkx uuid; bkr uuid; bkp3 uuid; dt4 uuid; bkd uuid; bkn uuid;
        m record; ru record; f date := current_date - 60; l date := current_date + 30; c int; w3 int;
begin
  raise notice '── etapa 7: demonstração isolada';
  perform t.as_user(adm);
  perform t.ok((select trips >= 6 and bookings >= 4 and searches >= 10 and costs >= 1 and people = 5 from public.admin_demo_counts()), 'demonstração carregada e contabilizada à parte');
  perform t.ok((select count(*) = 0 from public.routes where active), 'sentidos voltam ao estado anterior (inativos) após a carga de demonstração');
  perform t.ok((select count(*) = 4 and bool_and(searches = 0 and searches_no_result = 0 and interested_people = 0 and interests = 0 and drivers_with_offers = 0 and trips_offered = 0
        and requests = 0 and accepted = 0 and rejected = 0 and confirmed = 0 and trips_completed = 0 and seats_offered = 0 and seats_used = 0
        and cancelled_after_confirm = 0 and trips_cancelled = 0 and no_shows = 0 and fee_cents = 0 and cost_cents = 0) from public.admin_metrics(f, l)), 'com só demonstração no banco, TODAS as métricas reais são zero');
  perform t.ok((select count(*) = 0 from public.admin_demand(f, l)), 'procura agregada ignora demonstração');
  perform t.ok((select coalesce(sum(cohort7 + returned7 + cohort30 + returned30), 0) = 0 from public.admin_reuse(f, l)), 'reutilização ignora demonstração');
  perform t.ok(public.admin_costs_general(f, l) = 0, 'custo geral de demonstração fora do total');

  update public.routes set active = true where origin = 'Palmas' and destination = 'Itacajá';
  update public.platform_settings set value = '1000'::jsonb where key = 'fee_bps';
  select id into rp from public.routes where origin = 'Palmas' and destination = 'Itacajá';
  select id into ri from public.routes where origin = 'Itacajá' and destination = 'Palmas';

  -- dados reais
  perform t.as_user(drv);
  insert into public.vehicles(owner_id, brand, model, color, plate, seats) values (drv,'Fiat','Argo','Prata','ABC1D23',4) returning id into veh;
  perform public.submit_verification('identity'); perform public.submit_verification('cnh'); perform public.submit_verification('vehicle', veh);
  perform t.as_user(p1); perform public.submit_verification('identity');
  perform t.as_user(p2); perform public.submit_verification('identity');
  perform t.as_user(p3); perform public.submit_verification('identity');
  perform t.as_user(adm);
  for ver in select id from public.verifications where user_id in (drv, p1, p2, p3) loop perform public.admin_review_verification(ver, 'verified'); end loop;

  raise notice '── demonstração marcada pelo usuário, não pelo cliente';
  perform t.as_user(demo_drv);
  perform t.err(format($q$insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
    select %L, %L, v.id, now() + interval '10 days', 2, 5000, 'Posto', 'published' from public.vehicles v where v.owner_id = %L$q$, demo_drv, rp, demo_drv), 'row-level|policy|violates', 'usuário demo não publica viagem pelo cliente');
  perform t.as_super();
  insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
    select demo_drv, rp, v.id, now() + interval '10 days', 2, 5000, 'Posto', 'published' from public.vehicles v where v.owner_id = demo_drv;
  perform t.ok((select is_demo from public.trips where driver_id = demo_drv and departs_at > now() + interval '9 days' and departs_at < now() + interval '11 days'), 'viagem de motorista demo nasce is_demo (derivado do usuário)');
  perform t.as_user(demo_drv);
  perform t.err(format($q$insert into public.interests(user_id,route_id,desired_date) values (%L,%L,current_date + 4)$q$, demo_drv, rp), 'row-level|policy|violates', 'usuário demo não cria interesse real');

  perform t.done_trip(drv, rp, veh, p1, 20, 'r1', 1);
  perform t.done_trip(drv, rp, veh, p1, 18, 'r2', 2);
  perform t.done_trip(drv, rp, veh, p2, 21, 'r3', 3);

  -- viagem com embarque + falta (falta não paga o motorista e não conta taxa)
  perform t.as_user(drv);
  insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
    values (drv,rp,veh, now() + interval '7 days', 3, 9000, 'Posto', 'published') returning id into dt4;
  bkd := t.paid_booking(dt4, p1, drv, 'r4a'); bkn := t.paid_booking(dt4, p3, drv, 'r4b');
  perform t.as_super(); update public.trips set departs_at = now() + interval '30 minutes' where id = dt4;
  perform t.as_user(drv); perform public.start_trip(dt4); perform public.mark_boarded(bkd);
  perform t.as_super(); update public.trips set departs_at = now() - interval '20 minutes' where id = dt4;
  perform t.as_user(drv); perform public.mark_no_show(bkn); perform public.complete_trip(dt4);

  -- viagem futura: cancelamento após confirmar, recusa, pedido pendente; e um pedido de pessoa demo (não conta)
  perform t.as_user(drv);
  insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
    values (drv,rp,veh, now() + interval '5 days', 3, 9000, 'Posto', 'published') returning id into t4;
  bk := t.paid_booking(t4, p1, drv, 'r5');
  perform t.as_user(p1); perform public.cancel_booking(bk);
  perform t.as_user(p2); insert into public.bookings(trip_id,passenger_id,seats) values (t4, p2, 1) returning id into bkr;
  perform t.as_user(drv); perform public.driver_decide_booking(bkr, false, 'lotado');
  perform t.as_user(p3); insert into public.bookings(trip_id,passenger_id,seats) values (t4, p3, 1) returning id into bkp3;
  perform t.as_user(demo_px); insert into public.bookings(trip_id,passenger_id,seats) values (t4, demo_px, 1) returning id into bkx;
  perform t.as_super();
  perform t.ok((select is_demo from public.bookings where id = bkx), 'pedido de pessoa demo em viagem real nasce is_demo');

  -- viagem cancelada pelo motorista
  perform t.as_user(drv);
  insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
    values (drv,rp,veh, now() + interval '6 days', 3, 9000, 'Posto', 'published') returning id into t5;
  perform public.cancel_trip(t5, 'carro quebrou');

  -- buscas e interesses reais; custos lançados
  perform t.as_super();
  insert into public.search_events(route_id, desired_date, results) values (rp, current_date + 1, 0), (rp, current_date + 2, 0), (rp, current_date + 3, 2), (ri, current_date + 1, 0);
  perform t.as_user(p1);
  insert into public.interests(user_id,route_id,desired_date,time_from,time_to) values (p1, rp, current_date + 3, '06:00', '09:00'), (p1, rp, current_date + 5, '17:00', '19:00');
  perform t.as_user(p2);
  insert into public.interests(user_id,route_id,desired_date,time_from,time_to) values (p2, rp, current_date + 3, '06:30', '08:00');
  perform t.as_user(adm);
  perform public.admin_add_cost(rp, 'gateway', 500, current_date, 'taxa do provedor');
  perform public.admin_add_cost(null, 'hospedagem', 300, current_date, 'servidor');

  raise notice '── métricas do sentido Palmas → Itacajá';
  select * into m from public.admin_metrics(f, l) where route_id = rp;
  perform t.ok(m.searches = 3 and m.searches_no_result = 2, format('buscas 3, sem resultado 2 (veio %s/%s)', m.searches, m.searches_no_result));
  perform t.ok(m.interested_people = 2 and m.interests = 3, format('2 pessoas interessadas, 3 interesses (veio %s/%s)', m.interested_people, m.interests));
  perform t.ok(m.drivers_with_offers = 1 and m.trips_offered = 6, format('1 motorista, 6 ofertas (veio %s/%s)', m.drivers_with_offers, m.trips_offered));
  perform t.ok(m.requests = 8, format('8 solicitações, sem a da pessoa demo (veio %s)', m.requests));
  perform t.ok(m.accepted = 6 and m.rejected = 1 and m.confirmed = 6, format('aceitas 6, recusadas 1, confirmadas 6 (veio %s/%s/%s)', m.accepted, m.rejected, m.confirmed));
  perform t.ok(m.trips_completed = 4 and m.seats_offered = 12 and m.seats_used = 4, format('4 concluídas, 4 de 12 vagas ocupadas (veio %s, %s/%s)', m.trips_completed, m.seats_used, m.seats_offered));
  perform t.ok(m.cancelled_after_confirm = 1 and m.trips_cancelled = 1 and m.no_shows = 1, format('1 cancelamento após confirmar, 1 viagem cancelada, 1 falta (veio %s/%s/%s)', m.cancelled_after_confirm, m.trips_cancelled, m.no_shows));
  perform t.ok(m.fee_cents = 3600, format('taxa reconhecida 4 × R$ 9,00 = 3600; falta e cancelada não contam (veio %s)', m.fee_cents));
  perform t.ok(m.cost_cents = 500, format('custo do sentido 500 (veio %s)', m.cost_cents));
  perform t.ok(public.admin_costs_general(f, l) = 300, 'custo geral 300 separado dos sentidos');

  raise notice '── outro sentido e janelas';
  select * into m from public.admin_metrics(f, l) where route_id = ri;
  perform t.ok(m.searches = 1 and m.searches_no_result = 1 and m.requests = 0 and m.trips_offered = 0 and m.fee_cents = 0, 'métricas são separadas por sentido (o outro só tem 1 busca)');
  perform t.ok((select count(*) = 4 and bool_and(trips_offered = 0 and requests = 0 and searches = 0 and fee_cents = 0) from public.admin_metrics(current_date - 300, current_date - 200)), 'janela sem dados devolve zeros');
  perform t.err('select * from public.admin_metrics(current_date, current_date - 1)', 'invalid_range', 'período invertido é recusado');
  perform t.err('select * from public.admin_metrics(current_date - 400, current_date)', 'invalid_range', 'período maior que 366 dias é recusado');

  raise notice '── reutilização 7 e 30 dias';
  select * into ru from public.admin_reuse(f, l) where route_id = rp;
  perform t.ok(ru.cohort7 = 3 and ru.returned7 = 2, format('coorte 7 dias: 3 pessoas, 2 voltaram (veio %s/%s)', ru.cohort7, ru.returned7));
  perform t.ok(ru.cohort30 = 0 and ru.returned30 = 0, format('coorte 30 dias vazia: ninguém completou 30 dias ainda (veio %s/%s)', ru.cohort30, ru.returned30));

  raise notice '── procura agregada';
  w3 := extract(dow from current_date + 3)::int;
  perform t.ok((select n = 2 from public.admin_demand(f, l) where route_id = rp and source = 'interesse' and weekday = w3 and hour = 6), 'interesse por dia da semana e hora (2 às 6 h)');
  perform t.ok((select coalesce(sum(n), 0) = 3 from public.admin_demand(f, l) where route_id = rp and source = 'busca'), 'buscas agregadas por sentido');
  perform t.ok((select coalesce(sum(n), 0) = 8 from public.admin_demand(f, l) where route_id = rp and source = 'solicitacao'), 'solicitações agregadas (sem demonstração)');
  perform t.ok(not exists (select 1 from information_schema.columns where table_name = 'search_events' and column_name ~ 'user|ip'), 'registro de buscas não guarda usuário nem IP');

  raise notice '── acesso restrito ao admin';
  perform t.as_user(drv);
  perform t.err('select * from public.admin_metrics(current_date - 30, current_date)', 'forbidden', 'motorista não vê métricas');
  perform t.err('select * from public.admin_reuse(current_date - 30, current_date)', 'forbidden', 'motorista não vê reutilização');
  perform t.err('select * from public.admin_demand(current_date - 30, current_date)', 'forbidden', 'motorista não vê procura agregada');
  perform t.err('select * from public.admin_demo_counts()', 'forbidden', 'motorista não vê contagem de demonstração');
  perform t.err('select public.admin_costs_general(current_date - 30, current_date)', 'forbidden', 'motorista não vê custos');
  perform t.err(format($q$select public.admin_add_cost(%L, 'gateway', 100, current_date, 'x')$q$, rp), 'forbidden', 'motorista não lança custo');
  perform t.rows('select * from public.cost_entries', 0, 'custos só são legíveis pelo admin');
  perform t.as_anon();
  perform t.err('select * from public.admin_metrics(current_date - 30, current_date)', 'permission denied', 'anônimo não executa métricas');
  perform t.err('select * from public.cost_entries', 'permission denied', 'anônimo não lê custos');
  perform t.as_user(adm);
  perform t.err(format($q$select public.admin_add_cost(%L, 'cafe', 100, current_date, 'x')$q$, rp), 'check', 'tipo de custo inválido é recusado');
  perform t.err(format($q$select public.admin_add_cost(%L, 'gateway', 0, current_date, 'x')$q$, rp), 'check', 'custo precisa ser positivo');
  perform t.ok((select count(*) >= 2 from public.audit_log where action = 'cost.added'), 'lançamento de custo fica auditado');
  perform public.admin_delete_cost((select id from public.cost_entries where route_id is null and not is_demo limit 1));
  perform t.ok(public.admin_costs_general(f, l) = 0, 'custo removido sai do total');

  perform t.as_super();
  create temp table _before as select (select count(*) from public.trips where not is_demo) as real_trips;
  grant select on _before to public;
end $$;

\ir ../../seed/demo_clear.sql

do $$
declare adm uuid := 'a7000000-0000-0000-0000-000000000001'; rp uuid; m record; f date := current_date - 60; l date := current_date + 30;
begin
  raise notice '── limpar a demonstração não toca em dados reais';
  select id into rp from public.routes where origin = 'Palmas' and destination = 'Itacajá';
  perform t.ok((select count(*) = (select real_trips from _before) from public.trips where not is_demo), 'demo_clear mantém as viagens reais');
  perform t.ok((select count(*) = 0 from public.trips where is_demo) and (select count(*) = 0 from public.profiles where is_demo), 'demo_clear remove viagens e pessoas de demonstração');
  perform t.as_user(adm);
  select * into m from public.admin_metrics(f, l) where route_id = rp;
  perform t.ok(m.requests = 8 and m.trips_completed = 4 and m.fee_cents = 3600, 'métricas reais iguais depois de limpar a demonstração');
end $$;
rollback;
