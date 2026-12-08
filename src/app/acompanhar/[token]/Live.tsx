"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatTripWhen } from "@/lib/domain/datetime";
import { ago, mapsLink } from "@/lib/domain/safety";

export type ShareView = {
  origin: string; destination: string; departs_at: string; status: string; shared_by: string | null; driver_first_name: string | null;
  vehicle: string; plate: string; position: { lat: number; lng: number; at: string } | null; expires_at: string;
};

const STATUS: Record<string, string> = { published: "Ainda não começou", in_progress: "Em andamento", completed: "Concluída", cancelled: "Cancelada" };

export function Live({ token, initial }: { token: string; initial: ShareView | null }) {
  const [v, setV] = useState<ShareView | null>(initial);
  useEffect(() => {
    const id = setInterval(async () => {
      const { data } = await createClient().rpc("trip_share_view", { p_token: token });
      setV((data as ShareView | null) ?? null);
    }, 15_000);
    return () => clearInterval(id);
  }, [token]);

  if (!v) return (
    <div className="space-y-3 pt-6 text-center"><h1 className="text-2xl font-black">Link indisponível</h1><p className="text-muted">Este link expirou ou não existe. Peça um novo a quem compartilhou.</p></div>
  );
  return (
    <div className="space-y-4 pt-2" aria-live="polite">
      <p className="text-sm font-bold text-accent">{v.shared_by ?? "Alguém"} compartilhou esta viagem com você</p>
      <h1 className="text-2xl font-black">{v.origin} → {v.destination}</h1>
      <p>{formatTripWhen(v.departs_at)} · <strong>{STATUS[v.status] ?? v.status}</strong></p>
      <section className="card space-y-1 text-sm">
        <p><strong>Motorista:</strong> {v.driver_first_name ?? "—"}</p>
        <p><strong>Carro:</strong> {v.vehicle} · placa <span className="font-mono">{v.plate}</span></p>
      </section>
      <section className="card space-y-2 text-sm">
        <h2 className="text-lg font-bold">Última localização</h2>
        {v.position ? (
          <>
            <p>Atualizada {ago(v.position.at)}.</p>
            <a className="btn btn-primary w-full" href={mapsLink(v.position.lat, v.position.lng)} target="_blank" rel="noopener noreferrer">Ver no mapa</a>
          </>
        ) : <p className="text-muted">Ainda sem localização. Ela aparece quando a viagem estiver em andamento e a pessoa ativar o compartilhamento.</p>}
      </section>
      <p className="text-xs text-muted">Link temporário, válido até {new Date(v.expires_at).toLocaleString("pt-BR", { timeZone: "America/Araguaina", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}. Em emergência, ligue 190.</p>
    </div>
  );
}
