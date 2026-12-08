import { createClient } from "@/lib/supabase/server";

export type PublicTrip = {
  id: string; route_id: string; origin: string; destination: string; departs_at: string; price_cents: number;
  seats_total: number; seats_available: number; women_only: boolean; allow_luggage: boolean; allow_pet: boolean; allow_smoking: boolean;
  is_demo: boolean; driver_first_name: string | null; driver_identity_verified: boolean; driver_cnh_verified: boolean; vehicle_verified: boolean;
  vehicle_brand: string; vehicle_model: string; vehicle_color: string; driver_rating_avg: number | null; driver_rating_count: number;
  driver_trips_completed: number; driver_member_since: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID.test(s);

export async function fetchPublicTrip(id: string): Promise<PublicTrip | null> {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("public_trips").select("*").eq("id", id).maybeSingle<PublicTrip>();
  return data ?? null;
}
