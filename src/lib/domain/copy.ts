import { parseTocantinsLocal, toLocalInput } from "./datetime";
import { parseBRLToCents } from "./money";

export const MAX_COPIES = 8;
export const MAX_DAYS_AHEAD = 60;

/** Sugere a mesma hora nas próximas semanas (só uma sugestão: o motorista revisa e confirma cada data). */
export function suggestWeekly(sourceIso: string, count = 4, nowMs = Date.now()): string[] {
  const out: string[] = [];
  let t = new Date(sourceIso).getTime();
  const limit = nowMs + MAX_DAYS_AHEAD * 86_400_000;
  while (out.length < count && t <= limit) {
    t += 7 * 86_400_000;
    if (t > nowMs && t <= limit) out.push(toLocalInput(new Date(t).toISOString()));
  }
  return out;
}

export type CopyItem = { departs_at: string; seats_total?: number; price_cents?: number };

/** Linhas do formulário → itens para a função copy_trip. Devolve erro legível ou os itens. */
export function parseCopyRows(rows: { when: string; seats: string; price: string }[], nowMs = Date.now()): { items: CopyItem[] } | { error: string } {
  const filled = rows.filter((r) => r.when.trim());
  if (filled.length === 0) return { error: "Informe ao menos uma data." };
  if (filled.length > MAX_COPIES) return { error: `No máximo ${MAX_COPIES} datas por vez.` };
  const items: CopyItem[] = [];
  const seen = new Set<string>();
  for (const r of filled) {
    const iso = parseTocantinsLocal(r.when.trim());
    if (!iso) return { error: "Há uma data/hora inválida." };
    const ms = new Date(iso).getTime();
    if (ms <= nowMs) return { error: "Todas as datas precisam estar no futuro." };
    if (ms > nowMs + MAX_DAYS_AHEAD * 86_400_000) return { error: `As datas ficam limitadas a ${MAX_DAYS_AHEAD} dias à frente.` };
    if (seen.has(iso)) return { error: "Há datas repetidas." };
    seen.add(iso);
    const item: CopyItem = { departs_at: iso };
    if (r.seats.trim()) {
      const n = parseInt(r.seats, 10);
      if (!(n >= 1 && n <= 8)) return { error: "Vagas: de 1 a 8." };
      item.seats_total = n;
    }
    if (r.price.trim()) {
      const c = parseBRLToCents(r.price);
      if (c === null || c <= 0) return { error: "Valor inválido." };
      item.price_cents = c;
    }
    items.push(item);
  }
  return { items };
}
