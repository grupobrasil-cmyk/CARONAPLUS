# Modelo de dados

Fonte da verdade: `supabase/migrations/*.sql`. Valores em **centavos**; `is_demo` marca dados de demonstração (excluídos das métricas).

| Tabela | Finalidade | Escrita pelo cliente |
|---|---|---|
| `profiles` | 1:1 com `auth.users`. Nome público = `display_name` (primeiro nome). `phone` privado. `role`, `banned_at`, `invite_redeemed_at` protegidos | só `full_name, display_name, phone, gender, avatar_url, bio` |
| `invites` | convites do piloto | nenhuma (`admin_create_invite`, `redeem_invite`) |
| `vehicles` | veículos do motorista; placa completa privada | dono (CRUD). Mudar placa/modelo reabre a conferência |
| `verifications` | `identity`, `cnh`, `vehicle`, `transport_auth` (inativa no MVP); status `pending/verified/rejected/revoked` | nenhuma (`submit_verification` → sempre `pending`; `admin_review_verification`) |
| `routes` | origem+destino (sentido), `active`, `price_cap_enabled`, `price_cap_cents` (nulo) | só admin |
| `trips` | oferta do motorista; publicar exige identidade+CNH+veículo conferidos; teto por rota | motorista (draft/published) |
| `bookings` | solicitação/reserva; preço congelado pelo servidor; consentimento de contato | só `insert(trip_id, passenger_id, seats)`; transições por funções (etapa 4+) |
| `booking_status_history` | histórico de estados (trigger) | nenhuma |
| `payments` | Pix: `held`/`released`/reembolsos, taxa | nenhuma (servidor/webhook) |
| `ratings` | avaliação mútua após `completed` | partes da reserva |
| `reports`, `user_blocks` | denúncia e bloqueio | autor |
| `emergency_contacts`, `trip_tracking`, `trip_shares` | SOS e link temporário (≤24 h) | dono / partes da viagem em andamento |
| `routines`, `interests`, `waitlist` | Fase 2 (não são reserva) | dono |
| `platform_settings` | ex.: `fee_bps` (taxa, default 0) | só admin |
| `audit_log` | ações sensíveis, imutável | nenhuma (`write_audit`) |

## Etapa 4 — funções e visões
Funções (security definer): `driver_decide_booking`, `cancel_booking`, `cancel_trip`, `refund_preview`, `set_contact_consent`, `get_contact_phone` (usuário); `create_payment_record`, `confirm_payment`, `mark_refunded`, `expire_stale_bookings` (**só service_role**). Parâmetros em `platform_settings` (`request_ttl_hours`, `min_hours_before_departure`, `payment_ttl_hours`, `refund_policy`, `driver_cancel_refund_percent`, `fee_bps`).
Visões: `my_bookings` (passageiro; ponto de encontro só após aprovação) e `driver_booking_requests` (motorista; só primeiro nome). `payments` só é legível pelo passageiro pagador e pelo admin.

## Etapa 5 — funções
Usuário: `start_trip`, `mark_boarded`, `mark_no_show`, `complete_trip`, `trigger_sos`, `vehicle_plate_for_booking`, `report_user`, `block_user`; público: `trip_share_view(token)`. Admin: `admin_resolve_payment`. Serviço: `claim_payout`, `mark_payout`, `flag_stale_trips`, `purge_old_tracking`.
Colunas novas: `profiles.pix_key(_type)` (privada), `trips.started_at/completed_at`, `bookings.boarded_at`, `payments.needs_review/review_reason/payout_cents/payout_status/payout_ref`. Parâmetros: `start_window_minutes`, `no_show_wait_minutes`, `stale_trip_hours`, `tracking_retention_days`.

## Views públicas
`public_trips` (anon): origem, destino, data/hora, valor, vagas atuais, selos, primeiro nome do motorista, marca/modelo/cor do carro, nota e nº de viagens. **Nunca** telefone, documentos, placa, ponto de encontro, sobrenome.

## Regras no banco (testadas em `supabase/tests/rls`)
- Publicar: rota ativa, saída futura, motorista com 3 selos, carro dele, vagas ≤ capacidade, preço ≤ teto (se ligado), "só mulheres" exige motorista mulher.
- Reservar: identidade verificada, não é o motorista, viagem publicada/futura, vagas suficientes, sem bloqueio entre as partes, "só mulheres" exige passageira.
- Vagas ocupadas = reservas `approved/confirmed/boarded/completed`.
- Avaliar: só reserva `completed`, entre motorista e passageiro, uma vez por avaliador.
- Storage `documents` privado: upload só na pasta `{uid}/`, leitura só admin.

## Testes
`npm run test:db` sobe um Postgres temporário com stub do schema `auth/storage` do Supabase, aplica as migrations e roda `supabase/tests/rls/*.sql` (≈90 verificações).
