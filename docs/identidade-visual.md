# Identidade visual — carona+

Nome: **carona+** · Slogan: **Na mesma direção.** · Apoio: "Pessoas conectadas. Caminhos compartilhados."
Logo oficial em **vetor** (arquivos do designer em `public/brand/`: `logo-carona-plus.svg`, `simbolo-carona-plus.svg`, `logo-carona-plus.pdf`). O app usa os mesmos caminhos vetoriais embutidos (`src/components/logo-paths.ts` + `Logo.tsx`): símbolo sempre `#FB4931`, texto em `currentColor` (navy no claro, creme no escuro). Símbolo: balão de conversa sorridente. Fonte: Nunito (arredondada, pesos 400–900).

| Token | Valor | Uso |
|---|---|---|
| coral (`--brand`) | `#FF5C45` | preenchimentos: botões, logo, ícone |
| navy | `#252238` | texto principal, **texto sobre coral** (5,0:1) |
| creme (`--background`) | `#FFF9F4` | fundo |
| pêssego (`--accent-soft`) | `#FFD8CB` | selos/realces |
| coral escuro (`--accent`) | `#B8301D` | **texto/links** coral sobre claro (5,8:1) |

Decisão de acessibilidade: o mockup usa texto branco sobre coral, que dá só 2,9:1 (reprova WCAG AA). Adotamos texto **navy** sobre coral nos botões. Modo escuro: fundo `#17151F`, superfície `#252238`, texto creme, texto de destaque `#FF8A75`.
Ícones: tile creme com o símbolo oficial, gerados do vetor (`public/icons`, `src/app/icon.svg`, `apple-icon.png`); o maskable usa o símbolo menor (46 %) para respeitar a zona segura.
Tokens de cor oficiais do designer (`brand-colors.css/json`): `primary #FB4931` (cor do logo), `primaryConcept03 #FF5C45`, `ink #252238`, `background #FFF9F4`, `softAccent #FFD8CB`, `white #FFFFFF`.
**Decisão em aberto:** o logo usa `#FB4931`, mas os preenchimentos da interface (botões, selos) usam `#FF5C45` (`primaryConcept03`). Motivo: texto navy sobre `#FF5C45` tem contraste 5,0:1 (passa AA); sobre `#FB4931` seria 4,47:1 (fica 0,03 abaixo de AA para texto normal). Se o designer quiser a mesma cor em tudo, trocar `--brand` para `#FB4931` e usar texto maior/negrito nos botões ou escurecer levemente o navy. Faltam ainda fotos de marca.