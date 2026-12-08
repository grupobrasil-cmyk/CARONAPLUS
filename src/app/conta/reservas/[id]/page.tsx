import QRCode from "qrcode";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { isUuid } from "@/lib/trips";
import { BOOKING_STATUS_LABEL, bookingErrorMessage, waMeLink } from "@/lib/domain/booking";
import { formatBRL } from "@/lib/domain/money";
import { formatTripWhen } from "@/lib/domain/datetime";
import { Flash } from "@/components/Flash";
import { CopyButton } from "@/components/CopyButton";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { cancelBooking, payBooking, setConsent, simulatePayment } from "@/lib/bookings/actions";
import { SafetyPanel } from "@/components/SafetyPanel";
import { RatingForm } from "@/components/RatingForm";
import { ReportBlock } from "@/components/ReportBlock";
import { tripErrorMessage } from "@/lib/domain/trip-errors";

export const metadata = { title: "Reserva" };
export const dynamic = "force-dynamic";

export default async function ReservaPage({ params, searchParams }: PageProps<"/conta/reservas/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  if (!isUuid(id)) notFound();
  const { supabase, user, profile } = await requireMember(`/conta/reservas/${id}`);
  const { data: b } = await supabase.from("my_bookings").select("*").eq("id", id).maybeSingle();
  if (!b) notFound();

  const [{ data: history }, { data: pay }] = await Promise.all([
    supabase.from("booking_status_history").select("id, to_status, reason, created_at").eq("booking_id", id).order("id"),
    supabase.from("payments").select("status, pix_payload, amount_cents, refund_due_cents, refunded_cents, retained_cents").eq("booking_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const active = ["requested", "approved", "confirmed"].includes(b.status) && new Date(b.departs_at) > new Date();
  const preview = active && b.status === "confirmed" ? (await supabase.rpc("refund_preview", { p_booking: id })).data as { percent: number; refund_cents: number } | null : null;
  const phone = b.status === "confirmed" && b.passenger_contact_consent && b.driver_contact_consent ? (await supabase.rpc("get_contact_phone", { p_booking: id })).data as string | null : null;
  const onTrip = ["confirmed", "boarded"].includes(b.status);
  const plate = onTrip ? (await supabase.rpc("vehicle_plate_for_booking", { p_booking: id })).data as string | null : null;
  const contacts = onTrip ? ((await supabase.from("emergency_contacts").select("id, name, phone").eq("user_id", user.id)).data ?? []) : [];
  const rated = b.status === "completed" ? !!(await supabase.from("ratings").select("id").eq("booking_id", id).eq("rater_id", user.id).maybeSingle()).data : true;
  const canReport = ["confirmed", "boarded", "completed", "no_show", "cancelled_by_driver"].includes(b.status);
  const showPix = b.status === "approved" && pay?.status === "pending" && pay.pix_payload;
  const qr = showPix ? await QRCode.toDataURL(pay!.pix_payload!, { margin: 1, width: 240 }) : null;
  const fakeProvider = (process.env.PAYMENT_PROVIDER ?? "fake") === "fake";
  const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Araguaina", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="space-y-5 pt-2">
      <Flash ok={sp.ok === "avaliado" ? "Avaliação enviada. Obrigado!" : sp.ok === "denunciado" ? "Denúncia enviada à nossa equipe." : sp.ok === "bloqueado" ? "Usuário bloqueado." : sp.ok ? "Atualizado." : undefined} error={typeof sp.erro === "string" ? (tripErrorMessage(sp.erro) !== tripErrorMessage("x") ? tripErrorMessage(sp.erro) : bookingErrorMessage(sp.erro)) : undefined} />
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">{b.origin} → {b.destination}</h1>
        <p>{formatTripWhen(b.departs_at)} · motorista {b.driver_first_name}</p>
        <p className="font-semibold">{BOOKING_STATUS_LABEL[b.status] ?? b.status}</p>
      </header>

      <section className="card space-y-1 text-sm">
        <p>{b.seats} vaga(s) × {formatBRL(b.price_cents)} = <strong>{formatBRL(b.total_cents)}</strong></p>
        {b.status === "requested" && b.expires_at && <p className="text-muted">O motorista tem até {when(b.expires_at)} para responder. Você só paga se for aprovado.</p>}
        {b.meeting_point && <p><strong>Ponto de encontro:</strong> {b.meeting_point}</p>}
        {plate && <p><strong>Placa do carro:</strong> <span className="font-mono">{plate}</span></p>}
      </section>

      {b.status === "approved" && (
        <section className="card space-y-3" aria-labelledby="pix">
          <h2 id="pix" className="text-lg font-semibold">Pagamento por Pix</h2>
          <p className="text-sm text-muted">Pague até {b.expires_at ? when(b.expires_at) : "—"} para garantir a vaga. O valor fica retido e só é repassado ao motorista após a viagem.</p>
          {showPix ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {qr && <img src={qr} alt="QR Code Pix" width={240} height={240} className="mx-auto rounded-lg bg-white p-2" />}
              <p className="break-all rounded-lg bg-accent-soft p-3 font-mono text-xs">{pay!.pix_payload}</p>
              <CopyButton text={pay!.pix_payload!} />
              {fakeProvider && (
                <form action={simulatePayment}><input type="hidden" name="id" value={id} />
                  <button className="btn w-full">Simular pagamento (apenas sandbox)</button></form>
              )}
            </>
          ) : (
            <form action={payBooking}><input type="hidden" name="id" value={id} /><button className="btn btn-primary w-full">Gerar Pix de {formatBRL(b.total_cents)}</button></form>
          )}
        </section>
      )}

      {b.status === "confirmed" && (
        <section className="card space-y-3" aria-labelledby="contato">
          <h2 id="contato" className="text-lg font-semibold">Contato direto</h2>
          <p className="text-sm text-muted">O telefone só é liberado quando você e o motorista autorizam.</p>
          <form action={setConsent} className="space-y-2">
            <input type="hidden" name="id" value={id} /><input type="hidden" name="consent" value={b.passenger_contact_consent ? "0" : "1"} />
            <button className="btn w-full">{b.passenger_contact_consent ? "Retirar minha autorização" : "Autorizo trocar contato com o motorista"}</button>
          </form>
          <p className="text-sm">{b.driver_contact_consent ? "O motorista já autorizou." : "Aguardando autorização do motorista."}</p>
          {phone && <a className="btn btn-primary w-full" href={waMeLink(phone, "Olá! Sou passageiro da sua carona.")} target="_blank" rel="noopener noreferrer">Abrir conversa no WhatsApp</a>}
        </section>
      )}

      {onTrip && <SafetyPanel tripId={b.trip_id} contacts={contacts} userName={profile.display_name} trackable={b.status === "boarded"} origin={b.origin} destination={b.destination} departsAt={b.departs_at} />}
      {b.status === "boarded" && <p className="card text-sm">Viagem em andamento. Quando o motorista concluir, você poderá avaliar.</p>}
      {!rated && <RatingForm bookingId={id} backTo={`/conta/reservas/${id}`} who={b.driver_first_name ?? "o motorista"} />}

      {pay && (pay.refund_due_cents > 0 || pay.refunded_cents > 0) && (
        <section className="card text-sm" aria-label="Devolução">
          <p>Devolução: {formatBRL(pay.refunded_cents)} concluída{pay.refund_due_cents > 0 ? `, ${formatBRL(pay.refund_due_cents)} em processamento` : ""}.</p>
          {pay.retained_cents > 0 && <p className="text-muted">Valor retido conforme a política de cancelamento: {formatBRL(pay.retained_cents)}.</p>}
        </section>
      )}

      {active && (
        <form action={cancelBooking} className="card space-y-2">
          <h2 className="text-lg font-semibold">Cancelar reserva</h2>
          {preview ? <p className="text-sm">Cancelando agora você recebe de volta <strong>{formatBRL(preview.refund_cents)}</strong> ({preview.percent}%).</p>
            : <p className="text-sm text-muted">Como ainda não há pagamento, não há cobrança.</p>}
          <input type="hidden" name="id" value={id} />
          <input name="reason" className="input" placeholder="Motivo (opcional)" aria-label="Motivo" />
          <ConfirmSubmit message="Cancelar esta reserva?">Cancelar reserva</ConfirmSubmit>
        </form>
      )}

      {canReport && <ReportBlock bookingId={id} backTo={`/conta/reservas/${id}`} who={b.driver_first_name ?? "o motorista"} />}

      <section aria-labelledby="hist" className="space-y-2">
        <h2 id="hist" className="text-sm font-semibold uppercase tracking-wide text-muted">Histórico</h2>
        <ol className="space-y-1 text-sm">
          {(history ?? []).map((h) => (
            <li key={h.id}>{when(h.created_at)} — {BOOKING_STATUS_LABEL[h.to_status] ?? h.to_status}{h.reason ? ` (${h.reason})` : ""}</li>
          ))}
        </ol>
      </section>
    </div>
  );
}
