"use server";
import { redirect } from "next/navigation";
import { requireAdmin, requireMember } from "@/lib/auth";
import { tripErrorKey } from "@/lib/domain/trip-errors";
import { normalizeBrPhone } from "@/lib/domain/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import { processPayouts } from "@/lib/payments/payouts";
import { processPendingRefunds } from "@/lib/payments/refunds";

const str = (f: FormData, k: string) => String(f.get(k) ?? "");
const TRIP = (id: string) => `/conta/viagens/${id}`;
const back = (to: string, error?: { message: string } | null, ok = "1") => redirect(`${to}${error ? `?erro=${tripErrorKey(error.message)}` : `?ok=${ok}`}`);

export async function startTrip(f: FormData) {
  const id = str(f, "trip_id");
  const { supabase } = await requireMember(TRIP(id));
  const { error } = await supabase.rpc("start_trip", { p_trip: id });
  back(TRIP(id), error);
}

export async function markBoarded(f: FormData) {
  const trip = str(f, "trip_id");
  const { supabase } = await requireMember(TRIP(trip));
  const { error } = await supabase.rpc("mark_boarded", { p_booking: str(f, "id") });
  back(TRIP(trip), error);
}

export async function markNoShow(f: FormData) {
  const trip = str(f, "trip_id");
  const { supabase } = await requireMember(TRIP(trip));
  const { error } = await supabase.rpc("mark_no_show", { p_booking: str(f, "id") });
  back(TRIP(trip), error);
}

export async function completeTrip(f: FormData) {
  const trip = str(f, "trip_id");
  const { supabase } = await requireMember(TRIP(trip));
  const { error } = await supabase.rpc("complete_trip", { p_trip: trip });
  if (!error) await processPayouts().catch(() => {}); // repasse imediato; se falhar, o cron repete
  back(TRIP(trip), error, "concluida");
}

/** Avaliação mútua: passageiro avalia motorista; motorista avalia passageiro. A outra parte vem do próprio vínculo da reserva. */
export async function rateBooking(f: FormData) {
  const bookingId = str(f, "id"), to = str(f, "back");
  const { supabase, user } = await requireMember(to);
  const score = parseInt(str(f, "score"), 10);
  if (!(score >= 1 && score <= 5)) redirect(`${to}?erro=generic`);
  const { data: b } = await supabase.from("bookings").select("passenger_id, trip_id").eq("id", bookingId).maybeSingle();
  if (!b) redirect(`${to}?erro=forbidden`);
  const { data: trip } = await supabase.from("trips").select("driver_id").eq("id", b.trip_id).maybeSingle();
  if (!trip) redirect(`${to}?erro=forbidden`);
  const ratee = user.id === b.passenger_id ? trip.driver_id : b.passenger_id;
  const { error } = await supabase.from("ratings").insert({ booking_id: bookingId, rater_id: user.id, ratee_id: ratee, score, comment: str(f, "comment").trim().slice(0, 500) || null });
  back(to, error, "avaliado");
}

export async function reportUser(f: FormData) {
  const to = str(f, "back");
  const { supabase } = await requireMember(to);
  const { error } = await supabase.rpc("report_user", { p_booking: str(f, "id"), p_reason: str(f, "reason"), p_details: str(f, "details").trim() || null });
  back(to, error, "denunciado");
}

export async function blockUser(f: FormData) {
  const to = str(f, "back");
  const { supabase } = await requireMember(to);
  const { error } = await supabase.rpc("block_user", { p_booking: str(f, "id") });
  back(to, error, "bloqueado");
}

export async function unblockUser(f: FormData) {
  const { supabase, user } = await requireMember("/conta/seguranca");
  await supabase.from("user_blocks").delete().eq("blocker_id", user.id).eq("blocked_id", str(f, "blocked_id"));
  redirect("/conta/seguranca?ok=1");
}

export async function addEmergencyContact(f: FormData) {
  const { supabase, user } = await requireMember("/conta/seguranca");
  const phone = normalizeBrPhone(str(f, "phone")), name = str(f, "name").trim().slice(0, 60);
  if (!phone || name.length < 2) redirect("/conta/seguranca?erro=ec_phone_e164");
  const { error } = await supabase.from("emergency_contacts").insert({ user_id: user.id, name, phone });
  back("/conta/seguranca", error);
}

export async function removeEmergencyContact(f: FormData) {
  const { supabase } = await requireMember("/conta/seguranca");
  await supabase.from("emergency_contacts").delete().eq("id", str(f, "id"));
  redirect("/conta/seguranca?ok=1");
}

/** Admin: decide pagamento em revisão (falta, viagem não encerrada). */
export async function resolvePayment(f: FormData) {
  const { supabase } = await requireAdmin();
  const action = str(f, "action") === "refund" ? "refund" : "release";
  const { error } = await supabase.rpc("admin_resolve_payment", { p_payment: str(f, "id"), p_action: action, p_note: str(f, "note").trim().slice(0, 300) || null });
  if (!error) {
    if (action === "refund") {
      const { data: p } = await createAdminClient().from("payments").select("booking_id").eq("id", str(f, "id")).maybeSingle();
      if (p) await processPendingRefunds(p.booking_id).catch(() => {});
    } else await processPayouts().catch(() => {});
  }
  back("/admin/pagamentos", error);
}
