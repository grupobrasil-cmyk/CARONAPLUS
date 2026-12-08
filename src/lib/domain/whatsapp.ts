import { formatBRL } from "./money";
import { formatTripWhen } from "./datetime";

export type ShareInput = {
  origin: string;
  destination: string;
  departsAt: string; // ISO
  priceCents: number;
  seatsAvailable: number;
  url: string;
};

/** Mensagem de compartilhamento manual. Nunca inclui telefone, placa nem dados pessoais. */
export function buildShareMessage(i: ShareInput): string {
  const seats =
    i.seatsAvailable <= 0
      ? "Sem vagas no momento"
      : i.seatsAvailable === 1
        ? "1 vaga disponível agora"
        : `${i.seatsAvailable} vagas disponíveis agora`;
  return [
    `🚗 Carona ${i.origin} → ${i.destination}`,
    `📅 ${formatTripWhen(i.departsAt)}`,
    `💰 ${formatBRL(i.priceCents)} por pessoa`,
    `💺 ${seats}`,
    "",
    "Veja a oferta atualizada e solicite sua vaga:",
    i.url,
    "",
    "⚠️ Confirme a disponibilidade no link antes de combinar: vagas e valor podem mudar.",
  ].join("\n");
}

/** Link de compartilhamento sem número: o usuário escolhe o contato/grupo no WhatsApp. */
export function whatsappShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
