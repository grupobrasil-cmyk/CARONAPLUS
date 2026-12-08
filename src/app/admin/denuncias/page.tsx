import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { Flash } from "@/components/Flash";

export const metadata = { title: "Admin · Denúncias" };

async function resolve(formData: FormData) {
  "use server";
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc("admin_resolve_report", { p_id: String(formData.get("id")), p_status: String(formData.get("status")) });
  redirect(error ? "/admin/denuncias?erro=1" : "/admin/denuncias?ok=1");
}

async function ban(formData: FormData) {
  "use server";
  const { supabase } = await requireAdmin();
  const banned = formData.get("banned") === "1";
  const reason = String(formData.get("reason") ?? "").trim() || null;
  const { error } = await supabase.rpc("admin_set_ban", { p_user: String(formData.get("user")), p_banned: banned, p_reason: reason });
  redirect(error ? "/admin/denuncias?erro=1" : "/admin/denuncias?ok=1");
}

export default async function AdminDenuncias({ searchParams }: PageProps<"/admin/denuncias">) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const { data: reports } = await supabase
    .from("reports")
    .select("id, reason, details, status, created_at, reported_id, reporter:profiles!reports_reporter_id_fkey(full_name), reported:profiles!reports_reported_id_fkey(full_name, banned_at)")
    .order("created_at", { ascending: false })
    .limit(100);
  const one = <T,>(x: T | T[] | null) => (Array.isArray(x) ? x[0] : x);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Denúncias</h1>
      <Flash ok={sp.ok ? "Registrado." : undefined} error={sp.erro ? "Não foi possível concluir a ação." : undefined} />
      {(reports ?? []).length === 0 && <p className="text-sm text-muted">Nenhuma denúncia.</p>}
      {(reports ?? []).map((r) => {
        const reporter = one(r.reporter), reported = one(r.reported);
        return (
          <article key={r.id} className="card space-y-3 text-sm">
            <p className="font-semibold">{reported?.full_name ?? "—"} <span className="font-normal text-muted">denunciado(a) por {reporter?.full_name ?? "—"} · {r.status}</span></p>
            <p><strong>Motivo:</strong> {r.reason}</p>
            {r.details && <p className="text-muted">{r.details}</p>}
            <form action={resolve} className="grid grid-cols-3 gap-2"><input type="hidden" name="id" value={r.id} />
              <button name="status" value="reviewing" className="btn !min-h-10 text-xs">Em análise</button>
              <button name="status" value="dismissed" className="btn !min-h-10 text-xs">Arquivar</button>
              <button name="status" value="resolved" className="btn !min-h-10 text-xs">Resolvida</button>
            </form>
            <form action={ban} className="flex gap-2"><input type="hidden" name="user" value={r.reported_id} />
              <input type="hidden" name="banned" value={reported?.banned_at ? "0" : "1"} />
              {!reported?.banned_at && <input name="reason" className="input" placeholder="Motivo do banimento" aria-label="Motivo do banimento" />}
              <button className="btn !min-h-12 whitespace-nowrap">{reported?.banned_at ? "Remover banimento" : "Banir"}</button>
            </form>
          </article>
        );
      })}
    </div>
  );
}
