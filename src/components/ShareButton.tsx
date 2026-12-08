"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { buildShareMessage, whatsappShareUrl } from "@/lib/domain/whatsapp";

type Props = {
  tripId: string; origin: string; destination: string; departsAt: string; priceCents: number; seatsAvailable: number; className?: string; primary?: boolean;
};

/** Reconsulta vagas/valor no clique para que a mensagem reflita a disponibilidade do momento. */
export function ShareButton({ tripId, origin, destination, departsAt, priceCents, seatsAvailable, className, primary = true }: Props) {
  const [msg, setMsg] = useState<string | null>(null);
  const url = typeof window === "undefined" ? `/v/${tripId}` : `${location.origin}/v/${tripId}`;
  const href = whatsappShareUrl(buildShareMessage({ origin, destination, departsAt, priceCents, seatsAvailable, url }));

  async function onClick(e: React.MouseEvent<HTMLAnchorElement>) {
    e.preventDefault();
    setMsg(null);
    let price = priceCents, seats = seatsAvailable, when = departsAt;
    try {
      const { data, error } = await createClient().from("public_trips").select("price_cents, seats_available, departs_at").eq("id", tripId).maybeSingle();
      if (!error && !data) return setMsg("Esta oferta não está mais disponível para compartilhar.");
      if (data) { price = data.price_cents; seats = data.seats_available; when = data.departs_at; }
    } catch { /* usa os dados já carregados */ }
    location.assign(whatsappShareUrl(buildShareMessage({ origin, destination, departsAt: when, priceCents: price, seatsAvailable: seats, url: `${location.origin}/v/${tripId}` })));
  }

  return (
    <div className={className}>
      <a href={href} onClick={onClick} className={`btn w-full ${primary ? "btn-primary" : ""}`} rel="noopener noreferrer">Compartilhar no WhatsApp</a>
      {msg && <p role="alert" className="mt-2 text-sm font-medium text-danger">{msg}</p>}
    </div>
  );
}
