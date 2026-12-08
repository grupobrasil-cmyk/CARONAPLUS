import { NextResponse } from "next/server";
import { getPaymentProvider } from "@/lib/payments";
import { UnauthorizedWebhook } from "@/lib/payments/provider";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Webhook do provedor Pix. Autentica pelo token; confirmação é idempotente no banco. */
export async function POST(request: Request) {
  const raw = await request.text();
  let event;
  try {
    event = getPaymentProvider().parseWebhook(request.headers, raw);
  } catch (e) {
    if (e instanceof UnauthorizedWebhook) return new NextResponse("unauthorized", { status: 401 });
    return new NextResponse("bad request", { status: 400 });
  }
  if (event.type === "paid") {
    const { error } = await createAdminClient().rpc("confirm_payment", { p_ref: event.providerRef });
    if (error && !error.message.includes("payment_not_found")) return new NextResponse("error", { status: 500 }); // provedor reenvia
  }
  return NextResponse.json({ ok: true });
}
