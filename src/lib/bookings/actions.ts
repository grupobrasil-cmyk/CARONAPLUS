"use server";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { bookingErrorKey } from "@/lib/domain/booking";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPaymentProvider } from "@/lib/payments";
import { processPendingRefunds } from "@/lib/payments/refunds";

const RES = (id: string) => `/conta/reservas/${id}`;
const str = (f: FormData, k: string) => String(f.get(k) ?? "");

/** Passageiro: solicita vaga. As regras (identidade, vagas, "só mulheres", bloqueios, prazo) são do banco. */
export async function requestBooking(formData: FormData) {
  const tripId = str(formData, "trip_id");
  const seats = Math.min(Math.max(parseInt(str(formData, "seats"), 10) || 1, 1), 8);
  const { supabase, user } = await requireMember(`/v/${tripId}`);
  const { data, error } = await supabase.from("bookings").insert({ trip_id: tripId, passenger_id: user.id, seats }).select("id").single();
  if (error) redirect(`/v/${tripId}?erro=${bookingErrorKey(error.message)}`);
  redirect(RES(data.id));
}

/** Motorista: aprova ou recusa. */
export async function decideBooking(formData: FormData) {
  const id = str(formData, "id"), tripId = str(formData, "trip_id");
  const { supabase } = await requireMember(`/conta/viagens/${tripId}`);
  const { error } = await supabase.rpc("driver_decide_booking", {
    p_booking: id, p_approve: str(formData, "decision") === "approve", p_reason: str(formData, "reason").trim().slice(0, 300) || null,
  });
  redirect(`/conta/viagens/${tripId}${error ? `?erro=${bookingErrorKey(error.message)}` : "?ok=1"}`);
}

/** Passageiro: gera a cobrança Pix (idempotente: reaproveita a pendente). */
export async function payBooking(formData: FormData) {
  const id = str(formData, "id");
  const { supabase, profile } = await requireMember(RES(id));
  const { data: mine } = await supabase.from("my_bookings").select("id, status, total_cents, expires_at, origin, destination").eq("id", id).maybeSingle();
  if (!mine || mine.status !== "approved" || !mine.expires_at || new Date(mine.expires_at) <= new Date()) redirect(`${RES(id)}?erro=booking_not_payable`);
  const { data: existing } = await supabase.from("payments").select("id").eq("booking_id", id).eq("status", "pending").maybeSingle();
  if (!existing) {
    const provider = getPaymentProvider();
    const charge = await provider.createPixCharge({
      bookingId: id, amountCents: mine.total_cents, description: `Carona ${mine.origin} → ${mine.destination}`,
      dueDate: new Date(mine.expires_at).toISOString().slice(0, 10), payerName: profile.full_name ?? "Passageiro",
    });
    const { error } = await createAdminClient().rpc("create_payment_record", { p_booking: id, p_provider: provider.name, p_ref: charge.providerRef, p_pix: charge.pixPayload });
    if (error) redirect(`${RES(id)}?erro=${bookingErrorKey(error.message)}`);
  }
  redirect(RES(id));
}

/** Apenas com PAYMENT_PROVIDER=fake: simula o webhook de pagamento. Bloqueado em qualquer outro provedor. */
export async function simulatePayment(formData: FormData) {
  const id = str(formData, "id");
  const { supabase } = await requireMember(RES(id));
  if (getPaymentProvider().name !== "fake") redirect(RES(id));
  const { data: pay } = await supabase.from("payments").select("provider_ref").eq("booking_id", id).eq("status", "pending").maybeSingle();
  if (pay?.provider_ref) await createAdminClient().rpc("confirm_payment", { p_ref: pay.provider_ref });
  redirect(`${RES(id)}?ok=pago`);
}

export async function cancelBooking(formData: FormData) {
  const id = str(formData, "id"), back = str(formData, "back") === "driver" ? str(formData, "trip_id") : null;
  const { supabase } = await requireMember(RES(id));
  const { error } = await supabase.rpc("cancel_booking", { p_booking: id, p_reason: str(formData, "reason").trim().slice(0, 300) || null });
  if (error) redirect(`${RES(id)}?erro=${bookingErrorKey(error.message)}`);
  await processPendingRefunds(id).catch(() => {}); // devolução no provedor; se falhar, o cron repete
  redirect(back ? `/conta/viagens/${back}?ok=1` : `${RES(id)}?ok=cancelada`);
}

export async function cancelTrip(formData: FormData) {
  const tripId = str(formData, "trip_id");
  const { supabase } = await requireMember(`/conta/viagens/${tripId}`);
  const { error } = await supabase.rpc("cancel_trip", { p_trip: tripId, p_reason: str(formData, "reason").trim().slice(0, 300) || null });
  if (error) redirect(`/conta/viagens/${tripId}?erro=${bookingErrorKey(error.message)}`);
  const admin = createAdminClient();
  const { data: bks } = await admin.from("bookings").select("id").eq("trip_id", tripId);
  for (const b of bks ?? []) await processPendingRefunds(b.id).catch(() => {});
  redirect("/conta/viagens?ok=1");
}

export async function setConsent(formData: FormData) {
  const id = str(formData, "id");
  const { supabase } = await requireMember(RES(id));
  const { error } = await supabase.rpc("set_contact_consent", { p_booking: id, p_consent: str(formData, "consent") === "1" });
  const back = str(formData, "back");
  redirect(back.startsWith("/conta/") ? `${back}${error ? `?erro=${bookingErrorKey(error.message)}` : "?ok=1"}` : `${RES(id)}${error ? "?erro=generic" : "?ok=1"}`);
}
