\set ON_ERROR_STOP off
begin;
insert into auth.users(id, phone) values
 ('a5000000-0000-0000-0000-000000000001', '+5563900000051'),
 ('d5000000-0000-0000-0000-000000000002', '+5563900000052'),
 ('b5000000-0000-0000-0000-000000000003', '+5563900000053'),
 ('c5000000-0000-0000-0000-000000000004', '+5563900000054'),
 ('e5000000-0000-0000-0000-000000000005', '+5563900000055');
update public.profiles set role='admin', invite_redeemed_at=now() where id='a5000000-0000-0000-0000-000000000001';
update public.profiles set invite_redeemed_at=now(), display_name='Davi' where id='d5000000-0000-0000-0000-000000000002';
update public.profiles set invite_redeemed_at=now(), display_name='Paulo' where id='b5000000-0000-0000-0000-000000000003';
update public.profiles set invite_redeemed_at=now(), display_name='Paula' where id='c5000000-0000-0000-0000-000000000004';
update public.profiles set invite_redeemed_at=now(), display_name='Pedro' where id='e5000000-0000-0000-0000-000000000005';

-- passageiro solicita, motorista aprova, "provedor" confirma: devolve o id da reserva confirmada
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

do $$
declare adm uuid := 'a5000000-0000-0000-0000-000000000001'; drv uuid := 'd5000000-0000-0000-0000-000000000002';
        p1 uuid := 'b5000000-0000-0000-0000-000000000003'; p2 uuid := 'c5000000-0000-0000-0000-000000000004'; p3 uuid := 'e5000000-0000-0000-0000-000000000005';
        route uuid; veh uuid; trip uuid; trip2 uuid; trip3 uuid; bkC uuid; bk1 uuid; bk2 uuid; bk3 uuid; ver uuid; j jsonb; tok text; n int; payC uuid; pay1 uuid; pay2 uuid;
begin
  raise notice '── etapa 5';
  perform t.as_user(adm);
  update public.routes set active = true where origin='Palmas' and destination='Itacajá';
  select id into route from public.routes where origin='Palmas' and destination='Itacajá';
  update public.platform_settings set value = '1000'::jsonb where key = 'fee_bps';   -- taxa de 10%
  perform t.as_user(drv);
  insert into public.vehicles(owner_id, brand, model, color, plate, seats) values (drv,'Fiat','Argo','Prata','ABC1D23',4) returning id into veh;
  perform public.submit_verification('identity'); perform public.submit_verification('cnh'); perform public.submit_verification('vehicle', veh);
  perform t.as_user(p1); perform public.submit_verification('identity');
  perform t.as_user(p2); perform public.submit_verification('identity');
  perform t.as_user(p3); perform public.submit_verification('identity');
  perform t.as_user(adm);
  for ver in select id from public.verifications loop perform public.admin_review_verification(ver,'verified'); end loop;
  perform t.as_user(drv);
  insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
    values (drv,route,veh, now()+interval '3 days',3,9000,'Posto','published') returning id into trip;

  raise notice '── cancelamento tardio (parte retida)';
  bkC := t.paid_booking(trip, p3, drv, 'refC');
  select id into payC from public.payments where booking_id = bkC;
  perform t.as_super(); update public.trips set departs_at = now() + interval '10 hours' where id = trip;
  perform t.as_user(p3); perform public.cancel_booking(bkC);
  perform t.as_super(); execute 'set local role service_role'; perform public.mark_refunded(payC, 4500); perform t.as_super();
  update public.trips set departs_at = now() + interval '3 days' where id = trip;

  bk1 := t.paid_booking(trip, p1, drv, 'ref1');
  bk2 := t.paid_booking(trip, p2, drv, 'ref2');
  select id into pay1 from public.payments where booking_id = bk1; select id into pay2 from public.payments where booking_id = bk2;
  perform t.as_user(p3);
  insert into public.bookings(trip_id,passenger_id,seats) values (trip, p3, 1) returning id into bk3;   -- fica "requested"

  raise notice '── segurança antes da viagem';
  perform t.as_user(p1);
  perform t.ok(public.vehicle_plate_for_booking(bk1) = 'ABC1D23', 'passageiro confirmado vê a placa para identificar o carro');
  perform t.as_user(p3); perform t.ok(public.vehicle_plate_for_booking(bk3) is null, 'quem só solicitou não vê a placa');
  perform t.as_user(p1); perform t.err(format($q$select public.trigger_sos(%L)$q$, trip), 'outside_window', 'SOS fora da janela da viagem é recusado');

  raise notice '── iniciar viagem';
  perform t.as_user(drv); perform t.err(format($q$select public.start_trip(%L)$q$, trip), 'too_early', 'não inicia muito antes da saída');
  perform t.as_super(); update public.trips set departs_at = now() + interval '30 minutes' where id = trip;
  perform t.as_user(p1); perform t.err(format($q$select public.start_trip(%L)$q$, trip), 'forbidden', 'passageiro não inicia viagem');
  perform t.as_user(drv); perform public.start_trip(trip);
  perform t.ok((select status = 'in_progress' and started_at is not null from public.trips where id = trip), 'viagem em andamento');
  perform t.ok((select status = 'expired' from public.bookings where id = bk3), 'solicitação sem decisão expira ao iniciar');
  perform t.err(format($q$select public.start_trip(%L)$q$, trip), 'invalid_state', 'não inicia duas vezes');
  perform t.as_anon(); perform t.rows(format('select * from public.public_trips where id = %L', trip), 0, 'viagem em andamento sai da busca');

  raise notice '── embarque, falta e conclusão';
  perform t.as_user(p1); perform t.err(format($q$select public.mark_boarded(%L)$q$, bk1), 'forbidden', 'passageiro não registra o próprio embarque');
  perform t.as_user(drv); perform public.mark_boarded(bk1);
  perform t.ok((select status = 'boarded' and boarded_at is not null from public.bookings where id = bk1), 'embarque registrado');
  perform t.err(format($q$select public.mark_no_show(%L)$q$, bk2), 'too_early', 'falta só depois de 15 min da saída');
  perform t.err(format($q$select public.complete_trip(%L)$q$, trip), 'pending_passengers', 'não conclui com passageiro sem desfecho');

  -- compartilhamento em tempo real (contato de confiança)
  perform t.as_user(p1);
  insert into public.trip_shares(trip_id, created_by, expires_at) values (trip, p1, now() + interval '3 hours') returning token into tok;
  perform t.err(format($q$insert into public.trip_shares(trip_id, created_by, expires_at) values (%L, %L, now() + interval '3 days')$q$, trip, p1), 'row-level security', 'link de acompanhamento dura no máximo 24h');
  perform t.as_anon();
  j := public.trip_share_view(tok);
  perform t.ok(j->>'driver_first_name' = 'Davi' and j->>'plate' = 'ABC1D23' and (j->'position') = 'null'::jsonb, 'contato de confiança vê motorista, carro e placa (sem posição ainda)');
  perform t.ok(not (j::text ~ '\+55|phone|telefone'), 'link público não vaza telefone');
  perform t.ok(public.trip_share_view('token-invalido') is null, 'token inválido não retorna nada');
  perform t.err('select * from public.trip_shares', 'permission denied', 'anon não lista links');
  perform t.as_user(p1);
  insert into public.trip_tracking(trip_id, user_id, lat, lng) values (trip, p1, -10.2, -48.3);
  perform t.as_anon(); j := public.trip_share_view(tok);
  perform t.ok((j->'position'->>'lat')::numeric = -10.2, 'posição aparece no link em tempo real');
  perform t.as_super(); update public.trip_shares set expires_at = now() - interval '1 minute' where token = tok;
  perform t.as_anon(); perform t.ok(public.trip_share_view(tok) is null, 'link expirado deixa de funcionar');
  perform t.as_user(p3); perform t.err(format($q$insert into public.trip_tracking(trip_id,user_id,lat,lng) values (%L,%L,1,1)$q$, trip, p3), 'row-level security', 'quem não está na viagem não grava posição');

  -- SOS
  perform t.as_user(p1);
  j := public.trigger_sos(trip, -10.19, -48.31);
  perform t.ok(j->>'plate' = 'ABC1D23' and j->>'role' = 'passenger' and j->>'destination' = 'Itacajá', 'SOS devolve dados da viagem para os contatos');
  perform t.as_super(); perform t.ok((select count(*) from public.trip_tracking where kind = 'sos' and user_id = p1) = 1, 'SOS grava a localização');
  perform t.ok((select count(*) from public.audit_log where action = 'sos.triggered') = 1, 'SOS auditado (visível ao admin)');
  perform t.as_user(p1); j := public.trigger_sos(trip);
  perform t.ok(j->>'origin' = 'Palmas', 'SOS funciona mesmo sem localização (GPS negado)');
  perform t.as_user(p3); perform t.err(format($q$select public.trigger_sos(%L)$q$, trip), 'forbidden', 'SOS exige participar da viagem');

  -- falta → revisão do admin
  perform t.as_super(); update public.trips set departs_at = now() - interval '20 minutes' where id = trip;
  perform t.as_user(drv); perform public.mark_no_show(bk2);
  perform t.as_super();
  perform t.ok((select needs_review and review_reason = 'no_show' and status = 'held' from public.payments where id = pay2), 'falta: dinheiro segue retido e vai para revisão (motorista não decide sozinho)');
  perform t.as_user(drv); n := public.complete_trip(trip);
  perform t.ok(n = 1, 'conclusão considera só quem embarcou');
  perform t.as_super();
  perform t.ok((select status = 'completed' from public.bookings where id = bk1) and (select status = 'completed' and completed_at is not null from public.trips where id = trip), 'viagem e reserva concluídas');
  perform t.ok((select status = 'released' and payout_cents = 8100 and payout_status = 'pending' from public.payments where id = pay1), 'pagamento liberado: R$90 − taxa 10% = R$81 ao motorista');
  perform t.ok((select payout_cents = 4050 and payout_status = 'pending' and status = 'partially_refunded' from public.payments where id = payC), 'parte retida do cancelamento tardio repassada com taxa proporcional (R$40,50)');
  perform t.ok((select payout_cents is null and needs_review from public.payments where id = pay2), 'pagamento da falta NÃO foi liberado automaticamente');
  perform t.as_user(drv); perform t.err(format($q$select public.complete_trip(%L)$q$, trip), 'invalid_state', 'conclusão não repete (sem pagamento em dobro)');

  raise notice '── admin decide falta; repasse';
  perform t.as_user(drv); perform t.err(format($q$select public.admin_resolve_payment(%L,'release')$q$, pay2), 'forbidden', 'motorista não decide revisão');
  perform t.as_user(adm); perform public.admin_resolve_payment(pay2, 'release', 'passageiro não compareceu');
  perform t.as_super(); perform t.ok((select status = 'released' and payout_cents = 8100 from public.payments where id = pay2), 'admin libera ao motorista');
  perform t.as_user(adm); perform t.err(format($q$select public.admin_resolve_payment(%L,'refund')$q$, pay2), 'invalid_state', 'revisão só uma vez');
  perform t.as_super(); execute 'set local role service_role';
  perform t.ok(public.claim_payout(pay1), 'repasse é reivindicado uma única vez');
  perform t.ok(not public.claim_payout(pay1), 'segunda reivindicação é negada (sem pagamento em dobro)');
  perform public.mark_payout(pay1, 'tr_1', true);
  perform t.as_super(); perform t.ok((select payout_status = 'paid' and payout_ref = 'tr_1' from public.payments where id = pay1), 'repasse registrado como pago');
  perform t.as_user(p1); perform t.rows('select * from public.payments', 1, 'passageiro vê só o próprio pagamento');
  perform t.as_user(drv); perform t.rows('select * from public.payments', 0, 'motorista não lê tabela de pagamentos');

  raise notice '── avaliação mútua';
  perform t.as_user(p1); insert into public.ratings(booking_id, rater_id, ratee_id, score, comment) values (bk1, p1, drv, 5, 'ótimo');
  perform t.as_user(drv); insert into public.ratings(booking_id, rater_id, ratee_id, score) values (bk1, drv, p1, 4);
  perform t.as_user(p2); perform t.err(format($q$insert into public.ratings(booking_id,rater_id,ratee_id,score) values (%L,%L,%L,1)$q$, bk2, p2, drv), 'booking_not_completed', 'quem faltou não avalia como se tivesse viajado');
  perform t.as_anon(); perform t.ok(true, 'avaliações gravadas');

  raise notice '── denúncia e bloqueio';
  perform t.as_user(p2); perform t.err(format($q$select public.report_user(%L,'conduta inadequada')$q$, bk1), 'forbidden', 'terceiro não denuncia por reserva alheia');
  perform t.as_user(p1); perform public.report_user(bk1, 'direção perigosa', 'detalhes');
  perform t.as_super(); perform t.ok((select count(*) from public.reports where reporter_id = p1 and reported_id = drv) = 1, 'denúncia registrada contra a outra parte');
  perform t.as_user(p1); perform t.err(format($q$select public.report_user(%L,'x')$q$, bk1), 'invalid_reason', 'motivo obrigatório');
  perform public.block_user(bk1);
  perform t.ok((select display_name = 'Davi' from public.my_blocks), 'bloqueio listado com primeiro nome');
  perform t.as_user(drv);
  insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
    values (drv,route,veh, now()+interval '4 days',3,9000,'Posto','published') returning id into trip2;
  perform t.as_user(p1); perform t.err(format($q$insert into public.bookings(trip_id,passenger_id,seats) values (%L,%L,1)$q$, trip2, p1), 'trip_unavailable', 'bloqueado: nova solicitação à mesma pessoa é barrada');

  raise notice '── contatos de emergência';
  perform t.as_user(p1);
  perform t.err($q$insert into public.emergency_contacts(user_id,name,phone) values ('b5000000-0000-0000-0000-000000000003','Mãe','123')$q$, 'ec_phone_e164', 'telefone do contato em formato E.164');
  for n in 1..5 loop insert into public.emergency_contacts(user_id,name,phone) values (p1,'C'||n,'+5563999990000'); end loop;
  perform t.err($q$insert into public.emergency_contacts(user_id,name,phone) values ('b5000000-0000-0000-0000-000000000003','C6','+5563999990000')$q$, 'too_many_contacts', 'máximo de 5 contatos');

  raise notice '── viagem esquecida e retenção de rastreio';
  perform t.as_user(p2); bk3 := t.paid_booking(trip2, p2, drv, 'ref9');
  perform t.as_super(); update public.trips set departs_at = now() - interval '30 hours' where id = trip2;
  execute 'set local role service_role'; n := public.flag_stale_trips(); perform t.as_super();
  perform t.ok(n = 1 and (select needs_review and review_reason = 'trip_not_closed' from public.payments where provider_ref = 'ref9'), 'viagem não encerrada em 24h vai para revisão do admin');
  insert into public.trip_tracking(trip_id, user_id, lat, lng, recorded_at) values (trip, p1, 0, 0, now() - interval '8 days');
  execute 'set local role service_role'; n := public.purge_old_tracking(); perform t.as_super();
  perform t.ok(n = 1 and not exists (select 1 from public.trip_tracking where recorded_at < now() - interval '7 days'), 'localização antiga é apagada (retenção 7 dias)');
  perform t.as_user(p1); perform t.err('select public.flag_stale_trips()', 'permission denied', 'rotinas de manutenção não são chamáveis por usuários');
end $$;
rollback;
