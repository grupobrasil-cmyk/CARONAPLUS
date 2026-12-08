const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Valores trafegam em centavos (inteiros). */
export function formatBRL(cents: number): string {
  return brl.format(cents / 100);
}

/** "R$ 85,50", "85,5", "85" → centavos; null se inválido ou negativo. */
export function parseBRLToCents(input: string): number | null {
  const cleaned = input.replace(/[R$\s]/g, "").replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(parseFloat(cleaned) * 100);
}
