import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { formatBRL, parseBRLToCents } from "@/lib/domain/money";
import { routeLabel } from "@/lib/domain/routes";
import { Flash } from "@/components/Flash";

export const metadata = { title: "Admin · Rotas" };

async function update(formData: FormData) {
  "use server";
  const { supabase } = await requireAdmin();
  const id = String(formData.get("id"));
  const active = formData.get("active") === "on";
  const capEnabled = formData.get("cap_enabled") === "on";
  const raw = String(formData.get("cap") ?? "").trim();
  const capCents = raw ? parseBRLToCents(raw) : null;
  if (raw && capCents === null) redirect("/admin/rotas?erro=valor");
  if (capEnabled && !capCents) redirect("/admin/rotas?erro=teto");
  const { error } = await supabase.from("routes").update({ active, price_cap_enabled: capEnabled, price_cap_cents: capCents }).eq("id", id);
  redirect(error ? "/admin/rotas?erro=falha" : "/admin/rotas?ok=1");
}

const ERROS: Record<string, string> = {
  valor: "Valor do teto inválido.",
  teto: "Para ligar o teto, informe um valor.",
  falha: "Não foi possível salvar.",
};

export default async function AdminRotas({ searchParams }: PageProps<"/admin/rotas">) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const { data: routes } = await supabase.from("routes").select("*").order("origin").order("destination");
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Rotas e sentidos</h1>
      <p className="text-sm text-muted">Cada sentido é ativado separadamente. O teto de preço fica desligado e sem valor até a validação jurídica; quando ligado, bloqueia publicar acima dele.</p>
      <Flash ok={sp.ok ? "Salvo e registrado na auditoria." : undefined} error={typeof sp.erro === "string" ? ERROS[sp.erro] : undefined} />
      {(routes ?? []).map((r) => (
        <form key={r.id} action={update} className="card space-y-3">
          <input type="hidden" name="id" value={r.id} />
          <h2 className="text-lg font-semibold">{routeLabel(r)}</h2>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="active" defaultChecked={r.active} className="size-5" />Sentido ativo</label>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="cap_enabled" defaultChecked={r.price_cap_enabled} className="size-5" />Teto de preço por pessoa ligado</label>
          <div className="space-y-1">
            <label htmlFor={`cap-${r.id}`} className="text-sm font-medium">Valor do teto (R$)</label>
            <input id={`cap-${r.id}`} name="cap" className="input" inputMode="decimal" placeholder="sem valor"
              defaultValue={r.price_cap_cents ? formatBRL(r.price_cap_cents).replace(/[^\d,]/g, "") : ""} />
          </div>
          <button className="btn btn-primary w-full">Salvar</button>
        </form>
      ))}
    </div>
  );
}
