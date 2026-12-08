type Props = { label: string; verified: boolean };

/** Selo de verificação. Sempre texto + ícone (não depende só de cor). */
export function VerifiedBadge({ label, verified }: Props) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
        verified ? "bg-accent-soft text-accent" : "bg-warn-soft text-warn-fg"
      }`}
    >
      <span aria-hidden>{verified ? "✔" : "…"}</span>
      {label}
      <span className="sr-only">{verified ? " verificado" : " pendente"}</span>
    </span>
  );
}
