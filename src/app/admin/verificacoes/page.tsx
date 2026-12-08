import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { Flash } from "@/components/Flash";

export const metadata = { title: "Admin · Verificações" };

async function review(formData: FormData) {
  "use server";
  const { supabase } = await requireAdmin();
  const id = String(formData.get("id"));
  const status = String(formData.get("status"));
  const note = String(formData.get("note") ?? "").trim() || null;
  if (status === "rejected" && !note) redirect("/admin/verificacoes?erro=motivo");
  const { error } = await supabase.rpc("admin_review_verification", { p_id: id, p_status: status, p_note: note });
  redirect(error ? "/admin/verificacoes?erro=falha" : "/admin/verificacoes?ok=1");
}

const KIND: Record<string, string> = { identity: "Identidade", cnh: "CNH", vehicle: "Veículo", transport_auth: "Autorização de transporte" };
const ERROS: Record<string, string> = { motivo: "Informe o motivo da recusa.", falha: "Não foi possível registrar a decisão." };

export default async function AdminVerificacoes({ searchParams }: PageProps<"/admin/verificacoes">) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from("verifications")
    .select("id, kind, status, document_paths, user_id, created_at, updated_at, review_note, profile:profiles!verifications_user_id_fkey(full_name, phone, gender), vehicle:vehicles(brand, model, color, plate, year)")
    .order("status", { ascending: true })
    .order("updated_at", { ascending: true })
    .limit(100);
  const pending = (data ?? []).filter((v) => v.status === "pending");
  const done = (data ?? []).filter((v) => v.status !== "pending");

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Verificações</h1>
      <Flash ok={sp.ok ? "Decisão registrada." : undefined} error={typeof sp.erro === "string" ? ERROS[sp.erro] : undefined} />
      <h2 className="font-semibold">Pendentes ({pending.length})</h2>
      {pending.length === 0 && <p className="text-sm text-muted">Nada na fila.</p>}
      {pending.map((v) => {
        const profile = Array.isArray(v.profile) ? v.profile[0] : v.profile;
        const vehicle = Array.isArray(v.vehicle) ? v.vehicle[0] : v.vehicle;
        return (
          <article key={v.id} className="card space-y-3">
            <header>
              <p className="font-semibold">{KIND[v.kind]} · {profile?.full_name ?? "(sem nome)"}</p>
              <p className="text-sm text-muted">Celular {profile?.phone ?? "—"} · gênero {profile?.gender}</p>
              {vehicle && <p className="text-sm text-muted">{vehicle.brand} {vehicle.model} {vehicle.color} {vehicle.year} · placa {vehicle.plate}</p>}
            </header>
            <ul className="flex flex-wrap gap-2">
              {v.document_paths.map((p: string, i: number) => (
                <li key={p}>
                  <a className="btn !min-h-10 text-sm" target="_blank" rel="noopener noreferrer"
                    href={`/admin/documento?u=${v.user_id}&p=${encodeURIComponent(p)}`}>Abrir documento {i + 1}</a>
                </li>
              ))}
            </ul>
            <form action={review} className="space-y-2">
              <input type="hidden" name="id" value={v.id} />
              <label htmlFor={`n-${v.id}`} className="text-sm font-medium">Observação (obrigatória se recusar)</label>
              <input id={`n-${v.id}`} name="note" className="input" />
              <div className="grid grid-cols-2 gap-2">
                <button name="status" value="rejected" className="btn">Recusar</button>
                <button name="status" value="verified" className="btn btn-primary">Aprovar</button>
              </div>
            </form>
          </article>
        );
      })}
      <h2 className="pt-2 font-semibold">Decididas recentemente</h2>
      <ul className="space-y-2">
        {done.map((v) => {
          const profile = Array.isArray(v.profile) ? v.profile[0] : v.profile;
          return (
            <li key={v.id} className="card flex items-center justify-between gap-2 text-sm">
              <span>{KIND[v.kind]} · {profile?.full_name ?? "—"}</span>
              <span className="flex items-center gap-2">
                <span className="text-muted">{v.status}</span>
                {v.status === "verified" && (
                  <form action={review}><input type="hidden" name="id" value={v.id} /><input type="hidden" name="note" value="Revogado pela administração" />
                    <button name="status" value="revoked" className="btn !min-h-9 text-xs">Revogar</button></form>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
