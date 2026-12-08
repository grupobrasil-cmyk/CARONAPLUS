import type { RouteRow } from "./routes";

/** Sentido contrário (Palmas→Itacajá ↔ Itacajá→Palmas), se existir e estiver ativo. */
export function reverseRoute<T extends Pick<RouteRow, "id" | "origin" | "destination">>(routes: T[], id: string): T | null {
  const r = routes.find((x) => x.id === id);
  if (!r) return null;
  return routes.find((x) => x.origin === r.destination && x.destination === r.origin) ?? null;
}

export type LegState = "confirmed" | "pending" | "none";

/** Situação de cada trecho. Cada trecho é uma reserva independente: nunca se reserva nem cobra a volta automaticamente. */
export function legState(status: string | undefined): LegState {
  if (!status) return "none";
  if (status === "confirmed" || status === "boarded" || status === "completed") return "confirmed";
  if (status === "requested" || status === "approved") return "pending";
  return "none";
}

const LEG_TEXT: Record<LegState, string> = { confirmed: "confirmada", pending: "aguardando", none: "sem reserva" };

export function roundTripSummary(outbound: LegState, ret: LegState): string {
  if (outbound === "confirmed" && ret === "confirmed") return "Ida e volta confirmadas.";
  if (outbound === "confirmed" && ret === "none") return "Ida confirmada · volta sem reserva.";
  if (outbound === "none" && ret === "confirmed") return "Volta confirmada · ida sem reserva.";
  if (outbound === "none" && ret === "none") return "Nenhum trecho reservado.";
  return `Ida ${LEG_TEXT[outbound]} · volta ${LEG_TEXT[ret]}.`;
}
