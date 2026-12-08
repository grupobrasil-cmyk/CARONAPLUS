# Identidade visual — carona+

Nome: **carona+** · Slogan: **Na mesma direção.** · Apoio: "Pessoas conectadas. Caminhos compartilhados."
Logo oficial (arquivo do designer, PNG com fundo transparente): `public/brand/symbol.png`, `wordmark.png` (navy) e `wordmark-light.png` (creme, usada no modo escuro), aplicados por `src/components/Logo.tsx`. Símbolo: balão de conversa sorridente. Fonte: Nunito (arredondada, pesos 400–900).

| Token | Valor | Uso |
|---|---|---|
| coral (`--brand`) | `#FF5C45` | preenchimentos: botões, logo, ícone |
| navy | `#252238` | texto principal, **texto sobre coral** (5,0:1) |
| creme (`--background`) | `#FFF9F4` | fundo |
| pêssego (`--accent-soft`) | `#FFD8CB` | selos/realces |
| coral escuro (`--accent`) | `#B8301D` | **texto/links** coral sobre claro (5,8:1) |

Decisão de acessibilidade: o mockup usa texto branco sobre coral, que dá só 2,9:1 (reprova WCAG AA). Adotamos texto **navy** sobre coral nos botões. Modo escuro: fundo `#17151F`, superfície `#252238`, texto creme, texto de destaque `#FF8A75`.
Ícones: tile creme com o símbolo coral oficial (`public/icons`, `src/app/icon.png`, `apple-icon.png`); o maskable usa o símbolo menor (46 %) para respeitar a zona segura.
Pendente: **versão vetorial (SVG)** do logo — o arquivo recebido é raster (2000×667); os PNGs atuais são recortes dele (240 px de altura, nítidos até ~40 px de altura de exibição; em telas grandes ou impressão, usar o vetor). Também faltam fotos de marca. A cor do símbolo no arquivo (≈ #FB4931) é um pouco diferente do coral do tema (#FF5C45): confirmar com o designer qual vale.
