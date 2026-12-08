# Arquitetura

PWA mobile-first em **Next.js (App Router) + TypeScript + Tailwind**, backend **Supabase** (Auth, Postgres+RLS, Storage privado, Edge Functions, Realtime).

```
Navegador/PWA ──► Next.js (RSC + Route Handlers + proxy.ts) ──► Supabase (Auth/PG/Storage)
                         │                                         ▲
                         └── PaymentProvider (interface) ──► Asaas sandbox ── webhook ──► Edge Function
```

## Princípios

1. **RLS em todas as tabelas, negar por padrão.** O cliente só tem `select` e inserts triviais; toda mudança sensível (estado de reserva, verificação, pagamento, convite) passa por funções `security definer` ou Edge Functions, que validam regras e gravam `audit_log`.
2. **Verificações nunca autoatribuídas.** O usuário só *solicita* (`submit_verification`); apenas admin altera status. Triggers exigem identidade+CNH+veículo para publicar e identidade para reservar.
3. **Exposição mínima pública.** Página pública lê da view `public_trips` (sem telefone, documento, placa completa, sobrenome).
4. **Telefone nunca público.** Link `wa.me` só após reserva confirmada + consentimento das duas partes.
5. **Provedor de pagamento abstraído** (`src/lib/payments/PaymentProvider`).
6. **Dados demo isolados** via `is_demo`; métricas filtram `not is_demo`.
7. **Sem segredos no código**; `.env` / `.env.example`. `SUPABASE_SERVICE_ROLE_KEY` só no servidor.

## Estrutura

```
src/app/              rotas (App Router); manifest.ts = PWA
src/lib/supabase/     clientes browser/server/proxy
src/lib/domain/       regras puras testáveis (rotas, formatação, cancelamento…)
src/proxy.ts          renova sessão Supabase (Next 16: proxy substitui middleware)
supabase/migrations/  schema, RLS, seed de rotas (fonte da verdade)
supabase/tests/       testes de RLS (SQL) + stub local do schema auth
docs/                 esta documentação
```

## Autenticação e acesso

Supabase Auth (OTP telefone / Google) → trigger cria `profiles`. `has_access()` = convite resgatado e não banido; exigido por RLS nas escritas (publicar, reservar). Admin = `profiles.role = 'admin'`, protegido por grants de coluna.

## PWA

`app/manifest.ts`, ícones em `public/icons`, `theme-color`, service worker mínimo (`public/sw.js`, só cache de shell estático; nunca cacheia dados autenticados).
