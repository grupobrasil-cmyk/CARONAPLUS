export type RouteMetrics = {
  route_id: string; origin: string; destination: string; active: boolean;
  searches: number; searches_no_result: number; interested_people: number; interests: number;
  drivers_with_offers: number; trips_offered: number;
  requests: number; accepted: number; rejected: number; confirmed: number;
  trips_completed: number; seats_offered: number; seats_used: number;
  cancelled_after_confirm: number; trips_cancelled: number; no_shows: number;
  fee_cents: number; cost_cents: number;
};
export type ReuseRow = { route_id: string; cohort7: number; returned7: number; cohort30: number; returned30: number };
export type DemandRow = { route_id: string; source: "busca" | "interesse" | "solicitacao"; weekday: number; hour: number | null; n: number };

/** Percentual inteiro, ou null quando não há base (evita "0%" enganoso). */
export function pct(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 100) : null;
}
export const showPct = (p: number | null) => (p === null ? "—" : `${p}%`);

/** Aceitação = aprovadas ÷ (aprovadas + recusadas): solicitações sem decisão/expiradas ficam fora. */
export const acceptanceRate = (m: Pick<RouteMetrics, "accepted" | "rejected">) => pct(m.accepted, m.accepted + m.rejected);
export const occupancyRate = (m: Pick<RouteMetrics, "seats_used" | "seats_offered">) => pct(m.seats_used, m.seats_offered);

const SUM_KEYS = ["searches", "searches_no_result", "interests", "drivers_with_offers", "trips_offered", "requests", "accepted", "rejected", "confirmed",
  "trips_completed", "seats_offered", "seats_used", "cancelled_after_confirm", "trips_cancelled", "no_shows", "fee_cents", "cost_cents"] as const;

/**
 * Total geral. Atenção: "pessoas interessadas" e "motoristas com ofertas" são contagens de pessoas DISTINTAS por sentido;
 * somar entre sentidos conta duas vezes quem aparece em mais de um. Por isso o total mostra a soma dos sentidos, rotulada como tal.
 */
export function totalMetrics(rows: RouteMetrics[]): Omit<RouteMetrics, "route_id" | "origin" | "destination" | "active"> {
  const t = { interested_people: 0 } as Record<string, number>;
  for (const k of SUM_KEYS) t[k] = 0;
  for (const r of rows) { for (const k of SUM_KEYS) t[k] += Number(r[k]); t.interested_people += Number(r.interested_people); }
  return t as unknown as ReturnType<typeof totalMetrics>;
}

export const BANDS = [
  { key: "madrugada", label: "0–5 h", from: 0, to: 5 },
  { key: "manha", label: "6–11 h", from: 6, to: 11 },
  { key: "tarde", label: "12–17 h", from: 12, to: 17 },
  { key: "noite", label: "18–23 h", from: 18, to: 23 },
] as const;

/** Grade dia da semana × faixa de horário (+ "sem horário") somando n. */
export function demandGrid(rows: DemandRow[]): { cells: number[][]; noHour: number[]; max: number } {
  const cells = Array.from({ length: 7 }, () => BANDS.map(() => 0));
  const noHour = Array(7).fill(0) as number[];
  for (const r of rows) {
    if (r.hour === null || r.hour === undefined) { noHour[r.weekday] += r.n; continue; }
    const b = BANDS.findIndex((x) => r.hour! >= x.from && r.hour! <= x.to);
    if (b >= 0) cells[r.weekday][b] += r.n;
  }
  const max = Math.max(1, ...cells.flat(), ...noHour);
  return { cells, noHour, max };
}

/** Intervalo [de, até] (AAAA-MM-DD) dos últimos N dias, terminando em `today` (já no fuso de Tocantins). */
export function lastDays(today: string, days: number): { from: string; to: string } {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - (days - 1));
  return { from: d.toISOString().slice(0, 10), to: today };
}
export const PERIODS = [7, 30, 90] as const;
