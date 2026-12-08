import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { Flash } from "@/components/Flash";

export const metadata = { title: "Admin · Convites" };

async function create(formData: FormData) {
  "use server";
  const { supabase } = await requireAdmin();
  const note = String(formData.get("note") ?? "").trim() || null;
  const days = Number(formData.get("days") ?? 0);
  const expires = days > 0 ? new Date(Date.now() + days * 86400_000).toISOString() : null;
  const { error } = await supabase.rpc("admin_create_invite", { p_note: note, p_expires_at: expires });
  redirect(error ? "/admin/convites?erro=1" : "/admin/convites?ok=1");
}

export default async function AdminConvites({ searchParams }: PageProps<"/admin/convites">) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const { data: invites } = await supabase
    .from("invites")
    .select("id, code, note, used_at, expires_at, created_at, used_by_profile:profiles!invites_used_by_fkey(full_name)")
    .order("created_at", { ascending: false })
    .limit(100);
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Convites do piloto</h1>
      <Flash ok={sp.ok ? "Convite criado." : undefined} error={sp.erro ? "Não foi possível criar o convite." : undefined} />
      <form action={create} className="card grid gap-3">
        <label htmlFor="note" className="text-sm font-medium">Para quem é (anotação interna)</label>
        <input id="note" name="note" className="input" placeholder="ex.: Maria, motorista de Itacajá" />
        <label htmlFor="days" className="text-sm font-medium">Validade em dias (0 = sem prazo)</label>
        <input id="days" name="days" className="input" inputMode="numeric" defaultValue={14} />
        <button className="btn btn-primary">Gerar convite</button>
      </form>
      <ul className="space-y-2">
        {(invites ?? []).map((i) => {
          const usedBy = Array.isArray(i.used_by_profile) ? i.used_by_profile[0] : i.used_by_profile;
          return (
            <li key={i.id} className="card space-y-1 text-sm">
              <p><span className="font-mono text-base font-semibold">{i.code}</span> {i.note && <span className="text-muted">· {i.note}</span>}</p>
              {i.used_at ? <p className="text-muted">Usado por {usedBy?.full_name ?? "—"} em {new Date(i.used_at).toLocaleDateString("pt-BR")}</p>
                : <p className="break-all text-muted">Link: {site}/convite?c={i.code}{i.expires_at ? ` · expira ${new Date(i.expires_at).toLocaleDateString("pt-BR")}` : ""}</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
