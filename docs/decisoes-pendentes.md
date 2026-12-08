# Decisões pendentes e suposições

Mantido atualizado a cada etapa. Itens marcados **[BLOQUEIA]** precisam de resposta antes de ir a produção (não bloqueiam o desenvolvimento do MVP em sandbox).

## Suposições adotadas na Etapa 1 (corrija se estiverem erradas)

1. **Login**: OTP por SMS (telefone) e Google ficam habilitados no Supabase Auth; o código suporta os dois. Provedor de SMS é configuração do projeto Supabase (não está no código).
2. **Convite do piloto**: o usuário pode criar conta, mas só "entra" na plataforma (reservar/publicar) depois de resgatar um código de convite. A página pública da viagem continua aberta sem login.
3. **Primeiro admin**: promovido manualmente via SQL (`update profiles set role='admin'`) com a service role. Ninguém se autopromove (coluna protegida por grants + RLS).
4. **Gênero (filtro "só mulheres")**: autodeclarado no perfil. Viagem "só mulheres" exige motorista e passageira com gênero `feminino`. Futuro: validar por documento. **[Decidir]** se mantém autodeclaração.
5. **Taxa da plataforma**: percentual configurável (`platform_settings.fee_bps`), default 0 até definição. **[Decidir]**
6. **Pix**: Asaas em sandbox atrás da interface `PaymentProvider`; implementação real só na etapa 4.
7. **Idioma/fuso**: pt-BR, `America/Araguaina` (Tocantins, UTC-3). Datas gravadas em `timestamptz`.
8. **Dados de demonstração** têm `is_demo = true` e são excluídos de toda métrica real.

## Pendências jurídicas / negócio

- **[BLOQUEIA produção]** Validação jurídica do modelo "carona com divisão de custos" (valor por pessoa não pode configurar transporte remunerado). Teto por rota/sentido existe (`routes.price_cap_cents` + `price_cap_enabled`), **desligado e sem valor** por padrão.
- **[BLOQUEIA produção]** Termos de uso, política de privacidade (LGPD): base legal para documentos/selfie, retenção e exclusão.
- **[BLOQUEIA produção]** Retenção de valores (Pix retido até conclusão): confirmar com o provedor/assessoria se a retenção caracteriza arranjo de pagamento regulado; avaliar subconta/split nativo do Asaas.
- Valores citados pelo fundador (Itacajá–Palmas ~R$80–100; ônibus ~R$180; Porto Nacional–Palmas ~R$35) são **referências de pesquisa não verificadas**. Não usados como tarifa, teto ou comparação.
- Regras de cancelamento/reembolso proporcional (prazos e percentuais): propor tabela na etapa 4 e validar.
- Política de faltas (no-show) e de reputação (nota mínima, banimento automático?).

## Futuro: operadores profissionais (NÃO implementar agora)

Possível inclusão de transportadores profissionais, sujeita a análise de autorizações (ex.: autorização estadual/ANTT conforme o caso). Como acrescentar sem misturar com carona:

- Novo valor `trips.modality` (`carona` | `profissional`), default `carona`, com RLS e UI separadas e rótulo claro ("Transporte", nunca "carona").
- A 4ª verificação já existe no modelo (`verifications.kind = 'transport_auth'`) e fica **inativa no MVP**; só operador com `transport_auth` verificado poderia publicar `modality = 'profissional'`.
- Regras de preço, nota fiscal e seguro próprias, num módulo/rota separados (`/operadores`), sem reaproveitar o teto da carona.
- Nada disso é exposto na UI do MVP.

## Técnicas

- Chat interno, mapas, avisos por WhatsApp oficial: fora do MVP.
- Rastreamento em tempo real (SOS/compartilhar viagem): política de retenção da localização (sugestão: apagar 7 dias após a viagem).

## Pagamentos — o que NÃO foi verificado na etapa 4 (leia antes de ligar o Asaas)

- **Asaas sandbox não foi exercitado com chave real.** `AsaasSandboxProvider` foi escrito contra a documentação pública e testado só com `fetch` simulado (formato das chamadas, valores em reais, autenticação do webhook). Primeira tarefa ao obter a chave: rodar o fluxo completo no sandbox e conferir nomes de campos/eventos (`PAYMENT_RECEIVED`, `PAYMENT_CONFIRMED`, `PAYMENT_REFUNDED`).
- **[BLOQUEIA produção] CPF do pagador.** O Asaas exige CPF/CNPJ para cobrar. No sandbox usamos `ASAAS_SANDBOX_TEST_CPF`. Em produção será preciso coletar (com base legal LGPD) ou usar outro arranjo.
- **[BLOQUEIA produção] "Retenção até a conclusão".** Hoje a retenção é contábil (`payments.status = held`); o dinheiro fica na conta do provedor. Se isso é permitido/seguro sem subconta/split nativo é questão regulatória/contratual (ver pendências jurídicas). A liberação ao motorista (menos taxa) entra na etapa 5.
- **Prazo de pagamento após aprovação (2 h)** e **teto de saída−30 min** são premissas nossas — o prazo de resposta (12 h / 2 h antes) e a tabela de reembolso (100/50/0, motorista 100) foram aprovados.
- **Parte retida em cancelamento tardio** fica em `payments.retained_cents`; repasse ao motorista na etapa 5.
- **Agendamento do cron** (`/api/cron/maintenance`): Vercel Cron, Supabase pg_cron+Edge Function ou serviço externo. Sem ele, solicitações vencidas só expiram quando alguém tenta agir sobre elas e devoluções falhas não são repetidas.
- Cancelamento por falta/atraso do motorista, disputas e estornos fora da política: sem fluxo no MVP (tratamento manual pelo admin).
- Taxa da plataforma: `fee_bps` (hoje 0). É congelada na criação do pagamento.

## Etapa 5 — pendências e limites conhecidos

- **SOS não envia nada sozinho.** Não há canal automático configurado (SMS/WhatsApp oficial ficam para depois, com adesão). O SOS registra e alerta o admin no painel, abre **ligação 190** e deixa mensagens/ligações **prontas para o usuário tocar** (WhatsApp/telefone). Sem internet ou sem GPS o 190 continua disponível, mas o registro no servidor não ocorre.
- **Ninguém monitora o painel em tempo real.** Definir quem atende SOS/denúncias no piloto e em que horário (processo humano) — hoje é só uma lista no admin.
- **Localização**: só enquanto a tela está aberta (PWA no navegador não rastreia em segundo plano de forma confiável, sobretudo no iPhone). Retenção 7 dias (configurável). Avaliar política LGPD formal.
- **Política de falta (no-show)**: decidimos revisão humana em vez de reter/pagar automático. **[Decidir]** regra final (ex.: motorista recebe X%, passageiro tem direito de contestar).
- **Repasse ao motorista**: `AsaasSandboxProvider.transfer` escrito pela documentação, **não exercitado**. Se um repasse ficar em `processing` (queda entre transferir e registrar), **conferir no provedor antes de reprocessar**. Chave Pix do motorista é digitada sem validação de titularidade (**[BLOQUEIA produção]** — exigir que o CPF da chave bata com o do motorista verificado).
- **Avaliações**: sem moderação de comentários nem janela de tempo; nota média simples.
- **Link de acompanhamento**: quem tiver o link vê o carro, a placa e a localização até expirar. Orientar o usuário a enviar só a contatos de confiança.
- Recuperação de conta/telefone trocado, e disputa de cobrança, não têm fluxo no MVP.
