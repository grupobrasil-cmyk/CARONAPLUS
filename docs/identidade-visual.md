# Identidade visual — carona+

Nome: **carona+** · Slogan: **Na mesma direção.** · Apoio: "Pessoas conectadas. Caminhos compartilhados."
Símbolo: balão de conversa sorridente (`src/components/Logo.tsx`, `public/brand/symbol.svg`). Fonte: Nunito (arredondada, pesos 400–900).

| Token | Valor | Uso |
|---|---|---|
| coral (`--brand`) | `#FF5C45` | preenchimentos: botões, logo, ícone |
| navy | `#252238` | texto principal, **texto sobre coral** (5,0:1) |
| creme (`--background`) | `#FFF9F4` | fundo |
| pêssego (`--accent-soft`) | `#FFD8CB` | selos/realces |
| coral escuro (`--accent`) | `#B8301D` | **texto/links** coral sobre claro (5,8:1) |

Decisão de acessibilidade: o mockup usa texto branco sobre coral, que dá só 2,9:1 (reprova WCAG AA). Adotamos texto **navy** sobre coral nos botões. Modo escuro: fundo `#17151F`, superfície `#252238`, texto creme, texto de destaque `#FF8A75`.
Ícones: tile coral com balão navy (`public/icons`, `src/app/icon.svg`, `apple-icon.png`); o maskable usa o balão menor para respeitar a zona segura.
Pendente: versão vetorial oficial do logo fornecida pelo designer (o SVG atual é uma reconstrução a partir da imagem) e fotos de marca.
