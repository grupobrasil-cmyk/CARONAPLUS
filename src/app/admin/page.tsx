import Link from "next/link";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "Admin" };

export default async function AdminHome() {
  const { supabase } = await requireAdmin();
  const [pend, reps, routes] = await Promise.all([
    supabase.from("verifications").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("reports").select("id", { count: "exact", head: true }).in("status", ["open", "reviewing"]),
    supabase.from("routes").select("id", { count: "exact", head: true }).eq("active", true),
  ]);
  const cards = [
    { href: "/admin/verificacoes", n: pend.count ?? 0, label: "verificações pendentes" },
    { href: "/admin/denuncias", n: reps.count ?? 0, label: "denúncias abertas" },
    { href: "/admin/rotas", n: routes.count ?? 0, label: "sentidos ativos (de 4)" },
  ];
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Painel administrativo</h1>
      <div className="grid gap-3">
        {cards.map((c) => (
          <Link key={c.href} href={c.href} className="card block">
            <span className="text-3xl font-bold">{c.n}</span>
            <span className="ml-2 text-muted">{c.label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
