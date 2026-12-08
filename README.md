# carona+ — Na mesma direção

PWA de caronas intermunicipais (Itacajá/Porto Nacional ↔ Palmas) com divisão de custos, verificação de motoristas e foco em segurança. Piloto fechado, por convite.

Marca: carona+ (ver docs/identidade-visual.md). Stack: Next.js 16 (App Router) · TypeScript · Tailwind 4 · Supabase (Auth, Postgres + RLS, Storage) · Pix via Asaas (sandbox, etapa 4).

## Rodar
```bash
cp .env.example .env.local   # preencher Supabase
npm install
npm run dev
```
Aplicar o banco: `supabase db push` (ou rodar `supabase/migrations/*.sql` em ordem). Primeiro admin: `update public.profiles set role='admin', invite_redeemed_at=now() where id='<uuid>';` com a service role.

## Testes
```bash
npm test           # unitários (Vitest)
npm run test:db    # migrations + RLS em Postgres real (stub do Supabase)
npm run test:e2e   # Playwright (build + start)
```

Docs em `docs/` (arquitetura, plano, modelo de dados, decisões pendentes). Nota: `AGENTS.md` do Next 16 — `middleware` virou `proxy`.
