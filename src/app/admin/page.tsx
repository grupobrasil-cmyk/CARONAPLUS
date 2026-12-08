import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { nowMs } from "@/lib/domain/clock";

export const metadata = { title: "Admin" };

export default async function AdminHome() {
  const { supabase } = await requireAdmin();
  const [pend, reps, routes, review, sos] = await Promise.all([
    supabase.from("verifications").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("reports").select("id", { count: "exact", head: true }).in("status", ["open", "reviewing"]),
    supabase.from("routes").select("id", { count: "exact", head: true }).eq("active", true),
    supabase.from("payments").select("id", { count: "exact", head: true }).eq("needs_review", true),
    supabase.from("audit_log").select("id, created_at, entity_id, details").eq("action", "sos.triggered").gte("created_at", new Date(nowMs() - 24 * 3600_000).toISOString()).order("created_at", { ascending: false }).limit(20),
  ]);
  const cards = [
    { href: "/admin/verificacoes", n: pend.count ?? 0, label: "verificações pendentes" },
    { href: "/admin/denuncias", n: reps.count ?? 0, label: "denúncias abertas" },
    { href: "/admin/pagamentos", n: review.count ?? 0, label: "pagamentos para revisar" },
    { href: "/admin/rotas", n: routes.count ?? 0, label: "sentidos ativos (de 4)" },
    { href: "/admin/metricas", n: null, label: "Métricas por sentido" },
  ];
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Painel administrativo</h1>
      <div className="grid gap-3">
        {cards.map((c) => (
          <Link key={c.href} href={c.href} className="card block">
            {c.n !== null && <span className="text-3xl font-bold">{c.n}</span>}
            <span className="ml-2 text-muted">{c.label}</span>
          </Link>
        ))}
      </div>
      <section aria-labelledby="sos" className="space-y-2">
        <h2 id="sos" className="text-lg font-bold">SOS nas últimas 24 h ({(sos.data ?? []).length})</h2>
        {(sos.data ?? []).length === 0 && <p className="text-sm text-muted">Nenhum acionamento.</p>}
        {(sos.data ?? []).map((a) => {
          const d = a.details as { role?: string; lat?: number | null; lng?: number | null };
          return (
            <p key={a.id} className="card text-sm">
              {new Date(a.created_at).toLocaleString("pt-BR", { timeZone: "America/Araguaina" })} · {d.role === "driver" ? "motorista" : "passageiro"} · viagem {String(a.entity_id).slice(0, 8)}
              {d.lat != null && d.lng != null && <> · <a className="underline" href={`https://www.openstreetmap.org/?mlat=${d.lat}&mlon=${d.lng}#map=17/${d.lat}/${d.lng}`} target="_blank" rel="noopener noreferrer">localização</a></>}
            </p>
          );
        })}
      </section>
    </div>
  );
}
