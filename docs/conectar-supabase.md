# Conectar o app a um projeto Supabase real

## Estado atual
Projeto dedicado **`carona-plus`** criado na organização Gestor IA: ref `ypzmsytgvapnirhrisje`, região `sa-east-1` (São Paulo), URL `https://ypzmsytgvapnirhrisje.supabase.co`.

- Migrations **0001–0011 aplicadas** (a 0011 só fixa `search_path` de 4 funções, achado do advisor).
- 23 tabelas, **todas com RLS**; bucket `documents` **privado**; trigger de `auth.users` criando o perfil.
- Nenhum dado: 0 usuários, 4 rotas semeadas **inativas**, teto de preço desligado. O demo (`supabase/seed/demo.sql`) **não** foi carregado.
- **Não aplique estas migrations no projeto `hotel-brasil-mvp`** (outro produto): elas fazem `revoke execute on all functions in schema public` e quebrariam o outro app.

### Verificado no banco real (transação desfeita, sem resíduo)
Perfil criado pelo trigger com `role = 'user'` e sem convite · usuário vê só o próprio perfil · `update profiles set role='admin'` negado · `admin_metrics` negada a não-admin e ao `anon` · `anon` não lê `profiles` e vê 0 viagens públicas.

### Advisor de segurança (resultado e decisões)
- **ERROR `security_definer_view` ×4** (`my_blocks`, `my_bookings`, `driver_booking_requests`, `public_trips`): **intencional**. São views `security_barrier` que filtram por `auth.uid()`/status e expõem só colunas seguras de tabelas sensíveis; com `security_invoker` elas deixariam de funcionar (ex.: `my_blocks` precisa ler o nome de outro perfil). Não mudar sem refazer as policies.
- **WARN `anon_security_definer_function_executable` ×3** (`is_admin`, `has_access`, `trip_share_view`): intencional. As duas primeiras só devolvem booleano do próprio chamador e são usadas dentro das policies; `trip_share_view` é o link público de acompanhamento, protegido por token de 64 hex e expiração.
- **WARN `authenticated_security_definer_function_executable` ×38**: são as RPCs do app. Cada uma valida `auth.uid()`/`is_admin()` por dentro (coberto pelos 313 checks locais).
- **INFO `rls_enabled_no_policy`** em `search_events`: intencional (só `service_role` escreve/lê; invisível ao cliente).
- Os 4 WARN de `search_path` mutável foram corrigidos na 0011.

## O que falta (precisa de você)

### 1. Autenticação
- Authentication → Providers: ligar **Phone** (exige provedor de SMS, ex.: Twilio) e **Google** (OAuth client no Google Cloud).
- URL Configuration: Site URL = URL pública do app; Redirect URLs inclui `<site>/auth/callback`.

### 2. Variáveis do app (`.env.local` / hospedagem)
- `NEXT_PUBLIC_SUPABASE_URL=https://ypzmsytgvapnirhrisje.supabase.co`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = chave publicável do projeto (Settings → API; é pública por desenho)
- `SUPABASE_SERVICE_ROLE_KEY` (**só servidor, nunca no git**; pegue no painel)
- `NEXT_PUBLIC_SITE_URL`, `PIX_WEBHOOK_TOKEN` e `CRON_SECRET` (valores longos e aleatórios)
- `PAYMENT_PROVIDER=fake` até o Asaas sandbox estar pronto.

### 3. Primeiro admin e convites
Entre no app uma vez para criar o perfil e, no SQL Editor: `update public.profiles set role = 'admin', invite_redeemed_at = now() where phone = '+55...';`. Depois ative o sentido do piloto (Itacajá → Palmas) em `/admin/rotas` e gere convites em `/admin/convites`.

### 4. Checagens ainda não executadas contra serviços reais
Login por telefone e Google · resgate de convite · upload de documento ao bucket privado e URL assinada do admin · publicar viagem → solicitar → aprovar → Pix (fake) → concluir.

### 5. Cron
Agendar `GET /api/cron/maintenance` com `Authorization: Bearer $CRON_SECRET` a cada ~5 min (Vercel Cron, pg_cron + Edge Function ou serviço externo).
