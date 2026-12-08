import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { isUuid } from "@/lib/trips";
import { BOOKING_STATUS_LABEL, bookingErrorMessage, waMeLink } from "@/lib/domain/booking";
import { formatBRL } from "@/lib/domain/money";
import { formatTripWhen } from "@/lib/domain/datetime";
import { Flash } from "@/components/Flash";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { Rating } from "@/components/TripCard";
import { cancelBooking, cancelTrip, decideBooking, setConsent } from "@/lib/bookings/actions";

export const metadata = { title: "Gerenciar viagem" };
export const dynamic = "force-dynamic";

export default async function GerenciarViagem({ params, searchParams }: PageProps<"/conta/viagens/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  if (!isUuid(id)) notFound();
  const { supabase, user } = await requireMember(`/conta/viagens/${id}`);
  const { data: trip } = await supabase.from("trips").select("id, departs_at, seats_total, price_cents, status, meeting_point, route:routes(origin, destination)").eq("id", id).eq("driver_id", user.id).maybeSingle();
  if (!trip) notFound();
  const route = Array.isArray(trip.route) ? trip.route[0] : trip.route;
  const { data: reqs } = await supabase.from("driver_booking_requests").select("*").eq("trip_id", id).order("created_at");
  const group = (...s: string[]) => (reqs ?? []).filter((r) => s.includes(r.status));
  const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Araguaina", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const canCancel = ["draft", "published"].includes(trip.status);

  // Telefone só vem do banco quando as duas partes autorizaram.
  const phones = new Map<string, string | null>();
  for (const r of group("confirmed")) {
    if (r.passenger_contact_consent && r.driver_contact_consent) phones.set(r.id, (await supabase.rpc("get_contact_phone", { p_booking: r.id })).data as string | null);
  }

  return (
    <div className="space-y-5 pt-2">
      <Flash ok={sp.ok ? "Atualizado." : undefined} error={typeof sp.erro === "string" ? bookingErrorMessage(sp.erro) : undefined} />
      <header>
        <h1 className="text-2xl font-bold">{route?.origin} → {route?.destination}</h1>
        <p className="text-muted">{formatTripWhen(trip.departs_at)} · {formatBRL(trip.price_cents)} por pessoa · {trip.status}</p>
      </header>

      <section aria-labelledby="pend" className="space-y-3">
        <h2 id="pend" className="text-lg font-semibold">Solicitações aguardando você ({group("requested").length})</h2>
        {group("requested").map((r) => (
          <article key={r.id} className="card space-y-3">
            <p className="font-semibold">{r.passenger_first_name} · {r.seats} vaga(s) {r.passenger_is_woman && <span className="text-xs text-accent">· mulher</span>}</p>
            <p className="flex flex-wrap items-center gap-3 text-sm text-muted"><Rating avg={r.passenger_rating_avg} count={r.passenger_rating_count} /> identidade verificada · responder até {r.expires_at ? when(r.expires_at) : "—"}</p>
            <form action={decideBooking} className="space-y-2">
              <input type="hidden" name="id" value={r.id} /><input type="hidden" name="trip_id" value={id} />
              <input name="reason" className="input" placeholder="Motivo (opcional, visível ao passageiro)" aria-label="Motivo" />
              <div className="grid grid-cols-2 gap-2">
                <button name="decision" value="reject" className="btn">Recusar</button>
                <button name="decision" value="approve" className="btn btn-primary">Aprovar</button>
              </div>
            </form>
          </article>
        ))}
        {group("requested").length === 0 && <p className="text-sm text-muted">Nenhuma solicitação pendente.</p>}
      </section>

      <section aria-labelledby="pag" className="space-y-2">
        <h2 id="pag" className="text-lg font-semibold">Aprovadas, aguardando pagamento ({group("approved").length})</h2>
        {group("approved").map((r) => <p key={r.id} className="card text-sm">{r.passenger_first_name} · {r.seats} vaga(s) · pagar até {r.expires_at ? when(r.expires_at) : "—"}</p>)}
      </section>

      <section aria-labelledby="conf" className="space-y-3">
        <h2 id="conf" className="text-lg font-semibold">Confirmados ({group("confirmed", "boarded").length})</h2>
        {group("confirmed", "boarded").map((r) => (
          <article key={r.id} className="card space-y-2 text-sm">
            <p className="font-semibold">{r.passenger_first_name} · {r.seats} vaga(s) · {BOOKING_STATUS_LABEL[r.status]}</p>
            <form action={setConsent}>
              <input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={`/conta/viagens/${id}`} />
              <input type="hidden" name="consent" value={r.driver_contact_consent ? "0" : "1"} />
              <button className="btn !min-h-11 w-full text-sm">{r.driver_contact_consent ? "Retirar minha autorização de contato" : "Autorizo trocar contato com este passageiro"}</button>
            </form>
            <p className="text-muted">{r.passenger_contact_consent ? "O passageiro autorizou o contato." : "Aguardando autorização do passageiro."}</p>
            {phones.get(r.id) && <a className="btn btn-primary w-full" href={waMeLink(phones.get(r.id)!, "Olá! Sou o motorista da carona.")} target="_blank" rel="noopener noreferrer">Abrir conversa no WhatsApp</a>}
            {r.status === "confirmed" && new Date(trip.departs_at) > new Date() && (
              <form action={cancelBooking}>
                <input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value="driver" /><input type="hidden" name="trip_id" value={id} />
                <ConfirmSubmit message="Cancelar este passageiro? Ele receberá 100% de volta." className="btn !min-h-11 w-full text-sm">Cancelar este passageiro (devolução de 100%)</ConfirmSubmit>
              </form>
            )}
          </article>
        ))}
      </section>

      {canCancel && (
        <form action={cancelTrip} className="card space-y-2">
          <h2 className="text-lg font-semibold">Cancelar viagem</h2>
          <p className="text-sm text-muted">Todas as solicitações e reservas serão canceladas e os passageiros recebem 100% de volta.</p>
          <input type="hidden" name="trip_id" value={id} />
          <input name="reason" className="input" placeholder="Motivo (opcional)" aria-label="Motivo" />
          <ConfirmSubmit message="Cancelar a viagem inteira?">Cancelar viagem</ConfirmSubmit>
        </form>
      )}
    </div>
  );
}
