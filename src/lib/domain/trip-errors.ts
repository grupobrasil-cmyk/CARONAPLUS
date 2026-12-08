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
};

export function tripErrorKey(raw: string): string {
  if (/duplicate key|ratings_booking_id_rater_id_key/.test(raw)) return "duplicate";
  return Object.keys(MESSAGES).find((k) => raw.includes(k)) ?? "generic";
}
export function tripErrorMessage(key: string): string {
  return MESSAGES[key] ?? "Não foi possível concluir. Tente novamente.";
}
