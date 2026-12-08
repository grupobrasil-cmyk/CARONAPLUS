const MESSAGES: Record<string, string> = {
  trip_unavailable: "Esta viagem não está mais disponível para solicitações.",
  no_seats: "Não há vagas suficientes.",
  identity_not_verified: "Você precisa ter a identidade verificada para reservar.",
  women_only: "Esta viagem é somente para mulheres.",
  own_trip: "Você não pode reservar na sua própria viagem.",
  duplicate: "Você já tem uma solicitação ativa nesta viagem.",
  forbidden: "Ação não permitida.",
  invalid_state: "Esta solicitação já foi decidida ou mudou de estado.",
  request_expired: "O prazo desta solicitação expirou.",
  too_late: "Faltam menos de 30 minutos para a saída: não é possível aprovar.",
  cannot_cancel: "Esta reserva não pode mais ser cancelada.",
  trip_started: "A viagem já começou.",
  booking_not_payable: "Esta reserva não está disponível para pagamento (prazo expirado?).",
};

/** Chave estável (sem texto livre) para passar na URL; só chaves conhecidas voltam a virar mensagem. */
export function bookingErrorKey(raw: string): string {
  if (/duplicate key|bookings_one_active/.test(raw)) return "duplicate";
  return Object.keys(MESSAGES).find((k) => raw.includes(k)) ?? "generic";
}

export function bookingErrorMessage(raw: string): string {
  if (/duplicate key|bookings_one_active/.test(raw)) return MESSAGES.duplicate;
  const key = Object.keys(MESSAGES).find((k) => raw.includes(k));
  return key ? MESSAGES[key] : "Não foi possível concluir. Tente novamente.";
}

export const BOOKING_STATUS_LABEL: Record<string, string> = {
  requested: "Aguardando o motorista",
  approved: "Aprovada — pague para confirmar",
  confirmed: "Confirmada",
  boarded: "Em viagem",
  completed: "Concluída",
  rejected: "Recusada",
  expired: "Expirada",
  cancelled_by_passenger: "Cancelada por você",
  cancelled_by_driver: "Cancelada pelo motorista",
  no_show: "Não compareceu",
};

export const ACTIVE_BOOKING = ["requested", "approved", "confirmed", "boarded"];

/** Link wa.me a partir de E.164 (+5563...). Só use com telefone liberado pelo banco. */
export function waMeLink(e164: string, text?: string): string {
  const d = e164.replace(/\D/g, "");
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
