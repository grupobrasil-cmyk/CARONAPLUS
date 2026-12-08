import { requireAdmin } from "@/lib/auth";
import { formatBRL } from "@/lib/domain/money";
import { tripErrorMessage } from "@/lib/domain/trip-errors";
import { Flash } from "@/components/Flash";
import { resolvePayment } from "@/lib/trips/actions";

export const metadata = { title: "Admin · Pagamentos" };

const REASON: Record<string, string> = { no_show: "Passageiro marcado como falta pelo motorista", trip_not_closed: "Viagem não foi encerrada em 24 h" };

export default async function AdminPagamentos({ searchParams }: PageProps<"/admin/pagamentos">) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from("payments")
    .select("id, amount_cents, fee_cents, review_reason, created_at, booking:bookings(id, seats, trip:trips(departs_at, route:routes(origin, destination)))")
    .eq("needs_review", true).order("created_at");
  const { data: payouts } = await supabase.from("payments").select("id, payout_cents, payout_status, released_at").in("payout_status", ["pending", "processing", "failed"]).order("released_at");
  const one = <T,>(x: T | T[] | null) => (Array.isArray(x) ? x[0] : x);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">Pagamentos para revisar</h1>
      <p className="text-sm text-muted">Valores retidos que não foram liberados automaticamente. Decida: liberar ao motorista ou devolver ao passageiro. Tudo fica na auditoria.</p>
      <Flash ok={sp.ok ? "Decisão registrada." : undefined} error={typeof sp.erro === "string" ? tripErrorMessage(sp.erro) : undefined} />
      {(data ?? []).length === 0 && <p className="card text-sm text-muted">Nada para revisar.</p>}
      {(data ?? []).map((p) => {
        const b = one(p.booking), t = one(b?.trip), r = one(t?.route);
        return (
          <article key={p.id} className="card space-y-3 text-sm">
            <p className="font-semibold">{r?.origin} → {r?.destination} · {formatBRL(p.amount_cents)}</p>
            <p className="text-muted">{REASON[p.review_reason ?? ""] ?? p.review_reason}</p>
            <form action={resolvePayment} className="space-y-2"><input type="hidden" name="id" value={p.id} />
              <input name="note" className="input" placeholder="Observação (opcional)" aria-label="Observação" />
              <div className="grid grid-cols-2 gap-2">
                <button name="action" value="refund" className="btn">Devolver ao passageiro</button>
                <button name="action" value="release" className="btn btn-primary">Liberar ao motorista</button>
              </div>
            </form>
          </article>
        );
      })}
      <h2 className="pt-2 text-lg font-bold">Repasses ao motorista em aberto ({(payouts ?? []).length})</h2>
      {(payouts ?? []).map((p) => <p key={p.id} className="card text-sm">{formatBRL(p.payout_cents ?? 0)} · {p.payout_status}{p.payout_status === "pending" ? " (aguardando chave Pix do motorista ou o próximo ciclo)" : p.payout_status === "processing" ? " (conferir no provedor antes de reprocessar)" : ""}</p>)}
    </div>
  );
}
