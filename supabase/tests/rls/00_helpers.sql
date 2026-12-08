create schema if not exists t;
grant usage on schema t to public;
create or replace function t.as_user(p_id uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', p_id::text, true); execute 'set local role authenticated'; end $$;
create or replace function t.as_anon() returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '', true); execute 'set local role anon'; end $$;
create or replace function t.as_super() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); end $$;
create or replace function t.ok(p_cond boolean, p_label text) returns void language plpgsql as $$
begin if coalesce(p_cond, false) then raise notice 'ok - %', p_label; else raise notice 'FALHOU - %', p_label; end if; end $$;
create or replace function t.err(p_sql text, p_pat text, p_label text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise notice 'FALHOU - % (deveria dar erro /%/ mas passou)', p_label, p_pat;
exception when others then
  if sqlerrm ~* p_pat then raise notice 'ok - %', p_label;
  else raise notice 'FALHOU - %: erro inesperado: %', p_label, sqlerrm; end if;
end $$;
create or replace function t.rows(p_sql text, p_expected int, p_label text) returns void language plpgsql as $$
declare n int;
begin
  execute 'select count(*) from (' || p_sql || ') q' into n;
  if n = p_expected then raise notice 'ok - %', p_label; else raise notice 'FALHOU - % (esperava % linhas, veio %)', p_label, p_expected, n; end if;
exception when others then raise notice 'FALHOU - %: erro %', p_label, sqlerrm;
end $$;
