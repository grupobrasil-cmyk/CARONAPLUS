import { z } from "zod";
import { parseBRLToCents } from "./money";
import { parseTocantinsLocal } from "./datetime";

export const publishTripSchema = z.object({
  route_id: z.uuid("Escolha a rota."),
  vehicle_id: z.uuid("Escolha o veículo."),
  departs_local: z.string().transform((v, ctx) => {
    const iso = parseTocantinsLocal(v);
    if (!iso) ctx.addIssue({ code: "custom", message: "Informe data e hora válidas." });
    return iso ?? "";
  }),
  seats_total: z.coerce.number().int("Vagas inválidas.").min(1, "Mínimo 1 vaga.").max(8, "Máximo 8 vagas."),
  price: z.string().transform((v, ctx) => {
    const c = parseBRLToCents(v);
    if (c === null || c <= 0) ctx.addIssue({ code: "custom", message: "Informe o valor por pessoa (maior que zero)." });
    return c ?? 0;
  }),
  meeting_point: z.string().trim().min(5, "Descreva o ponto de encontro.").max(200, "Ponto de encontro muito longo."),
  notes: z.string().trim().max(500, "Observações: máximo 500 caracteres.").optional().default(""),
  allow_luggage: z.boolean(),
  allow_pet: z.boolean(),
  allow_smoking: z.boolean(),
  women_only: z.boolean(),
});
export type PublishTripInput = z.infer<typeof publishTripSchema>;

/** Traduz erros levantados pelos triggers do banco em mensagens para o motorista. */
export function tripDbErrorMessage(message: string): string {
  const map: Record<string, string> = {
    driver_not_verified: "Você precisa ter identidade, CNH e veículo verificados para publicar.",
    route_inactive: "Este sentido não está ativo no momento.",
    departure_in_past: "A saída precisa ser no futuro.",
    price_above_cap: "O valor está acima do teto definido para esta rota.",
    too_many_seats: "Mais vagas do que o veículo comporta.",
    vehicle_not_owned: "Veículo inválido.",
    women_only_requires_woman_driver: "Viagens só para mulheres exigem motorista mulher (veja seu perfil).",
    has_active_bookings: "Há solicitações ou reservas ativas. Resolva-as antes.",
    overlapping_trip: "Você já tem outra viagem publicada num horário muito próximo (menos de 2 h de diferença).",
    seats_below_booked: "Há mais vagas reservadas do que o novo total.",
  };
  const key = Object.keys(map).find((k) => message.includes(k));
  return key ? map[key] : "Não foi possível publicar. Verifique os dados e tente novamente.";
}
