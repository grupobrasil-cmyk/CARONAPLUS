"use server";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { publishTripSchema, tripDbErrorMessage } from "@/lib/domain/trip";

export type PublishState = { error?: string };

export async function publishTrip(_prev: PublishState, formData: FormData): Promise<PublishState> {
  const { supabase, user, profile } = await requireMember("/viagens/nova");
  const parsed = publishTripSchema.safeParse({
    route_id: formData.get("route_id"),
    vehicle_id: formData.get("vehicle_id"),
    departs_local: formData.get("departs_local"),
    seats_total: formData.get("seats_total"),
    price: formData.get("price"),
    meeting_point: formData.get("meeting_point"),
    notes: formData.get("notes") ?? "",
    allow_luggage: formData.get("allow_luggage") === "on",
    allow_pet: formData.get("allow_pet") === "on",
    allow_smoking: formData.get("allow_smoking") === "on",
    women_only: formData.get("women_only") === "on" && profile.gender === "feminino",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const v = parsed.data;
  // As regras que importam (verificação, teto, rota ativa, vagas) são impostas pelo banco; aqui só traduzimos o erro.
  const { error } = await supabase.from("trips").insert({
    driver_id: user.id, route_id: v.route_id, vehicle_id: v.vehicle_id, departs_at: v.departs_local,
    seats_total: v.seats_total, price_cents: v.price, meeting_point: v.meeting_point, notes: v.notes || null,
    allow_luggage: v.allow_luggage, allow_pet: v.allow_pet, allow_smoking: v.allow_smoking, women_only: v.women_only,
    status: "published",
  });
  if (error) return { error: tripDbErrorMessage(error.message) };
  redirect("/conta/viagens?nova=1");
}
