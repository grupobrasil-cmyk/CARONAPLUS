/**
 * Normaliza telefone brasileiro para E.164 (+55DDNNNNNNNNN).
 * Aceita "(63) 99999-0000", "63999990000", "+55 63 99999-0000", "055 63 ...".
 * Retorna null se inválido. Celular = 9 dígitos começando com 9; fixo = 8 dígitos começando 2–5.
 */
export function normalizeBrPhone(input: string): string | null {
  let d = input.replace(/\D/g, "");
  if (d.startsWith("0055")) d = d.slice(4);
  else if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  else if (d.startsWith("0")) d = d.replace(/^0+/, "");
  if (!/^[1-9][1-9]/.test(d)) return null; // DDD válido (11–99, sem zero)
  const local = d.slice(2);
  const mobile = /^9\d{8}$/.test(local);
  const landline = /^[2-5]\d{7}$/.test(local);
  if (d.length === 11 && mobile) return `+55${d}`;
  if (d.length === 10 && landline) return `+55${d}`;
  return null;
}

/** Máscara de exibição simples: +5563999990000 → (63) 99999-0000 */
export function formatBrPhone(e164: string): string {
  const d = e164.replace(/\D/g, "").replace(/^55/, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return e164;
}
