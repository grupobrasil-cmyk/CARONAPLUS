import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPaymentProvider } from "./index";

/** Executa no provedor as devoluções pendentes (refund_due_cents > 0). Idempotente e tolerante a falhas: o que falhar fica para a próxima rodada. */
export async function processPendingRefunds(onlyBookingId?: string): Promise<{ done: number; failed: number }> {
  const admin = createAdminClient();
  const provider = getPaymentProvider();
  let q = admin.from("payments").select("id, provider_ref, refund_due_cents, booking_id").gt("refund_due_cents", 0).not("provider_ref", "is", null).limit(50);
  if (onlyBookingId) q = q.eq("booking_id", onlyBookingId);
  const { data } = await q;
  let done = 0, failed = 0;
  for (const p of data ?? []) {
    try {
      await provider.refund({ providerRef: p.provider_ref as string, amountCents: p.refund_due_cents });
      const { error } = await admin.rpc("mark_refunded", { p_payment: p.id, p_cents: p.refund_due_cents });
      if (error) throw new Error(error.message);
      done++;
    } catch (e) {
      failed++;
      console.error("refund_failed", p.id, e instanceof Error ? e.message : e);
    }
  }
  return { done, failed };
}
