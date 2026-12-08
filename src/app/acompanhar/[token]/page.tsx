import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { Live, type ShareView } from "./Live";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Acompanhar viagem", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function AcompanharPage({ params }: PageProps<"/acompanhar/[token]">) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = /^[0-9a-f]{20,80}$/.test(token) ? await supabase.rpc("trip_share_view", { p_token: token }) : { data: null };
  return <Live token={token} initial={(data as ShareView | null) ?? null} />;
}
