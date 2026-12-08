-- DADOS DE DEMONSTRAÇÃO (opcional; NUNCA rode em produção com usuários reais sem querer).
-- Tudo aqui nasce com is_demo = true e é ignorado pelas métricas (ver migration 0010). Remova com supabase/seed/demo_clear.sql.
-- Rodar como dono do banco (SQL Editor do Supabase ou psql). Um único bloco DO = transação única: ou tudo, ou nada.
-- Cria pessoas fictícias em auth.users (telefones +556390000xxxx fictícios) — NÃO testado contra um projeto Supabase real, só contra o stub local.
-- Rotas inativas são ativadas só durante a carga e voltam ao estado anterior no fim (viagens de demo só aparecem publicamente se o sentido estiver ativo).
do $$
declare
  rt record; drv1 uuid := 'de000000-0000-4000-8000-000000000001'; drv2 uuid := 'de000000-0000-4000-8000-000000000002';
  px1 uuid := 'de000000-0000-4000-8000-000000000003'; px2 uuid := 'de000000-0000-4000-8000-000000000004'; px3 uuid := 'de000000-0000-4000-8000-000000000005';
  r_pi uuid; r_ip uuid; r_pn uuid; v1 uuid; v2 uuid; t uuid; bk uuid; u uuid; i int;
begin
  if exists (select 1 from public.profiles where id = drv1) then raise exception 'demo_already_loaded'; end if;
  create temp table _was_inactive on commit drop as select id from public.routes where not active;
  update public.routes set active = true where not active;

  insert into auth.users(id, phone) values (drv1, '+5563900000101'), (drv2, '+5563900000102'), (px1, '+5563900000103'), (px2, '+5563900000104'), (px3, '+5563900000105');
  update public.profiles set is_demo = true, invite_redeemed_at = now(), display_name = d.n, gender = d.g
    from (values (drv1, 'Davi (demo)', 'masculino'), (drv2, 'Dora (demo)', 'feminino'), (px1, 'Paulo (demo)', 'masculino'), (px2, 'Paula (demo)', 'feminino'), (px3, 'Pedro (demo)', 'masculino')) as d(id, n, g)
   where public.profiles.id = d.id;

  select id into r_pi from public.routes where origin = 'Palmas' and destination = 'Itacajá';
  select id into r_ip from public.routes where origin = 'Itacajá' and destination = 'Palmas';
  select id into r_pn from public.routes where origin = 'Palmas' and destination = 'Porto Nacional';

  insert into public.vehicles(owner_id, brand, model, color, plate, seats) values (drv1, 'Fiat', 'Argo', 'Prata', 'DEM0A01', 4) returning id into v1;
  insert into public.vehicles(owner_id, brand, model, color, plate, seats) values (drv2, 'VW', 'Polo', 'Branco', 'DEM0A02', 4) returning id into v2;
  insert into public.verifications(user_id, kind, vehicle_id, status, reviewed_at) values
    (drv1, 'identity', null, 'verified', now()), (drv1, 'cnh', null, 'verified', now()), (drv1, 'vehicle', v1, 'verified', now()),
    (drv2, 'identity', null, 'verified', now()), (drv2, 'cnh', null, 'verified', now()), (drv2, 'vehicle', v2, 'verified', now()),
    (px1, 'identity', null, 'verified', now()), (px2, 'identity', null, 'verified', now()), (px3, 'identity', null, 'verified', now());

  -- ofertas futuras (visíveis, marcadas "Demonstração", se o sentido estiver ativo)
  insert into public.trips(driver_id, route_id, vehicle_id, departs_at, seats_total, price_cents, meeting_point, status)
    values (drv1, r_pi, v1, now() + interval '3 days', 3, 8000, 'Posto de demonstração', 'published');
  insert into public.trips(driver_id, route_id, vehicle_id, departs_at, seats_total, price_cents, meeting_point, status)
    values (drv2, r_ip, v2, now() + interval '4 days', 3, 8000, 'Praça de demonstração', 'published');

  -- histórico: viagens concluídas com pagamento liberado (criadas no futuro e "voltadas" no tempo, pois a regra de saída futura vale na criação)
  for rt in select * from (values (drv1, v1, r_pi, 12, px1), (drv1, v1, r_pi, 9, px2), (drv2, v2, r_ip, 6, px1), (drv2, v2, r_ip, 3, px3)) as x(d, v, r, ago, p) loop
    insert into public.trips(driver_id, route_id, vehicle_id, departs_at, seats_total, price_cents, meeting_point, status)
      values (rt.d, rt.r, rt.v, now() + interval '40 days', 3, 8000, 'Ponto de demonstração', 'published') returning id into t;
    insert into public.bookings(trip_id, passenger_id, seats) values (t, rt.p, 1) returning id into bk;
    update public.bookings set status = 'approved' where id = bk;
    update public.bookings set status = 'confirmed' where id = bk;
    update public.bookings set status = 'completed' where id = bk;
    insert into public.payments(booking_id, provider, provider_ref, amount_cents, fee_cents, status, payout_cents, payout_status, held_at, released_at)
      values (bk, 'fake', 'demo-' || bk, 8000, 800, 'released', 7200, 'paid', now(), now());
    update public.trips set departs_at = now() - (rt.ago || ' days')::interval, status = 'completed', completed_at = now() - (rt.ago || ' days')::interval where id = t;
  end loop;

  -- procura: buscas, interesses e um custo de demonstração
  for i in 1..12 loop
    insert into public.search_events(route_id, desired_date, results, is_demo, created_at)
      values (case when i % 2 = 0 then r_pi else r_ip end, current_date + (i % 7), case when i % 3 = 0 then 0 else 1 end, true, now() - (i || ' days')::interval);
  end loop;
  insert into public.interests(user_id, route_id, desired_date, time_from, time_to, is_demo) values
    (px1, r_pi, current_date + 2, '06:00', '09:00', true), (px2, r_pi, current_date + 5, '17:00', '19:00', true), (px3, r_ip, current_date + 3, '06:00', '08:00', true);
  insert into public.cost_entries(route_id, kind, amount_cents, occurred_on, note, is_demo) values (null, 'hospedagem', 2500, current_date, 'custo de demonstração', true);

  -- restaura os sentidos que estavam inativos
  update public.routes set active = false where id in (select id from _was_inactive);
end $$;
