\set ON_ERROR_STOP off
begin;
insert into auth.users(id, phone) values
 ('a6000000-0000-0000-0000-000000000001', '+5563900000061'),
 ('d6000000-0000-0000-0000-000000000002', '+5563900000062'),
 ('b6000000-0000-0000-0000-000000000003', '+5563900000063'),
 ('c6000000-0000-0000-0000-000000000004', '+5563900000064'),
 ('e6000000-0000-0000-0000-000000000005', '+5563900000065'),
 ('f6000000-0000-0000-0000-000000000006', '+5563900000066');
update public.profiles set role='admin', invite_redeemed_at=now() where id='a6000000-0000-0000-0000-000000000001';
update public.profiles set invite_redeemed_at=now(), display_name='Davi' where id='d6000000-0000-0000-0000-000000000002';
update public.profiles set invite_redeemed_at=now(), display_name='Paulo' where id='b6000000-0000-0000-0000-000000000003';
update public.profiles set invite_redeemed_at=now(), display_name='Paula' where id='c6000000-0000-0000-0000-000000000004';
update public.profiles set invite_redeemed_at=now(), display_name='Pedro' where id='e6000000-0000-0000-0000-000000000005';
-- f6: sem convite resgatado (sem acesso)

do $$
declare adm uuid := 'a6000000-0000-0000-0000-000000000001'; drv uuid := 'd6000000-0000-0000-0000-000000000002';
        p1 uuid := 'b6000000-0000-0000-0000-000000000003'; p2 uuid := 'c6000000-0000-0000-0000-000000000004'; p3 uuid := 'e6000000-0000-0000-0000-000000000005';
        nop uuid := 'f6000000-0000-0000-0000-000000000006';
        route uuid; veh uuid; trip uuid; ids uuid[]; ver uuid; bk1 uuid; bk2 uuid; n int; items jsonb; pos int; nb int; np int;
begin
  raise notice '── etapa 6';
  perform t.as_user(adm);
  update public.routes set active = true where origin='Palmas' and destination='Itacajá';
  select id into route from public.routes where origin='Palmas' and destination='Itacajá';
  perform t.as_user(drv);
  insert into public.vehicles(owner_id, brand, model, color, plate, seats) values (drv,'Fiat','Argo','Prata','ABC1D23',4) returning id into veh;
  perform public.submit_verification('identity'); perform public.submit_verification('cnh'); perform public.submit_verification('vehicle', veh);
  perform t.as_user(p1); perform public.submit_verification('identity');
  perform t.as_user(p2); perform public.submit_verification('identity');
  perform t.as_user(p3); perform public.submit_verification('identity');
  perform t.as_user(adm);
  for ver in select id from public.verifications loop perform public.admin_review_verification(ver,'verified'); end loop;

  raise notice '── rotina';
  perform t.as_user(p1);
  insert into public.routines(user_id, route_id, weekdays, time_from, time_to, meeting_points, return_preference)
    values (p1, route, '{1,3,5}', '06:00', '09:00', '{Posto}', 'same_day');
  perform t.ok(true, 'rotina válida criada');
  perform t.err(format($q$insert into public.routines(user_id,route_id,weekdays,time_from,time_to) values (%L,%L,'{1}','10:00','09:00')$q$, p1, route), 'routines_time_order|check', 'faixa de horário invertida é recusada');
  perform t.err(format($q$insert into public.routines(user_id,route_id,weekdays,time_from,time_to) values (%L,%L,'{}','06:00','09:00')$q$, p1, route), 'routines_days|check', 'rotina sem dia da semana é recusada');
  perform t.err(format($q$insert into public.routines(user_id,route_id,weekdays,time_from,time_to,return_preference) values (%L,%L,'{1}','06:00','09:00','sempre')$q$, p1, route), 'routines_return|check', 'preferência de volta inválida');
  perform t.err(format($q$insert into public.routines(user_id,route_id,weekdays,time_from,time_to) values (%L,%L,'{9}','06:00','09:00')$q$, p1, route), 'check', 'dia da semana fora de 0..6');
  for i in 1..4 loop insert into public.routines(user_id,route_id,weekdays,time_from,time_to) values (p1, route, '{2}', '06:00', '09:00'); end loop;
  perform t.err(format($q$insert into public.routines(user_id,route_id,weekdays,time_from,time_to) values (%L,%L,'{2}','06:00','09:00')$q$, p1, route), 'too_many_routines', 'máximo de 5 rotinas');
  perform t.as_user(p2);
  perform t.rows('select * from public.routines', 0, 'rotina é privada: outro usuário não vê');
  perform t.as_user(nop);
  perform t.err(format($q$insert into public.routines(user_id,route_id,weekdays,time_from,time_to) values (%L,%L,'{1}','06:00','09:00')$q$, nop, route), 'row-level|policy|violates', 'sem acesso (sem convite) não cria rotina');
  perform t.as_super();
  perform t.ok((select count(*) = 0 from public.bookings), 'rotina não cria reserva');
  perform t.ok((select count(*) = 0 from public.payments), 'rotina não cria cobrança');

  raise notice '── interesse (não é reserva)';
  perform t.as_user(p1);
  insert into public.interests(user_id, route_id, desired_date, time_from, time_to) values (p1, route, current_date + 3, '06:00', '09:00');
  perform t.ok(true, 'interesse registrado');
  perform t.err(format($q$insert into public.interests(user_id,route_id,desired_date) values (%L,%L,current_date - 1)$q$, p1, route), 'date_out_of_range', 'data passada recusada');
  perform t.err(format($q$insert into public.interests(user_id,route_id,desired_date) values (%L,%L,current_date + 120)$q$, p1, route), 'date_out_of_range', 'data além de 90 dias recusada');
  perform t.err(format($q$insert into public.interests(user_id,route_id,desired_date) values (%L,%L,current_date + 5)$q$, p2, route), 'row-level|policy|violates', 'não registra interesse em nome de outro');
  perform t.err(format($q$insert into public.interests(user_id,route_id,desired_date,is_demo) values (%L,%L,current_date + 5, true)$q$, p1, route), 'row-level|policy|violates', 'cliente não cria interesse demo');
  perform t.as_user(p2);
  perform t.rows('select * from public.interests', 0, 'interesse é privado');
  perform t.as_super();
  perform t.ok((select count(*) = 0 from public.bookings), 'interesse não cria reserva');

  raise notice '── sobreposição de horário do motorista';
  perform t.as_user(drv);
  insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
    values (drv,route,veh, now()+interval '5 days',2,9000,'Posto','published') returning id into trip;
  perform t.err(format($q$insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
    values (%L,%L,%L, now()+interval '5 days 1 hour',2,9000,'Posto','published')$q$, drv, route, veh), 'overlapping_trip', 'duas viagens publicadas em ±2 h são recusadas');
  insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
    values (drv,route,veh, now()+interval '5 days 3 hours',2,9000,'Posto','published');
  perform t.ok(true, 'viagem 3 h depois é aceita');

  raise notice '── copiar viagem';
  items := jsonb_build_array(
    jsonb_build_object('departs_at', now() + interval '12 days'),
    jsonb_build_object('departs_at', now() + interval '19 days', 'seats_total', 1, 'price_cents', 7000),
    jsonb_build_object('departs_at', now() + interval '26 days'));
  ids := public.copy_trip(trip, items);
  perform t.ok(cardinality(ids) = 3, 'copiar para 3 datas cria 3 viagens');
  perform t.ok((select count(distinct id) = 3 and bool_and(copied_from = trip) and bool_and(status = 'published') from public.trips where id = any(ids)), 'cada cópia é viagem independente (id próprio, copied_from, publicada)');
  perform t.ok((select seats_total = 1 and price_cents = 7000 from public.trips where id = ids[2]), 'ajustes de vagas e preço por data são aplicados');
  perform t.ok((select seats_total = 2 and price_cents = 9000 from public.trips where id = ids[1]), 'sem ajuste mantém vagas e preço da original');
  perform t.ok((select count(*) = 0 from public.bookings), 'cópia não traz reservas');
  perform t.err(format($q$select public.copy_trip(%L, '[]'::jsonb)$q$, trip), 'invalid_items', 'lista vazia recusada');
  perform t.err(format($q$select public.copy_trip(%L, (select jsonb_agg(jsonb_build_object('departs_at', now() + (g || ' days')::interval)) from generate_series(30,38) g))$q$, trip), 'invalid_items', 'mais de 8 datas recusado');
  perform t.err(format($q$select public.copy_trip(%L, jsonb_build_array(jsonb_build_object('departs_at', now() - interval '1 day')))$q$, trip), 'date_out_of_range', 'data passada recusada');
  perform t.err(format($q$select public.copy_trip(%L, jsonb_build_array(jsonb_build_object('departs_at', now() + interval '70 days')))$q$, trip), 'date_out_of_range', 'data além de 60 dias recusada (não gera viagens indefinidamente)');
  select count(*) into n from public.trips where driver_id = drv;
  perform t.err(format($q$select public.copy_trip(%L, jsonb_build_array(jsonb_build_object('departs_at', now() + interval '40 days'), jsonb_build_object('departs_at', now() + interval '40 days 30 minutes')))$q$, trip), 'overlapping_trip', 'datas sobrepostas na mesma cópia são recusadas');
  perform t.ok((select count(*) = n from public.trips where driver_id = drv), 'cópia é atômica: nada foi criado quando uma data falha');
  perform t.as_user(p1);
  perform t.err(format($q$select public.copy_trip(%L, jsonb_build_array(jsonb_build_object('departs_at', now() + interval '30 days')))$q$, trip), 'forbidden', 'só o dono da viagem copia');

  raise notice '── teto de preço na cópia';
  perform t.as_user(adm);
  update public.routes set price_cap_enabled = true, price_cap_cents = 8000 where id = route;
  perform t.as_user(drv);
  perform t.err(format($q$select public.copy_trip(%L, jsonb_build_array(jsonb_build_object('departs_at', now() + interval '45 days')))$q$, trip), 'price_above_cap', 'cópia respeita o teto da rota (preço original 9000 > 8000)');
  perform t.as_user(adm);
  update public.routes set price_cap_enabled = false where id = route;

  raise notice '── lista de espera';
  perform t.as_user(drv);
  insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
    values (drv,route,veh, now()+interval '8 days',1,5000,'Praça','published') returning id into trip;
  perform t.as_user(p1);
  perform t.err(format($q$select public.join_waitlist(%L)$q$, trip), 'seats_available', 'com vaga livre: reservar pelo fluxo normal, não entrar na espera');
  insert into public.bookings(trip_id,passenger_id,seats) values (trip, p1, 1) returning id into bk1;
  perform t.as_user(drv); perform public.driver_decide_booking(bk1, true);
  perform t.as_user(p2);
  perform public.join_waitlist(trip);
  perform t.ok(public.waitlist_position(trip) = 1, 'primeiro da fila tem posição 1');
  perform t.as_user(p3);
  perform public.join_waitlist(trip);
  perform t.ok(public.waitlist_position(trip) = 2, 'segundo da fila tem posição 2');
  perform t.err(format($q$insert into public.waitlist(trip_id,user_id) values (%L,%L)$q$, trip, p3), 'permission denied|policy', 'entrada na espera só pela função (insert direto negado)');
  perform public.join_waitlist(trip);
  perform t.ok(public.waitlist_position(trip) = 2, 'entrar duas vezes é idempotente (mantém a posição)');
  perform t.as_user(p2);
  perform t.rows('select * from public.waitlist', 1, 'cada um vê só a própria entrada na espera');
  perform t.as_user(p1);
  perform t.err(format($q$select public.join_waitlist(%L)$q$, trip), 'duplicate', 'quem já tem reserva ativa não entra na espera');
  perform t.as_user(nop);
  perform t.err(format($q$select public.join_waitlist(%L)$q$, trip), 'forbidden', 'sem acesso não entra na espera');
  perform t.as_user(drv);
  perform t.ok(public.trip_waitlist_count(trip) = 2, 'motorista vê só o total da espera');
  perform t.as_user(p3);
  perform t.err(format($q$select public.trip_waitlist_count(%L)$q$, trip), 'forbidden', 'passageiro não vê o total da espera');

  raise notice '── avisos no app';
  perform t.as_user(drv);
  perform t.ok((select count(*) >= 1 from public.notifications where kind = 'booking_requested'), 'motorista recebe aviso de nova solicitação');
  perform t.as_user(p1);
  perform t.ok((select count(*) = 1 from public.notifications where kind = 'booking_approved'), 'passageiro recebe aviso de aprovação');
  perform t.rows('select * from public.notifications where kind = ''booking_requested''', 0, 'passageiro não lê avisos do motorista');
  perform t.err(format($q$insert into public.notifications(user_id,kind,title) values (%L,'x','y')$q$, p1), 'permission denied|policy', 'cliente não cria aviso');
  perform t.err(format($q$update public.notifications set title = 'hack' where user_id = %L$q$, p1), 'permission denied', 'cliente só altera lida/não lida');
  update public.notifications set read_at = now() where user_id = p1;
  perform t.ok((select count(*) filter (where read_at is not null) >= 1 from public.notifications), 'marcar como lido funciona');
  perform t.as_super();
  perform t.ok(not exists (select 1 from public.notifications where link not like '/%'), 'avisos só levam a caminhos internos');

  raise notice '── vaga liberada avisa a espera; reservar tira da espera';
  perform t.as_user(p1); perform public.cancel_booking(bk1);
  perform t.as_user(p2);
  perform t.ok((select count(*) = 1 from public.notifications where kind = 'seat_freed'), '1º da espera recebe aviso de vaga liberada');
  perform t.as_user(p3);
  perform t.ok((select count(*) = 1 from public.notifications where kind = 'seat_freed'), '2º da espera também recebe (quem pedir primeiro leva)');
  perform t.as_super();
  perform t.ok((select count(*) = 0 from public.bookings where passenger_id in (p2, p3) and trip_id = trip), 'aviso não reserva a vaga automaticamente');
  perform t.as_user(p2);
  insert into public.bookings(trip_id,passenger_id,seats) values (trip, p2, 1);
  perform t.as_super();
  perform t.ok((select count(*) = 0 from public.waitlist where user_id = p2 and trip_id = trip), 'ao solicitar a vaga, sai da espera');
  perform t.as_user(p3); perform public.leave_waitlist(trip);
  perform t.as_super();
  perform t.ok((select count(*) = 0 from public.waitlist where trip_id = trip), 'sair da espera funciona');

  raise notice '── registro de buscas';
  perform t.as_super();
  insert into public.search_events(route_id, desired_date, results) values (route, current_date, 0);
  perform t.as_user(p1);
  perform t.err('select * from public.search_events', 'permission denied|policy', 'usuário não lê registro de buscas');
  perform t.as_anon();
  perform t.err('select * from public.search_events', 'permission denied', 'anônimo não lê registro de buscas');
end $$;
rollback;
