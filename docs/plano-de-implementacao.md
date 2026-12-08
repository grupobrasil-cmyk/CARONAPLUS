# Plano de implementação

| Etapa | Escopo | Status |
|---|---|---|
| 1 | Projeto, PWA, schema, RLS, auth | **concluída** |
| 2 | Verificações (selfie+doc, CNH, veículo) e admin básico (rotas on/off, convites, teto, aprovação) | **concluída** |
| 3 | Publicar viagem, página pública, compartilhar no WhatsApp | **concluída** |
| 4 | Solicitar/aprovar, pagamento Pix sandbox (retido), cancelamento/reembolso | **concluída** |
| 5 | Embarque, conclusão, liberação do pagamento, avaliação, SOS, compartilhar viagem, denúncia/bloqueio | pendente |
| 6 | Fase 2: rotina, copiar viagem, ida e volta, interesse/lista de espera | pendente |
| 7 | Métricas por sentido | pendente |

Regra: ao fim de cada etapa → rodar, testar, commit, atualizar docs. Não quebrar o que já funciona.

## Etapa 1 — entregas
- [x] Next.js 16 + TS + Tailwind 4, PWA (manifest, ícones, SW mínimo)
- [x] Docs (arquitetura, decisões, modelo de dados)
- [x] Migrations: schema, RLS, funções, seed das 4 rotas (todas inativas)
- [x] Testes de RLS em Postgres real (stub do Supabase)
- [x] Auth: OTP por telefone + Google, callback, proxy de sessão, resgate de convite
- [x] Testes unitários (Vitest)

Notas da etapa 1:
- `cacheComponents`/`partialPrefetching` (ligados pelo scaffold) foram desligados: obrigam Suspense em toda leitura de cookies e não agregam ao MVP. Reavaliar na otimização.
- Sem projeto Supabase real conectado ainda: auth/convite foram validados no banco (RLS) e na compilação; o fluxo OTP/Google ponta a ponta exige configurar o projeto (`.env.local`, provedor SMS, OAuth Google).

## Etapa 2 — entregas
- [x] `/conta/perfil` (nome completo, celular normalizado, gênero), `/conta/veiculos` (placa validada, privada)
- [x] `/conta/verificacoes`: upload direto ao bucket privado (`{uid}/{kind}/{slot}-{rand}.ext`, só JPG/PNG/WEBP/PDF até 8 MB, nome original descartado) + `submit_verification` (sempre pendente)
- [x] Admin (`/admin`, só `role=admin`): fila de verificações com abertura de documento por URL assinada de 60 s **auditada** (`document.viewed`), aprovar/recusar (motivo obrigatório)/revogar, rotas por sentido (ativar, teto), convites com link `/convite?c=`, denúncias e banimento
- [x] Banco: `routes_cap_requires_value`, limites do bucket, `admin_log_document_view`, `admin_resolve_report` (status de denúncia só por função auditada)
- Testes: +8 verificações de RLS, +2 unitários. As telas foram validadas por compilação/build; teste de ponta a ponta com login exige projeto Supabase real (pendente).

## Etapa 3 — entregas
- [x] `/viagens/nova`: checklist de requisitos (identidade, CNH, veículo conferido, sentido ativo) e formulário; horário interpretado em Tocantins (UTC-3); validação com zod + regras finais impostas pelo banco (verificação, teto, rota ativa, vagas, "só mulheres")
- [x] `/conta/viagens`: minhas viagens, solicitações aguardando, despublicar/republicar (bloqueado com solicitações/reservas ativas — migration 0006), compartilhar
- [x] `/v/[id]`: página pública (sem login) só com origem, destino, data/hora, valor, vagas atuais, primeiro nome, selos, nota, nº de viagens, tempo de conta, marca/modelo/cor; `noindex`; Open Graph para a prévia no WhatsApp; ponto de encontro só após aprovação
- [x] Botão "Compartilhar no WhatsApp": reconsulta vagas/valor no clique; mensagem com rota, data/hora, valor, disponibilidade, link e aviso para confirmar; `wa.me/?text=` sem número (compartilhamento manual; nada de grupos/telefones)
- [x] `/caronas`: busca pública por rota, data e filtro "só mulheres"
- Testes: unitários (fuso, mensagem, validação), RLS (+5) e e2e com stub de PostgREST (página pública, compartilhamento, 404, busca, redirecionos)
- Pendente: o botão "Solicitar vaga" hoje leva ao login; a solicitação em si é a etapa 4. Busca sem resultado ainda não é registrada (etapa 6/7).

## Etapa 4 — entregas
- [x] Solicitar vaga na página pública (estados: anônimo, sem convite, sem identidade, só mulheres, já reservou, viagem própria, lotada)
- [x] Motorista aprova/recusa em `/conta/viagens/[id]` (motivo no histórico). Prazo de resposta: **12 h ou até 2 h antes da saída** (o que vier primeiro). Aprovada: **2 h para pagar** (premissa nossa — validar), nunca depois de saída−30 min
- [x] Pix: cobrança criada pelo servidor via `PaymentProvider` (`fake` ou `asaas_sandbox`), valor **retido** (`payments.status = held`) até a conclusão (liberação = etapa 5); webhook autenticado e idempotente; Pix pago após expirar vira devolução integral automática
- [x] Cancelamento: passageiro ≥24 h → 100 %, 6–24 h → 50 %, <6 h → 0 %; motorista (reserva ou viagem inteira) → sempre 100 %. Tabela em `platform_settings.refund_policy` (ajustável). Prévia do reembolso antes de confirmar. Devolução = `refund_due_cents` no banco + execução no provedor (imediata, com repetição pelo cron)
- [x] Manutenção `/api/cron/maintenance` (expira solicitações/aprovações, repete devoluções) — **precisa ser agendado** (~5 min) com `CRON_SECRET`
- [x] Contato: telefone só aparece com reserva confirmada e consentimento das duas partes (`get_contact_phone`, auditado); link `wa.me`
- [x] Ponto de encontro só após aprovação (RLS + visões `my_bookings`/`driver_booking_requests` sem telefone nem sobrenome)
- Testes: +~70 verificações de banco (aprovação, vagas, pagamento, idempotência, reembolsos 100/50/0, cancelamento do motorista, expiração, pagamento tardio, privacidade), unitários dos provedores (Asaas com `fetch` simulado), e2e de webhook e cron.
- Fora do escopo (etapa 5): embarque, conclusão, liberação ao motorista (inclui a parte retida em cancelamentos tardios), avaliação, SOS.
