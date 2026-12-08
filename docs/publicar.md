# Publicar o site (Netlify ou Vercel)

O repositório já vem pronto: o Next.js é detectado sozinho e `netlify.toml` fixa o Node 22.

## Passo a passo (Netlify)
1. app.netlify.com → **Add new project** → **Import an existing project** → GitHub → este repositório.
2. Deixe as configurações de build como estão e adicione as variáveis de ambiente abaixo.
3. **Deploy**. O endereço aparece no topo do projeto.

## Variáveis
| Variável | Obrigatória para o site abrir? | Valor |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | sim | `https://ypzmsytgvapnirhrisje.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | sim | chave publicável do projeto (Supabase → Settings → API) |
| `PAYMENT_PROVIDER` | sim | `fake` até o Asaas sandbox estar configurado |
| `SUPABASE_SERVICE_ROLE_KEY` | para pagamentos, convites e cron | **segredo**: só na hospedagem, nunca no git |
| `PIX_WEBHOOK_TOKEN`, `CRON_SECRET` | para webhook Pix e cron | textos longos e aleatórios (≥ 40 caracteres) |
| `NEXT_PUBLIC_SITE_URL` | recomendada | endereço final do site (sem ela usa a `URL` do Netlify) |

Mudou uma variável? É preciso fazer um novo deploy (os valores entram no build).
Depois: Supabase → Authentication → URL Configuration → Site URL e Redirect URL `<site>/auth/callback`.
