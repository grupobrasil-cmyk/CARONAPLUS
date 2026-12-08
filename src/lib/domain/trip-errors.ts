const MESSAGES: Record<string, string> = {
  too_early: "Ainda é cedo para esta ação.",
  invalid_state: "O estado atual não permite esta ação.",
  pending_passengers: "Registre embarque ou falta de todos os passageiros antes de concluir.",
  forbidden: "Ação não permitida.",
  outside_window: "O SOS só fica disponível perto do horário da viagem.",
  invalid_reason: "Informe o motivo (3 a 80 caracteres).",
  rate_limited: "Limite diário de denúncias atingido.",
  too_many_contacts: "Máximo de 5 contatos de emergência.",
  ec_phone_e164: "Telefone inválido. Use DDD + número.",
  duplicate: "Você já avaliou esta viagem.",
  booking_not_completed: "Só é possível avaliar viagens concluídas.",
  overlapping_trip: "Você já tem outra viagem publicada num horário muito próximo (menos de 2 h de diferença).",
  invalid_items: "Informe de 1 a 8 datas.",
  date_out_of_range: "Data fora do período permitido (futuro e até o limite informado na tela).",
  seats_available: "Esta viagem tem vaga livre: solicite a vaga normalmente.",
  waitlist_full: "A lista de espera desta viagem está cheia.",
  too_many_routines: "Máximo de 5 rotinas.",
  too_many_interests: "Máximo de 20 interesses ativos.",
  invalid_input: "Confira os campos e tente novamente.",
  already_booked: "Você já tem uma solicitação ou reserva nesta viagem.",
  trip_unavailable: "Esta viagem não está mais disponível.",
  identity_not_verified: "Você precisa ter a identidade verificada.",
  women_only: "Esta viagem é somente para mulheres.",
  own_trip: "Esta é a sua própria viagem.",
  price_above_cap: "O valor está acima do teto definido para esta rota.",
  route_inactive: "Este sentido não está ativo no momento.",
  driver_not_verified: "Você precisa ter identidade, CNH e veículo verificados.",
};

export function tripErrorKey(raw: string): string {
  if (/duplicate key|ratings_booking_id_rater_id_key/.test(raw)) return "duplicate";
  return Object.keys(MESSAGES).find((k) => raw.includes(k)) ?? "generic";
}
export function tripErrorMessage(key: string): string {
  return MESSAGES[key] ?? "Não foi possível concluir. Tente novamente.";
}
