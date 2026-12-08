import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPaymentProvider } from "./index";

type Row = { id: string; payout_cents: number; bookings: { trips: { driver: { pix_key: string | null; pix_key_type: "cpf" | "cnpj" | "email" | "phone" | "random" | null } | null } | null } | null };

/**
 * Repassa ao motorista os pagamentos liberados. Duas fases (claim → transfer → mark) para não pagar em dobro.
 * Sem chave Pix cadastrada, o repasse espera. Se travar em "processing", reconciliar manualmente (ver docs).
 */
export async function processPayouts(): Promise<{ paid: number; waiting: number; failed: number }> {
  const admin = createAdminClient();
  const provider = getPaymentProvider();
  const { data } = await admin
    .from("payments")
    .select("id, payout_cents, bookings!inner(trips!inner(driver:profiles!trips_driver_id_fkey(pix_key, pix_key_type)))")
    .in("payout_status", ["pending", "failed"]).gt("payout_cents", 0).eq("needs_review", false).limit(50)
    .returns<Row[]>();
  let paid = 0, waiting = 0, failed = 0;
  for (const p of data ?? []) {
    const d = p.bookings?.trips?.driver;
    if (!d?.pix_key || !d.pix_key_type) { waiting++; continue; }
    const { data: claimed } = await admin.rpc("claim_payout", { p_payment: p.id });
    if (!claimed) continue;
    try {
      const { transferRef } = await provider.transfer({ pixKey: d.pix_key, pixKeyType: d.pix_key_type, amountCents: p.payout_cents, reference: p.id });
      await admin.rpc("mark_payout", { p_payment: p.id, p_ref: transferRef, p_ok: true });
      paid++;
    } catch (e) {
      failed++;
      await admin.rpc("mark_payout", { p_payment: p.id, p_ref: null, p_ok: false });
      console.error("payout_failed", p.id, e instanceof Error ? e.message : e);
    }
  }
  return { paid, waiting, failed };
}
