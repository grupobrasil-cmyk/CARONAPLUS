import { formatTripWhen } from "./datetime";

export type SosInfo = {
  origin: string; destination: string; departs_at: string; driver_first_name: string | null; vehicle: string; plate: string; role: "driver" | "passenger";
};

export function mapsLink(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
}

/** Mensagem de socorro para os contatos de emergência do próprio usuário. */
export function buildSosMessage(i: SosInfo, pos: { lat: number; lng: number } | null, userName?: string | null): string {
  const lines = [
    `🚨 ${userName ? `${userName} acionou` : "Acionei"} o SOS numa carona (carona+).`,
    `Rota: ${i.origin} → ${i.destination}, ${formatTripWhen(i.departs_at)}`,
    `Veículo: ${i.vehicle} · placa ${i.plate}`,
    i.role === "passenger" && i.driver_first_name ? `Motorista: ${i.driver_first_name}` : null,
    pos ? `Localização agora: ${mapsLink(pos.lat, pos.lng)}` : "Localização indisponível (GPS não autorizado).",
    "Por favor, tente falar comigo agora. Em emergência, ligue 190.",
  ];
  return lines.filter(Boolean).join("\n");
}

export function waLinkTo(e164: string, text: string): string {
  return `https://wa.me/${e164.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

export function shareTrackingMessage(url: string, i: { origin: string; destination: string; departs_at: string }): string {
  return `Estou indo de ${i.origin} para ${i.destination} (${formatTripWhen(i.departs_at)}) de carona. Acompanhe minha viagem em tempo real: ${url}`;
}

export function ago(iso: string, now = new Date()): string {
  const s = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "agora há pouco";
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  return `há ${Math.round(s / 3600)} h`;
}
