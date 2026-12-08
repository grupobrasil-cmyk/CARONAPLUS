import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { formatBRL, parseBRLToCents } from "@/lib/domain/money";
import { routeLabel } from "@/lib/domain/routes";
import { localDate } from "@/lib/domain/datetime";
import { nowMs } from "@/lib/domain/clock";
import { Flash } from "@/components/Flash";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";

export const metadata = { title: "Admin · Custos" };
export const dynamic = "force-dynamic";

const KINDS: Record<string, string> = { gateway: "Provedor de pagamento", sms: "SMS / login", email: "E-mail", hospedagem: "Hospedagem / servidor", outro: "Outro" };
const ERROS: Record<string, string> = { valor: "Informe um valor maior que zero (ex.: 12,50).", data: "Data inválida.", falha: "Não foi possível salvar." };

async function addCost(f: FormData) {
  "use server";
  const { supabase } = await requireAdmin();
  const cents = parseBRLToCents(String(f.get("amount") ?? ""));
  if (!cents || cents <= 0) redirect("/admin/custos?erro=valor");
  const on = String(f.get("on") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) redirect("/admin/custos?erro=data");
  const route = String(f.get("route_id") ?? "");
  const { error } = await supabase.rpc("admin_add_cost", {
    p_route: route || null, p_kind: String(f.get("kind")), p_amount: cents, p_on: on, p_note: String(f.get("note") ?? "").slice(0, 200),
  });
  redirect(error ? "/admin/custos?erro=falha" : "/admin/custos?ok=1");
}

async function deleteCost(f: FormData) {
  "use server";
  const { supabase } = await requireAdmin();
  await supabase.rpc("admin_delete_cost", { p_id: String(f.get("id")) });
  redirect("/admin/custos?ok=1");
}

export default async function CustosPage({ searchParams }: PageProps<"/admin/custos">) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const [{ data: routes }, { data: items }] = await Promise.all([
    supabase.from("routes").select("id, origin, destination").order("origin"),
    supabase.from("cost_entries").select("id, route_id, kind, amount_cents, occurred_on, note, is_demo").order("occurred_on", { ascending: false }).limit(100),
  ]);
  const label = new Map((routes ?? []).map((r) => [r.id, routeLabel(r)]));
  const today = localDate(new Date(nowMs()).toISOString());
  return (
    <div className="space-y-5">
      <Flash ok={sp.ok ? "Salvo." : undefined} error={typeof sp.erro === "string" ? ERROS[sp.erro] ?? ERROS.falha : undefined} />
      <h1 className="text-2xl font-bold">Custos variáveis</h1>
      <p className="text-sm text-muted">Lançamento manual (nada é importado do provedor ainda). Entram nas métricas por sentido; sem sentido = custo geral.</p>
      <form action={addCost} className="card grid gap-3">
        <label htmlFor="route_id" className="text-sm font-medium">Sentido</label>
        <select id="route_id" name="route_id" className="input"><option value="">Geral (todos)</option>{(routes ?? []).map((r) => <option key={r.id} value={r.id}>{routeLabel(r)}</option>)}</select>
        <label htmlFor="kind" className="text-sm font-medium">Tipo</label>
        <select id="kind" name="kind" className="input">{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <div className="grid grid-cols-2 gap-3">
          <div><label htmlFor="amount" className="text-sm font-medium">Valor (R$)</label><input id="amount" name="amount" inputMode="decimal" className="input" required /></div>
          <div><label htmlFor="on" className="text-sm font-medium">Data</label><input id="on" name="on" type="date" defaultValue={today} className="input" required /></div>
        </div>
        <label htmlFor="note" className="text-sm font-medium">Observação (opcional)</label>
        <input id="note" name="note" maxLength={200} className="input" />
        <button className="btn btn-primary">Lançar custo</button>
      </form>
      <ul className="space-y-2">
        {(items ?? []).map((c) => (
          <li key={c.id} className="card flex items-center justify-between gap-3 text-sm">
            <div>
              <p className="font-semibold">{formatBRL(c.amount_cents)} · {KINDS[c.kind] ?? c.kind}{c.is_demo && <span className="ml-2 rounded-full bg-warn-soft px-2 py-0.5 text-xs text-warn-fg">Demonstração</span>}</p>
              <p className="text-muted">{c.occurred_on.split("-").reverse().join("/")} · {c.route_id ? label.get(c.route_id) : "Geral"}{c.note ? ` · ${c.note}` : ""}</p>
            </div>
            {!c.is_demo && <form action={deleteCost}><input type="hidden" name="id" value={c.id} /><ConfirmSubmit message="Remover este lançamento?" className="btn !min-h-10 text-sm">Remover</ConfirmSubmit></form>}
          </li>
        ))}
      </ul>
      {(items ?? []).length === 0 && <p className="text-sm text-muted">Nenhum custo lançado.</p>}
    </div>
  );
}
