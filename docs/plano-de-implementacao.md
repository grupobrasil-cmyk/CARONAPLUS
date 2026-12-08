# Plano de implementação

| Etapa | Escopo | Status |
|---|---|---|
| 1 | Projeto, PWA, schema, RLS, auth | **concluída** |
| 2 | Verificações (selfie+doc, CNH, veículo) e admin básico (rotas on/off, convites, teto, aprovação) | **concluída** |
| 3 | Publicar viagem, página pública, compartilhar no WhatsApp | **concluída** |
| 4 | Solicitar/aprovar, pagamento Pix sandbox (retido), cancelamento/reembolso | **concluída** |
| 5 | Embarque, conclusão, liberação do pagamento, avaliação, SOS, compartilhar viagem, denúncia/bloqueio | **concluída** |
| 6 | Fase 2: rotina, copiar viagem, ida e volta, interesse/lista de espera | **concluída** |
| 7 | Métricas por sentido | **concluída** |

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
- Pendente: o botão "Solicitar vaga" hoje leva ao login; a solicitação em si é a etapa 4. Busca sem resultado passou a ser registrada na etapa 6.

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

## Etapa 5 — entregas (+ identidade visual carona+)
- [x] Marca carona+ aplicada (cores, Nunito, logo, ícones, manifest, modo escuro) — ver `docs/identidade-visual.md`
- [x] Motorista: **Iniciar viagem** (a partir de 60 min antes; encerra solicitações sem pagamento), **Embarcou**, **Não compareceu** (só 15 min após a saída), **Concluir** (exige desfecho de todos os confirmados)
- [x] Liberação: ao concluir, pagamento dos que embarcaram vira `released` com repasse = valor − taxa (`payout_cents`); parte retida de cancelamento tardio vai ao motorista que cumpriu a viagem (taxa proporcional)
- [x] **Falta não paga o motorista automaticamente**: dinheiro fica retido e vai para `/admin/pagamentos` (liberar ao motorista ou devolver). Viagem não encerrada em 24 h segue o mesmo caminho (cron)
- [x] Repasse Pix ao motorista (`PaymentProvider.transfer`) em duas fases (claim → transfer → mark) para não pagar em dobro; exige chave Pix no perfil (privada)
- [x] Avaliação mútua (1–5 + comentário) após viagem concluída; notas aparecem na página pública
- [x] SOS: confirma, registra localização (se o GPS permitir), mostra **Ligar 190**, e prepara mensagens/ligações para os contatos de emergência com rota, carro, placa e localização; acionamentos aparecem para o admin (24 h)
- [x] Compartilhar viagem: link temporário (12 h, máx. 24 h) `/acompanhar/[token]` com motorista, carro, placa e última localização (atualiza a cada 15 s), sem telefone; localização do usuário enviada a cada ≥30 s se ele ativar
- [x] Denúncia (motivo + detalhes, máx. 5/dia) e bloqueio a partir da reserva; bloqueados não conseguem reservar entre si; lista/desbloqueio em `/conta/seguranca`
- [x] Contatos de emergência (até 5, telefone validado); placa do carro só para quem tem reserva confirmada
- [x] Cron também: sinaliza viagens não encerradas, apaga localização > 7 dias, processa repasses
- Testes: +~50 verificações de banco, unitários (SOS, repasse Asaas simulado) e e2e (acompanhamento, marca, áreas privadas).

## Etapa 6 — entregas (Fase 2)
- [x] **Minha rotina** (`/conta/rotina`): sentido, dias da semana, faixa de horário, até 3 pontos de encontro preferidos, preferência de volta (até 5 rotinas). Mostra as caronas dos próximos 14 dias que combinam. **Só facilita a busca: não cria reserva, cobrança nem garantia** (texto explícito na tela; teste de banco confirma que não gera `bookings`/`payments`)
- [x] **Copiar viagem para novas datas** (`/conta/viagens/[id]/copiar`): até 8 datas, nos próximos 60 dias, ajuste opcional de vagas/valor por data, botão "sugerir próximas 4 semanas" e confirmação obrigatória. Cada data é uma **viagem independente** (id, vagas, reservas e cancelamento próprios; `copied_from` só registra a origem). Tudo ou nada (função `copy_trip`, SECURITY INVOKER: verificação, teto de preço e rota ativa valem para cada cópia). Nada é gerado "para sempre"
- [x] Nova regra: o motorista não publica duas viagens com menos de 2 h de diferença (`overlapping_trip`) — vale também para cópias
- [x] **Ida e volta** (`/caronas/ida-e-volta`): duas listas (ida e volta) na mesma tela; cada trecho é reserva própria. Logado, mostra "você tem reserva" por viagem e o resumo ("Ida confirmada · volta sem reserva"). Aviso fixo: nunca reservamos nem cobramos a volta automaticamente
- [x] **Interesse**: busca sem resultado (com sentido escolhido) oferece "Registrar interesse" por sentido/data/faixa de horário (`/conta/interesses`); claramente não é reserva; nome e telefone nunca ficam públicos (tabela privada por RLS); até 20 ativos, data até 90 dias
- [x] **Lista de espera**: viagem lotada → entrar/sair (`join_waitlist`/`leave_waitlist`; só quem poderia reservar; até 30). Mostra a posição; o motorista vê só o total. Quando uma vaga abre, até 10 da fila recebem aviso; **a vaga só é confirmada pelo fluxo normal** (solicitar → aprovar → pagar; quem pedir primeiro leva). Ao solicitar, a pessoa sai da fila
- [x] **Avisos no app** (`/conta/avisos` + contador no cabeçalho): solicitação recebida/aprovada/recusada, reserva confirmada/cancelada, solicitação expirada, vaga liberada. Criados por trigger no banco; o cliente só lê e marca como lido
- [x] **Registro de buscas** (`search_events`): sentido, data e nº de resultados, **sem usuário**; só o servidor grava e só o admin/serviço lê. Alimenta as métricas da etapa 7
- Testes: +56 verificações de banco (`06_stage6.sql`), +9 unitários (rotina, ida/volta, cópia, fuso), +4 e2e. Suíte total: banco 267 verificações, unitários 60, e2e 22.

## Etapa 7 — entregas (métricas por sentido)
- [x] `/admin/metricas` (só admin): por sentido e total — buscas e buscas sem resultado, pessoas interessadas, motoristas com ofertas, viagens ofertadas, solicitações aceitas/recusadas, reservas confirmadas, viagens concluídas, ocupação, cancelamentos após confirmar, viagens canceladas, faltas, reutilização em 7 e 30 dias (com o tamanho da coorte), receita de taxas e custos variáveis. Períodos de 7/30/90 dias, fuso de Tocantins
- [x] Procura agregada por sentido × dia da semana × faixa de horário (buscas, interesses ou pedidos de vaga), sem identificar pessoas
- [x] `/admin/custos`: lançamento manual de custos variáveis (por sentido ou gerais), auditado
- [x] **Demonstração isolada**: `is_demo` é derivado do usuário/viagem no banco (o cliente não consegue marcar nem desmarcar); toda função de métrica filtra `not is_demo`; a tela informa quantos registros de demonstração ficaram de fora. Carga e limpeza em `supabase/seed/demo.sql` e `demo_clear.sql` (fora das migrations: não rodam sozinhas)
- [x] Todas as funções de métrica checam `is_admin()` no banco (usuário comum e anônimo recebem erro)
- Testes: +46 verificações de banco (`07_stage7.sql`, inclui carga e limpeza do seed e números exatos de um cenário completo), +4 unitários, +3 e2e (sessão de admin simulada no stub). Suíte total: banco 313, unitários 64, e2e 25.
