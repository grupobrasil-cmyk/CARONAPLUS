// Ilustrações originais do carona+ (SVG, sem imagens externas): pessoas alegres dividindo a viagem e selo de segurança.
// Cores da marca: coral #FF5C45, navy #252238, creme #FFF9F4, pêssego #FFD8CB.

type P = { className?: string };

function Rosto({ cx, cy, pele, cabelo }: { cx: number; cy: number; pele: string; cabelo: string }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={13} fill={pele} />
      <path d={`M${cx - 13} ${cy - 1} A13 13 0 0 1 ${cx + 13} ${cy - 1} Q${cx} ${cy - 10} ${cx - 13} ${cy - 1} Z`} fill={cabelo} />
      <circle cx={cx - 5} cy={cy + 0.5} r={1.5} fill="#252238" />
      <circle cx={cx + 5} cy={cy + 0.5} r={1.5} fill="#252238" />
      <path d={`M${cx - 6} ${cy + 4} Q${cx} ${cy + 10} ${cx + 6} ${cy + 4}`} stroke="#252238" strokeWidth={1.8} fill="none" strokeLinecap="round" />
    </g>
  );
}

/** Carro com motorista e passageiros sorrindo, na estrada entre as cidades. */
export function CaronaIlustracao({ className }: P) {
  return (
    <svg viewBox="0 0 360 200" role="img" aria-label="Três pessoas sorrindo dentro de um carro, dividindo uma viagem" className={className}>
      <defs>
        <clipPath id="janela"><path d="M124 100 L132 70 L240 70 L250 100 Z" /></clipPath>
      </defs>
      <rect width="360" height="200" rx="24" fill="#FFD8CB" />
      <circle cx="298" cy="44" r="22" fill="#FFF9F4" />
      <path d="M0 150 Q60 108 130 140 T260 130 T360 140 V200 H0 Z" fill="#FFB9A6" opacity=".6" />
      <ellipse cx="72" cy="38" rx="28" ry="9" fill="#FFF9F4" opacity=".9" />
      <ellipse cx="94" cy="44" rx="20" ry="7" fill="#FFF9F4" opacity=".9" />
      <rect y="160" width="360" height="40" fill="#252238" />
      <path d="M20 181 H64 M104 181 H148 M188 181 H232 M272 181 H316" stroke="#FFF9F4" strokeWidth="4" strokeLinecap="round" opacity=".8" />
      {/* carroceria */}
      <path d="M112 100 Q122 62 152 62 L226 62 Q252 62 262 100 Z" fill="#FF5C45" />
      <rect x="62" y="98" width="244" height="50" rx="18" fill="#FF5C45" />
      <path d="M124 100 L132 70 L240 70 L250 100 Z" fill="#D9EEF7" />
      <g clipPath="url(#janela)">
        <Rosto cx={152} cy={90} pele="#F2C9A5" cabelo="#4A3426" />
        <Rosto cx={186} cy={90} pele="#C68E65" cabelo="#252238" />
        <Rosto cx={220} cy={90} pele="#8D5A3B" cabelo="#252238" />
      </g>
      <path d="M124 100 L132 70 L240 70 L250 100" fill="none" stroke="#252238" strokeWidth="3" strokeLinejoin="round" />
      <rect x="62" y="124" width="244" height="6" fill="#252238" opacity=".18" />
      <circle cx="298" cy="114" r="6" fill="#FFE27A" />
      <circle cx="70" cy="114" r="5" fill="#B8301D" />
      <g>
        <circle cx="116" cy="150" r="21" fill="#252238" />
        <circle cx="116" cy="150" r="9" fill="#FFF9F4" />
        <circle cx="252" cy="150" r="21" fill="#252238" />
        <circle cx="252" cy="150" r="9" fill="#FFF9F4" />
      </g>
      {/* corações: clima de companhia */}
      <path d="M268 34 c-4-7-14-3-10 4 l10 9 l10-9 c4-7-6-11-10-4z" fill="#FF5C45" transform="translate(-12 6) scale(.8)" />
      <path d="M312 84 c-3-5-10-2-7 3 l7 6 l7-6 c3-5-4-8-7-3z" fill="#FF5C45" opacity=".8" />
    </svg>
  );
}

/** Escudo com visto: motoristas verificados pela equipe. */
export function EscudoVerificado({ className }: P) {
  return (
    <svg viewBox="0 0 96 112" role="img" aria-label="Escudo com visto: motorista verificado" className={className}>
      <path d="M48 4 L88 18 V52 C88 78 70 98 48 108 C26 98 8 78 8 52 V18 Z" fill="#252238" />
      <path d="M48 12 L80 23 V52 C80 73 66 90 48 99 C30 90 16 73 16 52 V23 Z" fill="#FF5C45" />
      <path d="M32 54 L44 66 L66 40" stroke="#252238" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}
