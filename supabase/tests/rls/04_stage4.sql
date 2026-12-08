\set ON_ERROR_STOP off
begin;
insert into auth.users(id, phone) values
 ('a4000000-0000-0000-0000-000000000001', '+5563900000041'),  -- admin
 ('d4000000-0000-0000-0000-000000000002', '+5563900000042'),  -- motorista
 ('b4000000-0000-0000-0000-000000000003', '+5563900000043'),  -- passageiro 1
 ('c4000000-0000-0000-0000-000000000004', '+5563900000044');  -- passageiro 2
update public.profiles set role='admin', invite_redeemed_at=now() where id='a4000000-0000-0000-0000-000000000001';
update public.profiles set invite_redeemed_at=now(), display_name='Davi', full_name='Davi Silva' where id='d4000000-0000-0000-0000-000000000002';
update public.profiles set invite_redeemed_at=now(), display_name='Paulo', full_name='Paulo Souza' where id='b4000000-0000-0000-0000-000000000003';
update public.profiles set invite_redeemed_at=now(), display_name='Carla' where id='c4000000-0000-0000-0000-000000000004';
do $$
declare adm uuid := 'a4000000-0000-0000-0000-000000000001'; drv uuid := 'd4000000-0000-0000-0000-000000000002';
        p1 uuid := 'b4000000-0000-0000-0000-000000000003'; p2 uuid := 'c4000000-0000-0000-0000-000000000004';
        route uuid; veh uuid; trip uuid; trip2 uuid; bk1 uuid; bk2 uuid; bk3 uuid; pay uuid; res text; ver uuid; j jsonb; n int;
        trip_soon uuid;
begin
  raise notice '── etapa 4';
  perform t.as_user(adm);
  update public.routes set active = true where origin='Itacajá' and destination='Palmas';
  select id into route from public.routes where origin='Itacajá' and destination='Palmas';
  perform t.as_user(drv);
  insert into public.vehicles(owner_id, brand, model, color, plate, seats) values (drv,'Fiat','Argo','Prata','ABC1D23',4) returning id into veh;
  perform public.submit_verification('identity'); perform public.submit_verification('cnh'); perform public.submit_verification('vehicle', veh);
  perform t.as_user(p1); perform public.submit_verification('identity');
  perform t.as_user(p2); perform public.submit_verification('identity');
  perform t.as_user(adm);
  for ver in select id from public.verifications loop perform public.admin_review_verification(ver,'verified'); end loop;
  perform t.as_user(drv);
  insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
    values (drv,route,veh, now()+interval '3 days',3,9000,'Posto Shell entrada','published') returning id into trip;
  insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
    values (drv,route,veh, now()+interval '90 minutes',3,9000,'Praça','published') returning id into trip_soon;

  raise notice '── solicitar';
  perform t.as_user(p1);
  perform t.err(format($q$insert into public.bookings(trip_id,passenger_id,seats) values (%L,%L,1)$q$, trip_soon, p1), 'trip_unavailable', 'saída em <2h não aceita solicitação');
  insert into public.bookings(trip_id,passenger_id,seats) values (trip, p1, 2) returning id into bk1;
  perform t.ok((select expires_at > now() + interval '11 hours' and expires_at <= now() + interval '12 hours 1 minute' from public.bookings where id = bk1), 'solicitação expira em 12h');
  perform t.ok((select meeting_point is null and status='requested' from public.my_bookings where id = bk1), 'ponto de encontro oculto antes da aprovação');
  perform t.rows('select * from public.trips', 0, 'passageiro com solicitação pendente não lê a viagem (ponto de encontro)');

  raise notice '── aprovar/recusar';
  perform t.as_user(p2);
  insert into public.bookings(trip_id,passenger_id,seats) values (trip, p2, 2) returning id into bk2;
  perform t.err(format($q$select public.driver_decide_booking(%L, true)$q$, bk1), 'forbidden', 'passageiro não aprova');
  perform t.as_user(drv);
  perform t.ok((select count(*) from public.driver_booking_requests) = 2, 'motorista vê as solicitações');
  perform t.ok(not exists (select 1 from information_schema.columns where table_name='driver_booking_requests' and column_name in ('phone','full_name','passenger_id')), 'visão do motorista sem telefone/sobrenome');
  perform public.driver_decide_booking(bk1, true);
  perform t.ok((select status = 'approved' and expires_at <= now() + interval '2 hours 1 minute' from public.bookings where id = bk1), 'aprovada com prazo de 2h para pagar');
  perform t.err(format($q$select public.driver_decide_booking(%L, true)$q$, bk2), 'no_seats', 'não aprova além das vagas');
  perform public.driver_decide_booking(bk2, false, 'sem espaço');
  perform t.ok((select reason = 'sem espaço' from public.booking_status_history where booking_id = bk2 and to_status='rejected'), 'recusa registra motivo no histórico');
  perform t.err(format($q$select public.driver_decide_booking(%L, true)$q$, bk2), 'invalid_state', 'não decide duas vezes');
  perform t.as_user(p1);
  perform t.ok((select meeting_point = 'Posto Shell entrada' from public.my_bookings where id = bk1), 'ponto de encontro liberado após aprovação');
  perform t.rows('select * from public.trips', 1, 'passageiro aprovado lê a viagem');

  raise notice '── pagamento (retido)';
  perform t.err(format($q$select public.create_payment_record(%L,'fake','ref1','000')$q$, bk1), 'permission denied', 'cliente não cria pagamento');
  perform t.err(format($q$select public.confirm_payment('ref1')$q$), 'permission denied', 'cliente não confirma pagamento');
  perform t.as_super(); execute 'set local role service_role';
  pay := public.create_payment_record(bk1, 'fake', 'ref1', 'PIX-COPIA-COLA');
  perform t.ok((select amount_cents = 18000 and status = 'pending' from public.payments where id = pay), 'pagamento = preço × vagas, pendente');
  update public.platform_settings set value = '500'::jsonb where key = 'fee_bps';
  perform t.ok(true, 'service_role ajusta taxa');
  res := public.confirm_payment('ref1');
  perform t.ok(res = 'confirmed', 'confirmação muda para confirmed');
  perform t.ok((select status = 'held' and held_at is not null from public.payments where id = pay), 'valor fica retido (held)');
  perform t.ok((select status = 'confirmed' from public.bookings where id = bk1), 'reserva confirmada');
  perform t.ok(public.confirm_payment('ref1') = 'already_processed', 'webhook repetido é idempotente');
  perform t.as_super();
  perform t.ok((select fee_cents from public.payments where id=pay) = 0, 'taxa congelada no momento da criação do pagamento');
  perform t.as_user(p2); perform t.rows('select * from public.payments', 0, 'outro passageiro não vê pagamentos');
  perform t.as_user(drv); perform t.rows('select * from public.payments', 0, 'motorista não vê código Pix/pagamento do passageiro');
  perform t.as_user(p1); perform t.rows('select * from public.payments', 1, 'passageiro vê o próprio pagamento');

  raise notice '── contato só com consentimento duplo';
  perform t.ok(public.get_contact_phone(bk1) is null, 'sem consentimento não libera telefone');
  perform public.set_contact_consent(bk1, true);
  perform t.ok(public.get_contact_phone(bk1) is null, 'consentimento de um lado só não libera');
  perform t.as_user(drv); perform public.set_contact_consent(bk1, true);
  perform t.ok(public.get_contact_phone(bk1) = '+5563900000043', 'com os dois consentimentos o motorista recebe o contato do passageiro');
  perform t.as_user(p2); perform t.err(format($q$select public.get_contact_phone(%L)$q$, bk1), 'forbidden', 'terceiro não obtém contato');

  raise notice '── cancelamento e reembolso proporcional';
  perform t.as_super();
  perform t.ok(public.refund_percent(now() + interval '30 hours') = 100, '≥24h → 100%');
  perform t.ok(public.refund_percent(now() + interval '24 hours') = 100, 'exatamente 24h → 100%');
  perform t.ok(public.refund_percent(now() + interval '10 hours') = 50, '6–24h → 50%');
  perform t.ok(public.refund_percent(now() + interval '3 hours') = 0, '<6h → 0%');
  -- 24h+: passageiro cancela
  perform t.as_user(p1);
  j := public.refund_preview(bk1);
  perform t.ok((j->>'percent')::int = 100 and (j->>'refund_cents')::int = 18000, 'prévia: 100% (R$180)');
  j := public.cancel_booking(bk1, 'imprevisto');
  perform t.ok((j->>'refund_cents')::int = 18000, 'cancelamento >24h devolve 100%');
  perform t.as_super();
  perform t.ok((select refund_due_cents = 18000 and retained_cents = 0 and status='held' from public.payments where id = pay), 'devolução fica pendente no provedor');
  perform t.ok((select status = 'cancelled_by_passenger' from public.bookings where id = bk1), 'reserva cancelada pelo passageiro');
  perform t.ok((select count(*) from public.booking_status_history where booking_id = bk1) = 4, 'histórico completo: solicitada → aprovada → confirmada → cancelada');
  execute 'set local role service_role';
  perform public.mark_refunded(pay, 18000);
  perform t.as_super();
  perform t.ok((select status = 'refunded' and refund_due_cents = 0 and refunded_cents = 18000 from public.payments where id = pay), 'devolução concluída marca refunded');

  -- 6–24h: 50%
  perform t.as_user(p1);
  insert into public.bookings(trip_id,passenger_id,seats) values (trip, p1, 1) returning id into bk3;
  perform t.as_user(drv); perform public.driver_decide_booking(bk3, true);
  perform t.as_super(); execute 'set local role service_role';
  pay := public.create_payment_record(bk3, 'fake', 'ref3', 'X'); perform public.confirm_payment('ref3');
  perform t.as_super(); update public.trips set departs_at = now() + interval '10 hours' where id = trip;
  perform t.as_user(p1); j := public.cancel_booking(bk3);
  perform t.ok((j->>'refund_cents')::int = 4500, 'cancelamento 6–24h devolve 50% de R$90');
  perform t.as_super();
  perform t.ok((select retained_cents = 4500 from public.payments where id = pay), 'metade retida (para o motorista, etapa 5)');
  perform t.as_user(p1);
  perform t.err(format($q$select public.cancel_booking(%L)$q$, bk3), 'cannot_cancel', 'não cancela duas vezes');

  raise notice '── cancelamento pelo motorista e da viagem';
  perform t.as_super(); update public.trips set departs_at = now() + interval '2 days' where id = trip;
  perform t.as_user(p1);
  insert into public.bookings(trip_id,passenger_id,seats) values (trip, p1, 1) returning id into bk1;
  perform t.as_user(p2);
  insert into public.bookings(trip_id,passenger_id,seats) values (trip, p2, 1) returning id into bk2;
  perform t.as_user(drv); perform public.driver_decide_booking(bk1, true); perform public.driver_decide_booking(bk2, true);
  perform t.as_super(); execute 'set local role service_role';
  perform public.create_payment_record(bk1, 'fake', 'ref4', 'X'); perform public.confirm_payment('ref4');
  perform t.as_super();
  update public.trips set departs_at = now() + interval '2 hours' where id = trip;   -- tardio: passageiro teria 0%
  perform t.as_user(drv);
  n := public.cancel_trip(trip, 'carro quebrou');
  perform t.ok(n = 2, 'cancelar viagem cancela as 2 reservas ativas');
  perform t.as_super();
  perform t.ok((select refund_due_cents = 9000 from public.payments where provider_ref = 'ref4'), 'cancelamento do motorista devolve 100% mesmo tardio');
  perform t.ok((select status = 'cancelled' from public.trips where id = trip), 'viagem cancelada');
  perform t.ok((select count(*) from public.bookings where trip_id = trip and status = 'cancelled_by_driver') = 2, 'reservas marcadas como canceladas pelo motorista');
  perform t.as_anon(); perform t.rows(format('select * from public.public_trips where id = %L', trip), 0, 'viagem cancelada some da busca');

  raise notice '── expiração e pagamento tardio';
  perform t.as_user(drv);
  insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
    values (drv,route,veh, now()+interval '3 days',3,5000,'Praça','published') returning id into trip2;
  perform t.as_user(p1);
  insert into public.bookings(trip_id,passenger_id,seats) values (trip2, p1, 1) returning id into bk1;
  perform t.as_user(p2);
  insert into public.bookings(trip_id,passenger_id,seats) values (trip2, p2, 1) returning id into bk2;
  perform t.as_super(); update public.bookings set expires_at = now() - interval '1 minute' where id = bk1;
  perform t.as_user(drv);
  perform t.err(format($q$select public.driver_decide_booking(%L, true)$q$, bk1), 'request_expired', 'não aprova solicitação vencida');
  perform public.driver_decide_booking(bk2, true);
  perform t.as_super(); execute 'set local role service_role';
  perform public.create_payment_record(bk2, 'fake', 'ref5', 'X');
  perform t.as_super();
  update public.bookings set expires_at = now() - interval '1 minute' where id = bk2;
  execute 'set local role service_role';
  n := public.expire_stale_bookings();
  perform t.as_super();
  perform t.ok(n = 2, 'cron expira solicitação sem resposta e aprovação sem pagamento');
  perform t.ok((select status = 'expired' from public.bookings where id = bk2) and (select status = 'failed' from public.payments where provider_ref = 'ref5'), 'pagamento pendente da reserva expirada vira failed');
  perform t.ok((select count(*) from public.my_bookings) = 0, 'my_bookings vazio para o superusuário (sem auth.uid)');
  perform t.as_user(p1); perform t.ok((select count(*) from public.my_bookings where status = 'expired') = 1, 'passageiro vê a reserva expirada');
  perform t.as_super(); execute 'set local role service_role';
  res := public.confirm_payment('ref5');
  perform t.as_super();
  perform t.ok(res = 'refund_due' and (select refund_due_cents = 5000 from public.payments where provider_ref = 'ref5'), 'Pix pago após expirar gera devolução integral (não perde dinheiro do passageiro)');
  perform t.ok((select status = 'expired' from public.bookings where id = bk2), 'reserva expirada continua expirada');
  perform t.ok((select count(*) from public.audit_log where action in ('booking.approved','booking.rejected','booking.cancelled','payment.held','trip.cancelled')) >= 6, 'ações sensíveis auditadas');
end $$;
rollback;
