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
