# Conectar o app a um projeto Supabase real

Estado atual: **nenhum projeto Supabase do carona+ existe**. A conta tem só o `hotel-brasil-mvp` (outro produto) — **não aplique estas migrations nele**: elas fazem `revoke execute on all functions in schema public` e quebrariam o outro app. Use um projeto novo e dedicado.

## 1. Criar o projeto
Painel Supabase → New project → nome `carona-plus`, região **South America (São Paulo, `sa-east-1`)**. Guarde a senha do banco. (Pode gerar custo conforme o plano da organização.)

## 2. Aplicar o schema (migrations 0001–0010)
Em ordem, pelo SQL Editor ou pela CLI (`supabase link --project-ref <ref>` e `supabase db push`). Não rode `supabase/seed/demo.sql` em produção.
Depois confira: todas as tabelas com RLS ligada (Database → Tables) e o bucket privado `documents` criado pela migration 0003.

## 3. Autenticação
- Authentication → Providers: ligar **Phone** (exige provedor de SMS, ex.: Twilio) e **Google** (OAuth client no Google Cloud).
- URL Configuration: Site URL = URL pública do app; Redirect URLs inclui `<site>/auth/callback`.

## 4. Variáveis do app (`.env.local` / hospedagem)
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Settings → API), `SUPABASE_SERVICE_ROLE_KEY` (**só servidor**), `NEXT_PUBLIC_SITE_URL`, `PIX_WEBHOOK_TOKEN` e `CRON_SECRET` (valores longos e aleatórios). `PAYMENT_PROVIDER=fake` até o Asaas sandbox estar pronto.

## 5. Primeiro admin e convites
Entre no app uma vez para criar o perfil e, no SQL Editor: `update public.profiles set role = 'admin', invite_redeemed_at = now() where phone = '+55...';`. Depois ative o sentido do piloto (Itacajá → Palmas) em `/admin/rotas` e gere convites em `/admin/convites`.

## 6. Checagens após conectar (nunca rodaram contra o Supabase real)
Login por telefone e Google · resgate de convite · upload de documento ao bucket privado e URL assinada do admin · publicar viagem → solicitar → aprovar → Pix (fake) → concluir · `get_advisors` de segurança sem alertas críticos.

## 7. Cron
Agendar `GET /api/cron/maintenance` com `Authorization: Bearer $CRON_SECRET` a cada ~5 min (Vercel Cron, pg_cron + Edge Function ou serviço externo).
