\set ON_ERROR_STOP off
begin;
insert into auth.users(id, phone) values
 ('a1000000-0000-0000-0000-000000000001', '+5563900000011'),
 ('b1000000-0000-0000-0000-000000000002', '+5563900000012');
update public.profiles set role='admin', invite_redeemed_at=now() where id='a1000000-0000-0000-0000-000000000001';
update public.profiles set invite_redeemed_at=now() where id='b1000000-0000-0000-0000-000000000002';
do $$
declare adm uuid := 'a1000000-0000-0000-0000-000000000001'; usr uuid := 'b1000000-0000-0000-0000-000000000002'; rid uuid; rep uuid;
begin
  raise notice '── etapa 2';
  perform t.as_user(adm);
  perform t.err($q$update public.routes set price_cap_enabled = true where origin='Itacajá' and destination='Palmas'$q$, 'routes_cap_requires_value', 'teto ligado sem valor é rejeitado');
  update public.routes set price_cap_cents = 5000, price_cap_enabled = true where origin='Itacajá' and destination='Palmas';
  perform t.ok(true, 'teto com valor pode ser ligado');
  update public.routes set price_cap_enabled = false where origin='Itacajá' and destination='Palmas';

  perform public.admin_log_document_view(usr, usr::text || '/selfie.jpg');
  perform t.ok((select count(*) from public.audit_log where action='document.viewed') = 1, 'visualização de documento é auditada');
  perform t.err(format($q$select public.admin_log_document_view(%L, 'outro/x.jpg')$q$, usr), 'invalid_document_path', 'caminho deve pertencer ao usuário');
  perform t.as_user(usr);
  perform t.err(format($q$select public.admin_log_document_view(%L, %L)$q$, usr, usr::text||'/x.jpg'), 'forbidden', 'não-admin não registra/abre documentos');
  insert into public.reports(reporter_id, reported_id, reason) values (usr, adm, 'conduta') returning id into rep;
  perform t.err(format($q$update public.reports set status='resolved' where id=%L$q$, rep), 'permission denied', 'usuário não altera status da denúncia');
  perform t.err(format($q$select public.admin_resolve_report(%L,'resolved')$q$, rep), 'forbidden', 'não-admin não resolve denúncia');
  perform t.as_user(adm);
  perform public.admin_resolve_report(rep, 'resolved');
  perform t.ok((select status='resolved' and resolved_by = adm from public.reports where id = rep), 'admin resolve denúncia com registro');
  perform t.ok((select count(*) from public.audit_log where action='report.resolved') = 1, 'resolução auditada');
  perform t.as_super();
  perform t.ok((select file_size_limit = 8388608 and 'application/pdf' = any(allowed_mime_types) from storage.buckets where id='documents'), 'bucket limita tamanho e tipos');
end $$;
rollback;
