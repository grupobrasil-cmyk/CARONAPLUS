"use server";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { tripErrorKey, tripErrorMessage } from "@/lib/domain/trip-errors";
import { routineSchema } from "@/lib/domain/routine";
import { parseCopyRows } from "@/lib/domain/copy";
import { isUuid } from "@/lib/trips";

const str = (f: FormData, k: string) => String(f.get(k) ?? "");
const go = (to: string, error?: { message: string } | null | string, ok = "1") =>
  redirect(`${to}${error ? `?erro=${typeof error === "string" ? error : tripErrorKey(error.message)}` : `?ok=${ok}`}`);

/** Rotina: só preferência de busca. Não cria reserva, cobrança nem garantia de vaga. */
export async function saveRoutine(f: FormData) {
  const { supabase, user } = await requireMember("/conta/rotina");
  const parsed = routineSchema.safeParse({
    route_id: str(f, "route_id"), weekdays: f.getAll("weekdays").map(String), time_from: str(f, "time_from"), time_to: str(f, "time_to"),
    meeting_points: str(f, "meeting_points"), return_preference: str(f, "return_preference") || "none",
  });
  if (!parsed.success) go("/conta/rotina", "invalid_input");
  else {
    const { error } = await supabase.from("routines").insert({ user_id: user.id, ...parsed.data });
    go("/conta/rotina", error);
  }
}

export async function deleteRoutine(f: FormData) {
  const { supabase } = await requireMember("/conta/rotina");
  await supabase.from("routines").delete().eq("id", str(f, "id"));
  go("/conta/rotina", null, "removida");
}

/** Interesse: aviso de que a pessoa procura carona. NÃO é reserva; nome e telefone nunca ficam públicos. */
export async function addInterest(f: FormData) {
  const back = str(f, "back").startsWith("/caronas") ? str(f, "back") : "/caronas";
  const { supabase, user } = await requireMember(back);
  const route = str(f, "route_id"), date = str(f, "date");
  if (!isUuid(route) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return go("/conta/interesses", "invalid_input");
  const from = /^\d{2}:\d{2}$/.test(str(f, "time_from")) ? str(f, "time_from") : null;
  const to = /^\d{2}:\d{2}$/.test(str(f, "time_to")) ? str(f, "time_to") : null;
  const { error } = await supabase.from("interests").insert({ user_id: user.id, route_id: route, desired_date: date, time_from: from, time_to: to });
  go("/conta/interesses", error, "registrado");
}

export async function deleteInterest(f: FormData) {
  const { supabase } = await requireMember("/conta/interesses");
  await supabase.from("interests").delete().eq("id", str(f, "id"));
  go("/conta/interesses", null, "removido");
}

/** Lista de espera: a vaga NUNCA é confirmada aqui; só pelo fluxo normal de solicitação. */
export async function joinWaitlist(f: FormData) {
  const trip = str(f, "trip_id");
  if (!isUuid(trip)) redirect("/caronas");
  const { supabase } = await requireMember(`/v/${trip}`);
  const { error } = await supabase.rpc("join_waitlist", { p_trip: trip });
  if (error) redirect(`/v/${trip}?erro=${error.message.includes("duplicate") ? "already_booked" : tripErrorKey(error.message)}`);
  redirect(`/v/${trip}?ok=espera`);
}

export async function leaveWaitlist(f: FormData) {
  const trip = str(f, "trip_id");
  if (!isUuid(trip)) redirect("/caronas");
  const { supabase } = await requireMember(`/v/${trip}`);
  await supabase.rpc("leave_waitlist", { p_trip: trip });
  redirect(`/v/${trip}?ok=saiu`);
}

export type CopyState = { error?: string };

/** Copiar viagem: o motorista revisa e confirma cada data; cada cópia é uma viagem independente (tudo ou nada). */
export async function copyTrip(_prev: CopyState, f: FormData): Promise<CopyState> {
  const source = str(f, "source");
  if (!isUuid(source)) return { error: "Viagem inválida." };
  const { supabase } = await requireMember(`/conta/viagens/${source}/copiar`);
  if (str(f, "confirm") !== "on") return { error: "Confirme que revisou datas, horários, vagas e valores." };
  const whens = f.getAll("when").map(String), seats = f.getAll("seats").map(String), prices = f.getAll("price").map(String);
  const parsed = parseCopyRows(whens.map((w, i) => ({ when: w, seats: seats[i] ?? "", price: prices[i] ?? "" })));
  if ("error" in parsed) return { error: parsed.error };
  const { error } = await supabase.rpc("copy_trip", { p_source: source, p_items: parsed.items });
  if (error) {
    const key = tripErrorKey(error.message);
    return { error: key === "generic" ? "Não foi possível criar as cópias. Nada foi publicado." : `${tripErrorMessage(key)} Nada foi publicado.` };
  }
  redirect("/conta/viagens?ok=copiadas");
}

export async function markNotificationsRead() {
  const { supabase, user } = await requireMember("/conta/avisos");
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
  redirect("/conta/avisos");
}
