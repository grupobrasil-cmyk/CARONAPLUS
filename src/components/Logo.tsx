/** Marca carona+ — símbolo (balão sorridente) + wordmark. O texto herda a cor (navy no claro, creme no escuro). */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} aria-hidden="true" focusable="false">
      <path fill="var(--brand)" d="M30 6h40c13 0 24 11 24 24v26c0 13-11 24-24 24h-6l8 14c1 2-1 4-3 3L46 80H30C17 80 6 69 6 56V30C6 17 17 6 30 6z" />
      <ellipse cx="35" cy="38" rx="9.5" ry="10.5" fill="var(--background)" />
      <ellipse cx="65" cy="38" rx="9.5" ry="10.5" fill="var(--background)" />
      <path fill="var(--background)" d="M20 54c10-3 50-3 60 0-1 12-14 19-30 19S21 66 20 54z" />
    </svg>
  );
}

export function Logo({ size = 32, wordmark = true }: { size?: number; wordmark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2" role="img" aria-label="carona+">
      <LogoMark size={size} />
      {wordmark && <span aria-hidden="true" className="font-black leading-none tracking-tight" style={{ fontSize: size * 0.8 }}>carona+</span>}
    </span>
  );
}
