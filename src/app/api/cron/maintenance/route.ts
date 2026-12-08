import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { processPendingRefunds } from "@/lib/payments/refunds";
import { safeEqual } from "@/lib/payments/secure-compare";

export const dynamic = "force-dynamic";

/** Agendar a cada ~5 min (Vercel Cron/Supabase). Exige Authorization: Bearer $CRON_SECRET. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!secret || !safeEqual(auth, secret)) return new NextResponse("unauthorized", { status: 401 });
  const { data: expired, error } = await createAdminClient().rpc("expire_stale_bookings");
  if (error) return new NextResponse("error", { status: 500 });
  const refunds = await processPendingRefunds();
  return NextResponse.json({ expired, refunds });
}
