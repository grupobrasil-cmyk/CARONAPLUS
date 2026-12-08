"use client";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { buildSosMessage, shareTrackingMessage, waLinkTo, type SosInfo } from "@/lib/domain/safety";

type Contact = { id: string; name: string; phone: string };
type Props = { tripId: string; contacts: Contact[]; userName?: string | null; trackable: boolean; origin: string; destination: string; departsAt: string };

function getPosition(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), () => resolve(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 10_000 });
  });
}

export function SafetyPanel({ tripId, contacts, userName, trackable, origin, destination, departsAt }: Props) {
  const [sos, setSos] = useState<{ info: SosInfo; pos: { lat: number; lng: number } | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tracking, setTracking] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const watchId = useRef<number | null>(null);
  const lastSent = useRef(0);

  useEffect(() => () => { if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current); }, []);

  async function triggerSos() {
    if (!confirm("Acionar o SOS? Vamos registrar sua localização e preparar mensagens para seus contatos de emergência.")) return;
    setBusy(true); setErr(null);
    const pos = await getPosition();
    const { data, error } = await createClient().rpc("trigger_sos", { p_trip: tripId, p_lat: pos?.lat ?? null, p_lng: pos?.lng ?? null });
    setBusy(false);
    if (error) { setErr("Não foi possível registrar o SOS, mas você pode ligar 190 agora."); setSos({ info: { origin, destination, departs_at: departsAt, driver_first_name: null, vehicle: "—", plate: "—", role: "passenger" }, pos }); return; }
    setSos({ info: data as SosInfo, pos });
  }

  function toggleTracking() {
    if (tracking) { if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current); watchId.current = null; setTracking(false); return; }
    if (!("geolocation" in navigator)) return setErr("Seu aparelho não oferece localização.");
    setErr(null);
    watchId.current = navigator.geolocation.watchPosition(async (p) => {
      if (Date.now() - lastSent.current < 30_000) return;   // no máx. 1 posição a cada 30 s
      lastSent.current = Date.now();
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { error } = await supabase.from("trip_tracking").insert({ trip_id: tripId, user_id: user.id, lat: p.coords.latitude, lng: p.coords.longitude });
      if (error) setErr("A viagem precisa estar em andamento para compartilhar a localização.");
    }, () => setErr("Permita o acesso à localização para compartilhar."), { enableHighAccuracy: true, maximumAge: 15_000 });
    setTracking(true);
  }

  async function createShare() {
    setBusy(true); setErr(null);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    const { data, error } = await supabase.from("trip_shares").insert({ trip_id: tripId, created_by: user!.id, expires_at: new Date(Date.now() + 12 * 3600_000).toISOString() }).select("token").single();
    setBusy(false);
    if (error || !data) return setErr("Não foi possível criar o link.");
    setShareUrl(`${location.origin}/acompanhar/${data.token}`);
  }

  const sosMsg = sos ? buildSosMessage(sos.info, sos.pos, userName) : "";
  return (
    <section className="card space-y-4" aria-labelledby="seg">
      <h2 id="seg" className="text-lg font-bold">Segurança na viagem</h2>
      <button type="button" onClick={triggerSos} disabled={busy} className="w-full rounded-xl bg-danger px-4 py-4 text-lg font-black text-background">SOS</button>
      {sos && (
        <div className="space-y-3 rounded-xl border-2 border-danger p-3" role="alert">
          <a href="tel:190" className="btn btn-primary w-full text-lg">Ligar 190 (Polícia)</a>
          {contacts.length === 0 && <p className="text-sm">Você não tem contatos de emergência. Cadastre em Segurança, na sua conta.</p>}
          {contacts.map((c) => (
            <div key={c.id} className="grid grid-cols-2 gap-2">
              <a className="btn" href={waLinkTo(c.phone, sosMsg)} target="_blank" rel="noopener noreferrer">WhatsApp: {c.name}</a>
              <a className="btn" href={`tel:${c.phone}`}>Ligar: {c.name}</a>
            </div>
          ))}
        </div>
      )}
      <div className="space-y-2">
        <button type="button" className="btn w-full" onClick={createShare} disabled={busy}>Gerar link para contato de confiança</button>
        {shareUrl && (
          <div className="space-y-2 text-sm">
            <p className="break-all rounded-lg bg-accent-soft p-2 font-mono text-xs">{shareUrl}</p>
            <a className="btn btn-primary w-full" target="_blank" rel="noopener noreferrer" href={waLinkTo("", shareTrackingMessage(shareUrl, { origin, destination, departs_at: departsAt }))}>Enviar pelo WhatsApp</a>
            <p className="text-xs text-muted">O link expira em 12 horas e mostra rota, carro, placa e a última localização. Não mostra telefone.</p>
          </div>
        )}
      </div>
      {trackable && (
        <button type="button" className="btn w-full" onClick={toggleTracking} aria-pressed={tracking}>{tracking ? "Parar de compartilhar minha localização" : "Compartilhar minha localização na viagem"}</button>
      )}
      {err && <p role="alert" className="text-sm font-semibold text-danger">{err}</p>}
    </section>
  );
}
