import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type SessionProfile = {
  id: string;
  role: "user" | "admin";
  full_name: string | null;
  display_name: string | null;
  phone: string | null;
  gender: string;
  invite_redeemed_at: string | null;
  banned_at: string | null;
};

/** Exige login + convite resgatado + não banido. Redireciona caso contrário. */
export async function requireMember(next = "/conta") {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent(next)}`);
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, full_name, display_name, phone, gender, invite_redeemed_at, banned_at")
    .eq("id", user.id)
    .single<SessionProfile>();
  if (!profile || profile.banned_at) redirect("/");
  if (!profile.invite_redeemed_at) redirect(`/convite?next=${encodeURIComponent(next)}`);
  return { supabase, user, profile };
}

/** Exige papel admin (a RLS também impõe; isto é só UX e defesa em profundidade). */
export async function requireAdmin() {
  const ctx = await requireMember("/admin");
  if (ctx.profile.role !== "admin") redirect("/conta");
  return ctx;
}
