\set ON_ERROR_STOP off
begin;
-- ── cenário ──
insert into auth.users(id, phone, raw_user_meta_data) values
 ('a0000000-0000-0000-0000-000000000001', '+5563900000001', '{"full_name":"Ana Admin"}'),
 ('d0000000-0000-0000-0000-000000000002', '+5563900000002', '{"full_name":"Davi Motorista"}'),
 ('e0000000-0000-0000-0000-000000000003', '+5563900000003', '{"full_name":"Duda Motorista"}'),
 ('b0000000-0000-0000-0000-000000000004', '+5563900000004', '{"full_name":"Paulo Passageiro"}'),
 ('c0000000-0000-0000-0000-000000000005', '+5563900000005', '{"full_name":"Paula Passageira"}'),
 ('f0000000-0000-0000-0000-000000000006', '+5563900000006', '{"full_name":"Xico SemConvite"}');
update public.profiles set role='admin', invite_redeemed_at=now() where id='a0000000-0000-0000-0000-000000000001';
update public.profiles set gender='feminino' where id in ('e0000000-0000-0000-0000-000000000003','c0000000-0000-0000-0000-000000000005');
update public.profiles set gender='masculino' where id in ('d0000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000004');

do $$
declare admin uuid := 'a0000000-0000-0000-0000-000000000001'; davi uuid := 'd0000000-0000-0000-0000-000000000002';
        duda uuid := 'e0000000-0000-0000-0000-000000000003'; paulo uuid := 'b0000000-0000-0000-0000-000000000004';
        paula uuid := 'c0000000-0000-0000-0000-000000000005'; xico uuid := 'f0000000-0000-0000-0000-000000000006';
        cd text; code_e text; code_b text; code_c text; route uuid; veh_d uuid; veh_e uuid; trip uuid; trip_w uuid; bk uuid; ver uuid;
begin
  raise notice '── profile & convites';
  perform t.ok((select display_name from public.profiles where id = davi) = 'Davi', 'trigger cria profile com primeiro nome');

  perform t.as_user(admin);
  select public.admin_create_invite('piloto') into cd;
  perform t.as_user(davi); perform t.err($q$select public.admin_create_invite('x')$q$, 'forbidden', 'não-admin não cria convite');
  perform public.redeem_invite(cd);
  perform t.ok((select invite_redeemed_at is not null from public.profiles where id = davi), 'convite resgatado libera acesso');
  perform t.err(format('select public.redeem_invite(%L)', cd), 'invite_invalid', 'convite não pode ser reutilizado');
  perform t.err($q$select public.redeem_invite('naoexiste')$q$, 'invite_invalid', 'convite inexistente → erro genérico');
  perform t.as_user(admin);
  code_e := public.admin_create_invite('e'); code_b := public.admin_create_invite('b'); code_c := public.admin_create_invite('c');
  perform t.as_super();
  -- resgata convites para duda, paulo, paula
  perform t.as_user(duda);  perform public.redeem_invite(code_e);
  perform t.as_user(paulo); perform public.redeem_invite(code_b);
  perform t.as_user(paula); perform public.redeem_invite(code_c);

  raise notice '── anon não vê dados privados';
  perform t.as_anon();
  foreach cd in array array['profiles','verifications','vehicles','bookings','payments','audit_log','invites','trips','emergency_contacts','reports','ratings'] loop
    perform t.err(format('select * from public.%I', cd), 'permission denied', 'anon sem acesso a '||cd);
  end loop;
  perform t.rows('select * from public.routes', 0, 'anon só vê rotas ativas (nenhuma ainda)');
  perform t.rows('select * from public.public_trips', 0, 'anon lê view pública (vazia)');

  raise notice '── autoatribuição bloqueada';
  perform t.as_user(paulo);
  perform t.err($q$update public.profiles set role='admin' where id = 'b0000000-0000-0000-0000-000000000004'$q$, 'permission denied', 'usuário não vira admin');
  perform t.err($q$update public.profiles set invite_redeemed_at=null, banned_at=null where id = 'b0000000-0000-0000-0000-000000000004'$q$, 'permission denied', 'usuário não altera convite/ban');
  perform t.err($q$insert into public.verifications(user_id,kind) values ('b0000000-0000-0000-0000-000000000004','identity')$q$, 'permission denied', 'usuário não insere verificação direto');
  perform t.err($q$update public.verifications set status='verified'$q$, 'permission denied', 'usuário não aprova verificação');
  perform t.err($q$select public.admin_review_verification(gen_random_uuid(),'verified')$q$, 'forbidden', 'não-admin não revisa');
  perform t.err($q$select public.submit_verification('transport_auth')$q$, 'kind_not_available', 'autorização de transporte inativa no MVP');
  perform t.err($q$select public.submit_verification('identity', null, array['outro-usuario/doc.jpg'])$q$, 'invalid_document_path', 'caminho de documento só na própria pasta');
  perform t.as_user(xico);
  perform t.err($q$select public.submit_verification('identity')$q$, 'forbidden', 'sem convite não solicita verificação');
  perform t.err($q$insert into public.vehicles(owner_id,brand,model,color,plate) values ('f0000000-0000-0000-0000-000000000006','a','b','c','AAA0A00')$q$, 'row-level security', 'sem convite não cadastra veículo');

  raise notice '── isolamento entre usuários';
  perform t.as_user(paulo);
  perform t.rows($q$select * from public.profiles$q$, 1, 'usuário só vê o próprio profile');
  perform t.rows($q$select * from public.audit_log$q$, 0, 'não-admin não lê audit_log') ;

  raise notice '── rotas e admin';
  perform t.as_user(paulo);
  update public.routes set active = true;   -- RLS: 0 linhas afetadas
  perform t.as_super();
  perform t.ok((select count(*) from public.routes where active) = 0, 'não-admin não ativa rota');
  perform t.as_user(admin);
  update public.routes set active = true where origin='Itacajá' and destination='Palmas';
  update public.routes set active = true where origin='Palmas' and destination='Itacajá';
  perform t.ok((select count(*) from public.audit_log where action='route.updated') = 2, 'ativação de rota gera audit_log');
  perform t.as_anon();
  perform t.rows('select * from public.routes', 2, 'anon vê só as rotas ativas (sentidos independentes)');
  perform t.as_user(admin);
  select id into route from public.routes where origin='Itacajá' and destination='Palmas';
  perform t.ok((select price_cap_enabled = false and price_cap_cents is null from public.routes where id = route), 'teto desligado e sem valor por padrão');

  raise notice '── veículo + verificação do motorista';
  perform t.as_user(davi);
  insert into public.vehicles(owner_id, brand, model, color, plate, year, seats) values (davi,'Fiat','Argo','Prata','ABC1D23',2020,4) returning id into veh_d;
  perform t.as_user(duda);
  insert into public.vehicles(owner_id, brand, model, color, plate, year, seats) values (duda,'VW','Polo','Branco','XYZ9K88',2021,4) returning id into veh_e;
  perform t.as_user(davi);
  perform t.err(format($q$insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
     values (%L,%L,%L, now()+interval '2 days',3,9000,'Praça','published')$q$, davi, route, veh_d), 'driver_not_verified', 'motorista sem verificação não publica');
  insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
     values (davi,route,veh_d, now()+interval '2 days',3,9000,'Praça','draft') returning id into trip;
  perform t.ok(true, 'rascunho é permitido sem verificação');
  perform t.err(format($q$update public.trips set status='published' where id=%L$q$, trip), 'driver_not_verified', 'publicar rascunho exige verificação');
  perform t.err(format($q$update public.trips set status='completed' where id=%L$q$, trip), 'row-level security|violates', 'motorista não conclui viagem direto');
  perform public.submit_verification('identity', null, array[davi::text||'/selfie.jpg']);
  perform public.submit_verification('cnh', null, array[davi::text||'/cnh.jpg']);
  perform public.submit_verification('vehicle', veh_d, array[davi::text||'/crlv.jpg']);
  perform t.ok((select count(*) from public.verifications where user_id=davi and status='pending') = 3, 'solicitações ficam sempre pendentes');
  perform t.err(format($q$update public.trips set status='published' where id=%L$q$, trip), 'driver_not_verified', 'pendente ≠ verificado');
  perform t.as_user(admin);
  for ver in select id from public.verifications where user_id=davi loop perform public.admin_review_verification(ver, 'verified'); end loop;
  perform t.ok((select count(*) from public.audit_log where action='verification.reviewed') = 3, 'revisões auditadas');
  perform t.as_user(davi);
  update public.trips set status='published' where id=trip;
  perform t.ok((select status from public.trips where id=trip)='published', 'motorista verificado publica');
  perform t.err($q$select public.submit_verification('identity')$q$, 'already_verified', 'verificação concedida não é sobrescrita pelo usuário');

  raise notice '── teto de preço configurável';
  perform t.as_user(admin);
  update public.routes set price_cap_enabled = true, price_cap_cents = 9500 where id = route;
  perform t.as_user(davi);
  perform t.err(format($q$update public.trips set price_cents = 12000 where id=%L$q$, trip), 'price_above_cap', 'teto ligado barra preço acima');
  update public.trips set price_cents = 9500 where id = trip;
  perform t.ok(true, 'preço no teto passa');
  perform t.as_user(admin);
  update public.routes set price_cap_enabled = false where id = route;

  raise notice '── alterar veículo invalida conferência';
  perform t.as_user(davi);
  update public.vehicles set plate='NEW1A11' where id = veh_d;
  perform t.ok((select status from public.verifications where vehicle_id = veh_d) = 'pending', 'mudar placa reabre conferência do veículo');
  perform t.as_user(admin);
  perform public.admin_review_verification((select id from public.verifications where vehicle_id = veh_d), 'verified');

  raise notice '── view pública: exposição mínima';
  perform t.as_anon();
  perform t.rows('select * from public.public_trips', 1, 'anon vê a viagem publicada');
  perform t.ok((select driver_first_name = 'Davi' and driver_identity_verified and vehicle_verified and seats_available = 3 from public.public_trips limit 1), 'primeiro nome, selos e vagas');
  perform t.ok(not exists (select 1 from information_schema.columns where table_schema='public' and table_name='public_trips'
       and column_name in ('driver_id','phone','plate','meeting_point','full_name','document_paths','vehicle_id')), 'view não expõe telefone/placa/ponto de encontro/docs');

  raise notice '── viagem só mulheres';
  perform t.as_user(davi);
  perform t.err(format($q$insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,women_only)
     values (%L,%L,%L, now()+interval '3 days',3,9000,'Praça',true)$q$, davi, route, veh_d), 'women_only_requires_woman_driver', 'só motorista mulher cria viagem só mulheres');

  raise notice '── reservas';
  perform t.as_user(paulo);
  perform t.err(format($q$insert into public.bookings(trip_id,passenger_id,seats) values (%L,%L,1)$q$, trip, paulo), 'identity_not_verified', 'sem identidade verificada não reserva');
  perform public.submit_verification('identity', null, array[paulo::text||'/selfie.jpg']);
  perform t.as_user(paula); perform public.submit_verification('identity', null, array[paula::text||'/selfie.jpg']);
  perform t.as_user(admin);
  for ver in select id from public.verifications where user_id in (paulo, paula) loop perform public.admin_review_verification(ver, 'verified'); end loop;
  perform t.as_user(paulo);
  perform t.err(format($q$insert into public.bookings(trip_id,passenger_id,seats,status) values (%L,%L,1,'confirmed')$q$, trip, paulo), 'permission denied', 'cliente não escolhe status da reserva');
  perform t.err(format($q$insert into public.bookings(trip_id,passenger_id,seats,price_cents) values (%L,%L,1,1)$q$, trip, paulo), 'permission denied', 'cliente não define preço');
  perform t.err(format($q$insert into public.bookings(trip_id,passenger_id,seats) values (%L,%L,1)$q$, trip, paula), 'row-level security', 'não reserva em nome de outro');
  perform t.err(format($q$insert into public.bookings(trip_id,passenger_id,seats) values (%L,%L,9)$q$, trip, paulo), 'no_seats|check', 'não reserva mais vagas que o disponível');
  insert into public.bookings(trip_id,passenger_id,seats) values (trip, paulo, 1) returning id into bk;
  perform t.ok((select status = 'requested' and price_cents = 9500 from public.bookings where id = bk), 'reserva nasce "requested" com preço congelado do servidor');
  perform t.ok((select count(*) from public.booking_status_history where booking_id = bk) = 1, 'histórico de estados registrado');
  perform t.err(format($q$insert into public.bookings(trip_id,passenger_id,seats) values (%L,%L,1)$q$, trip, paulo), 'duplicate|unique', 'uma solicitação ativa por passageiro');
  perform t.err(format($q$update public.bookings set status='confirmed' where id=%L$q$, bk), 'permission denied', 'passageiro não muda estado da reserva (só funções)');
  perform t.as_user(xico);
  perform t.rows('select * from public.bookings', 0, 'terceiro não vê reservas alheias');
  perform t.rows('select * from public.booking_status_history', 0, 'terceiro não vê histórico alheio');
  perform t.as_user(paula);
  perform t.rows('select * from public.bookings', 0, 'outro passageiro não vê reserva alheia');
  perform t.as_user(davi);
  perform t.rows('select * from public.bookings', 1, 'motorista vê reservas da própria viagem');
  perform t.rows('select * from public.profiles', 1, 'motorista NÃO lê profile (telefone) do passageiro');

  raise notice '── bloqueio entre usuários';
  insert into public.user_blocks(blocker_id, blocked_id) values (davi, paula);
  perform t.as_user(paula);
  perform t.err(format($q$insert into public.bookings(trip_id,passenger_id,seats) values (%L,%L,1)$q$, trip, paula), 'trip_unavailable', 'bloqueado não reserva');
  perform t.as_user(davi); delete from public.user_blocks where blocked_id = paula;

  raise notice '── viagem só mulheres (fluxo completo)';
  perform t.as_user(duda);
  perform public.submit_verification('identity'); perform public.submit_verification('cnh'); perform public.submit_verification('vehicle', veh_e);
  perform t.as_user(admin);
  for ver in select id from public.verifications where user_id = duda loop perform public.admin_review_verification(ver, 'verified'); end loop;
  perform t.as_user(duda);
  insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,women_only,status)
    values (duda,route,veh_e, now()+interval '3 days',3,9000,'Praça',true,'published') returning id into trip_w;
  perform t.as_user(paulo);
  perform t.err(format($q$insert into public.bookings(trip_id,passenger_id,seats) values (%L,%L,1)$q$, trip_w, paulo), 'women_only', 'homem não reserva viagem só mulheres');
  perform t.as_user(paula);
  insert into public.bookings(trip_id,passenger_id,seats) values (trip_w, paula, 1);
  perform t.ok(true, 'mulher reserva viagem só mulheres');

  raise notice '── lotação';
  perform t.as_super();
  update public.bookings set status='approved', seats=3 where id = bk;
  perform t.as_anon();
  perform t.ok((select seats_available from public.public_trips where id = trip) = 0, 'view pública mostra 0 vagas (lotada)');
  perform t.as_user(paula);
  perform t.err(format($q$insert into public.bookings(trip_id,passenger_id,seats) values (%L,%L,1)$q$, trip, paula), 'no_seats', 'viagem lotada não aceita solicitação');
  perform t.as_user(davi);
  perform t.err(format($q$update public.trips set seats_total = 2 where id=%L$q$, trip), 'seats_below_booked', 'não reduz vagas abaixo das reservadas');

  raise notice '── avaliação';
  perform t.as_user(paulo);
  perform t.err(format($q$insert into public.ratings(booking_id,rater_id,ratee_id,score) values (%L,%L,%L,5)$q$, bk, paulo, davi), 'booking_not_completed', 'só avalia reserva concluída');
  perform t.as_super(); update public.bookings set status='completed' where id = bk;
  perform t.as_user(paula);
  perform t.err(format($q$insert into public.ratings(booking_id,rater_id,ratee_id,score) values (%L,%L,%L,1)$q$, bk, paula, davi), 'invalid_rating_parties', 'terceiro não avalia');
  perform t.as_user(paulo);
  insert into public.ratings(booking_id,rater_id,ratee_id,score,comment) values (bk, paulo, davi, 5, 'ótimo');
  perform t.err(format($q$insert into public.ratings(booking_id,rater_id,ratee_id,score) values (%L,%L,%L,4)$q$, bk, paulo, davi), 'duplicate|unique', 'avaliação única por reserva e avaliador');
  perform t.as_user(davi);
  insert into public.ratings(booking_id,rater_id,ratee_id,score) values (bk, davi, paulo, 5);
  perform t.ok(true, 'avaliação mútua');
  perform t.as_user(xico); perform t.rows('select * from public.ratings', 0, 'terceiro não lê avaliações');

  raise notice '── dados pessoais e segurança';
  perform t.as_user(paulo);
  insert into public.emergency_contacts(user_id,name,phone) values (paulo,'Mãe','+5563911111111');
  perform t.as_user(davi); perform t.rows('select * from public.emergency_contacts', 0, 'contato de emergência é privado');
  perform t.as_user(paulo); perform t.err($q$insert into public.audit_log(action,entity) values ('x','y')$q$, 'permission denied', 'ninguém forja audit_log');
  perform t.as_user(admin);
  perform t.err($q$delete from public.audit_log$q$, 'permission denied', 'nem admin apaga audit_log');
  perform t.err($q$update public.audit_log set action='x'$q$, 'permission denied', 'nem admin altera audit_log');
  perform t.ok((select count(*) from public.audit_log) > 0, 'admin lê audit_log');

  raise notice '── storage privado de documentos';
  perform t.as_user(paulo);
  insert into storage.objects(bucket_id, name, owner) values ('documents', paulo::text||'/rg.jpg', paulo);
  perform t.ok(true, 'usuário envia documento para a própria pasta');
  perform t.err(format($q$insert into storage.objects(bucket_id, name) values ('documents', %L)$q$, davi::text||'/rg.jpg'), 'row-level security', 'não envia para pasta de outro');
  perform t.rows('select * from storage.objects', 0, 'dono NÃO lê de volta (só admin)');
  perform t.as_user(admin); perform t.rows('select * from storage.objects', 1, 'admin lê documentos');
  perform t.as_super();
  perform t.ok((select public from storage.buckets where id='documents') = false, 'bucket documents é privado');

  raise notice '── banimento';
  perform t.as_user(admin);
  perform public.admin_set_ban(davi, true, 'teste');
  perform t.as_anon(); perform t.rows('select * from public.public_trips where id = ' || quote_literal(trip), 0, 'viagem de banido some da página pública');
  perform t.as_user(davi);
  perform t.err($q$insert into public.vehicles(owner_id,brand,model,color,plate) values ('d0000000-0000-0000-0000-000000000002','a','b','c','ZZZ0Z00')$q$, 'row-level security', 'banido perde acesso');
  perform t.as_user(admin);
  perform t.err(format('select public.admin_set_ban(%L, true)', admin), 'cannot_ban_self', 'admin não bane a si mesmo');
  perform public.admin_set_ban(davi, false);
  perform t.ok((select count(*) from public.audit_log where action in ('user.banned','user.unbanned')) = 2, 'ban/unban auditados');
  perform t.as_super();
end $$;
rollback;
