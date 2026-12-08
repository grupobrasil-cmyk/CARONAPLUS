import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { processPendingRefunds } from "@/lib/payments/refunds";
import { processPayouts } from "@/lib/payments/payouts";
import { safeEqual } from "@/lib/payments/secure-compare";

export const dynamic = "force-dynamic";

/** Agendar a cada ~5 min (Vercel Cron/Supabase). Exige Authorization: Bearer $CRON_SECRET. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!secret || !safeEqual(auth, secret)) return new NextResponse("unauthorized", { status: 401 });
  const admin = createAdminClient();
  const { data: expired, error } = await admin.rpc("expire_stale_bookings");
  if (error) return new NextResponse("error", { status: 500 });
  const { data: flagged } = await admin.rpc("flag_stale_trips");
  const { data: purged } = await admin.rpc("purge_old_tracking");
  const refunds = await processPendingRefunds();
  const payouts = await processPayouts();
  return NextResponse.json({ expired, flagged, purged, refunds, payouts });
}
