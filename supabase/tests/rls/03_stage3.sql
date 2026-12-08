\set ON_ERROR_STOP off
begin;
insert into auth.users(id, phone) values
 ('a2000000-0000-0000-0000-000000000001', '+5563900000021'),
 ('d2000000-0000-0000-0000-000000000002', '+5563900000022'),
 ('b2000000-0000-0000-0000-000000000003', '+5563900000023');
update public.profiles set role='admin', invite_redeemed_at=now() where id='a2000000-0000-0000-0000-000000000001';
update public.profiles set invite_redeemed_at=now(), display_name='Dora', gender='feminino' where id='d2000000-0000-0000-0000-000000000002';
update public.profiles set invite_redeemed_at=now() where id='b2000000-0000-0000-0000-000000000003';
do $$
declare adm uuid := 'a2000000-0000-0000-0000-000000000001'; drv uuid := 'd2000000-0000-0000-0000-000000000002'; pax uuid := 'b2000000-0000-0000-0000-000000000003';
        route uuid; veh uuid; trip uuid; bk uuid; ver uuid;
begin
  raise notice '── etapa 3';
  perform t.as_user(adm);
  update public.routes set active = true where origin='Porto Nacional' and destination='Palmas';
  select id into route from public.routes where origin='Porto Nacional' and destination='Palmas';
  perform t.as_user(drv);
  insert into public.vehicles(owner_id, brand, model, color, plate, seats) values (drv,'Ford','Ka','Preto','KKK1K11',4) returning id into veh;
  perform public.submit_verification('identity'); perform public.submit_verification('cnh'); perform public.submit_verification('vehicle', veh);
  perform t.as_user(pax); perform public.submit_verification('identity');
  perform t.as_user(adm);
  for ver in select id from public.verifications loop perform public.admin_review_verification(ver,'verified'); end loop;

  perform t.as_user(drv);
  insert into public.trips(driver_id,route_id,vehicle_id,departs_at,seats_total,price_cents,meeting_point,status)
   values (drv,route,veh, now()+interval '2 days',3,3500,'Posto central','published') returning id into trip;
  perform t.as_anon();
  perform t.ok((select count(*) from public.public_trips where route_id = route) = 1, 'view pública filtra por route_id');
  perform t.ok((select driver_first_name from public.public_trips where id = trip) = 'Dora', 'view mostra só primeiro nome');

  perform t.as_user(pax);
  insert into public.bookings(trip_id, passenger_id, seats) values (trip, pax, 1) returning id into bk;
  perform t.as_user(drv);
  perform t.err(format($q$update public.trips set status='draft' where id=%L$q$, trip), 'has_active_bookings', 'não despublica com solicitação ativa');
  perform t.as_super(); update public.bookings set status='rejected' where id = bk;
  perform t.as_user(drv);
  update public.trips set status='draft' where id = trip;
  perform t.ok((select status from public.trips where id=trip) = 'draft', 'despublica sem reservas ativas');
  perform t.as_anon();
  perform t.ok((select count(*) from public.public_trips where id = trip) = 0, 'despublicada some da página pública');
  perform t.as_super();
end $$;
rollback;
