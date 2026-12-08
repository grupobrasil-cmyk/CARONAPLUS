import { z } from "zod";
import { localWeekdayMinutes } from "./datetime";

export const WEEKDAY_LABELS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"] as const;
export const WEEKDAY_NAMES = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"] as const;
export const RETURN_LABEL: Record<string, string> = { none: "Sem volta", same_day: "Volta no mesmo dia", next_day: "Volta no dia seguinte" };

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido.");
const toMin = (v: string) => parseInt(v.slice(0, 2), 10) * 60 + parseInt(v.slice(3, 5), 10);

/** "Minha rotina": só preferência de busca. Não cria reserva, cobrança nem garantia de vaga. */
export const routineSchema = z.object({
  route_id: z.uuid("Escolha o sentido."),
  weekdays: z.array(z.coerce.number().int().min(0).max(6)).min(1, "Escolha ao menos um dia da semana.").max(7)
    .transform((a) => [...new Set(a)].sort()),
  time_from: hhmm,
  time_to: hhmm,
  meeting_points: z.string().default("").transform((v) => v.split(/[\n;]/).map((s) => s.trim()).filter(Boolean)).pipe(
    z.array(z.string().min(3, "Ponto de encontro muito curto.").max(80, "Ponto de encontro muito longo.")).max(3, "No máximo 3 pontos de encontro.")),
  return_preference: z.enum(["none", "same_day", "next_day"]).default("none"),
}).refine((v) => toMin(v.time_from) < toMin(v.time_to), { path: ["time_to"], message: "O fim da faixa precisa ser depois do início." });
export type RoutineInput = z.infer<typeof routineSchema>;

export type RoutineLike = { weekdays: number[]; time_from: string; time_to: string };

/** A viagem cai em algum dia e dentro da faixa de horário da rotina (horário de Tocantins)? */
export function matchesRoutine(r: RoutineLike, departsAtIso: string): boolean {
  const { weekday, minutes } = localWeekdayMinutes(departsAtIso);
  return r.weekdays.includes(weekday) && minutes >= toMin(r.time_from.slice(0, 5)) && minutes <= toMin(r.time_to.slice(0, 5));
}

export function describeWeekdays(days: number[]): string {
  return [...days].sort().map((d) => WEEKDAY_LABELS[d]).join(", ");
}
