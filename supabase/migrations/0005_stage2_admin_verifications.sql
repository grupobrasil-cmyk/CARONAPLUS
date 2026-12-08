-- Etapa 2: verificações com documentos e admin básico.

-- Teto ligado exige valor definido (evita "ligado" sem número).
alter table public.routes add constraint routes_cap_requires_value
  check (not price_cap_enabled or price_cap_cents is not null);

-- Bucket de documentos: só imagens/PDF, até 8 MB.
update storage.buckets set file_size_limit = 8388608,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf']
 where id = 'documents';

-- Toda visualização de documento por admin é auditada (LGPD).
create or replace function public.admin_log_document_view(p_user uuid, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if split_part(p_path, '/', 1) <> p_user::text then raise exception 'invalid_document_path'; end if;
  perform public.write_audit('document.viewed', 'verifications', p_user::text, jsonb_build_object('path', p_path));
end $$;
revoke execute on function public.admin_log_document_view(uuid, text) from public, anon;
grant execute on function public.admin_log_document_view(uuid, text) to authenticated;

-- Denúncias: admin muda status com registro (resolved_by/at) e auditoria.
create or replace function public.admin_resolve_report(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_status not in ('reviewing','resolved','dismissed') then raise exception 'invalid_status'; end if;
  update public.reports set status = p_status,
     resolved_by = case when p_status in ('resolved','dismissed') then auth.uid() end,
     resolved_at = case when p_status in ('resolved','dismissed') then now() end
   where id = p_id;
  if not found then raise exception 'not_found'; end if;
  perform public.write_audit('report.' || p_status, 'reports', p_id::text);
end $$;
revoke execute on function public.admin_resolve_report(uuid, text) from public, anon;
grant execute on function public.admin_resolve_report(uuid, text) to authenticated;
revoke update (status) on public.reports from authenticated;  -- só via função auditada
