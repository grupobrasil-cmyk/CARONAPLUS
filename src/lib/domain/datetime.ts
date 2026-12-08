/** Tocantins = America/Araguaina (UTC-3, sem horário de verão desde 2019). */
export const TZ = "America/Araguaina";
const OFFSET = "-03:00";

/** "2026-12-14T06:30" (datetime-local, horário de Tocantins) → ISO UTC; null se inválido. */
export function parseTocantinsLocal(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(`${value}:00${OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** "sáb., 14/12 às 06:30" no fuso de Tocantins. */
export function formatTripWhen(iso: string): string {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ, weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("weekday")} ${get("day")}/${get("month")} às ${get("hour")}:${get("minute")}`;
}

/** Valor mínimo (agora + margem) para o atributo min do input datetime-local, no fuso de Tocantins. */
export function minLocalInput(now = new Date(), marginMinutes = 60): string {
  const t = new Date(now.getTime() + marginMinutes * 60_000);
  const p = new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(t);
  return p.replace(" ", "T");
}

/** ISO UTC → "2026-12-14T06:30" (valor de input datetime-local no horário de Tocantins). */
export function toLocalInput(iso: string): string {
  const p = new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
  return p.replace(" ", "T");
}

/** Dia da semana (0 = domingo) e minutos desde 00:00 de um instante, no fuso de Tocantins. */
export function localWeekdayMinutes(iso: string): { weekday: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((x) => x.type === t)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { weekday, minutes: (parseInt(get("hour"), 10) % 24) * 60 + parseInt(get("minute"), 10) };
}

/** Data (AAAA-MM-DD) de um instante no fuso de Tocantins. */
export function localDate(iso: string): string {
  return toLocalInput(iso).slice(0, 10);
}
