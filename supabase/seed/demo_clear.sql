-- Remove TODOS os dados de demonstração (is_demo = true) criados por demo.sql. Um único bloco = transação única.
-- Só apaga o que está marcado como demonstração; dados reais não são tocados.
do $$
declare demo_users uuid[];
begin
  select coalesce(array_agg(id), '{}') into demo_users from public.profiles where is_demo;
  delete from public.notifications where user_id = any (demo_users);
  delete from public.waitlist where user_id = any (demo_users);
  delete from public.payments where booking_id in (select id from public.bookings where is_demo);
  delete from public.ratings where booking_id in (select id from public.bookings where is_demo);
  delete from public.booking_status_history where booking_id in (select id from public.bookings where is_demo);
  delete from public.bookings where is_demo;
  delete from public.trip_tracking where trip_id in (select id from public.trips where is_demo);
  delete from public.trips where is_demo;
  delete from public.interests where is_demo;
  delete from public.search_events where is_demo;
  delete from public.cost_entries where is_demo;
  delete from public.audit_log where actor_id = any (demo_users);
  delete from public.verifications where user_id = any (demo_users);
  delete from public.vehicles where owner_id = any (demo_users);
  delete from auth.users where id = any (demo_users);   -- profiles saem por cascata
end $$;
