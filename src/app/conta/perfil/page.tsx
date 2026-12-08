import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { normalizeBrPhone, formatBrPhone } from "@/lib/domain/phone";
import { Flash } from "@/components/Flash";

export const metadata = { title: "Meu perfil" };

async function save(formData: FormData) {
  "use server";
  const { supabase, user } = await requireMember("/conta/perfil");
  const full_name = String(formData.get("full_name") ?? "").trim().replace(/\s+/g, " ");
  const gender = String(formData.get("gender") ?? "nao_informado");
  const phone = normalizeBrPhone(String(formData.get("phone") ?? ""));
  if (full_name.length < 5 || !full_name.includes(" ")) redirect("/conta/perfil?erro=nome");
  if (!phone) redirect("/conta/perfil?erro=telefone");
  if (!["feminino", "masculino", "outro", "nao_informado"].includes(gender)) redirect("/conta/perfil?erro=genero");
  const display_name = full_name.split(" ")[0]; // só o primeiro nome é público
  const { error } = await supabase.from("profiles").update({ full_name, display_name, phone, gender }).eq("id", user.id);
  redirect(error ? "/conta/perfil?erro=salvar" : "/conta/perfil?ok=1");
}

const ERROS: Record<string, string> = {
  nome: "Informe nome e sobrenome, como no documento.",
  telefone: "Informe um celular válido com DDD.",
  genero: "Opção de gênero inválida.",
  salvar: "Não foi possível salvar. Tente novamente.",
};

export default async function PerfilPage({ searchParams }: PageProps<"/conta/perfil">) {
  const sp = await searchParams;
  const { profile } = await requireMember("/conta/perfil");
  return (
    <div className="space-y-6 pt-4">
      <h1 className="text-2xl font-bold">Meu perfil</h1>
      <Flash ok={sp.ok ? "Perfil salvo." : undefined} error={typeof sp.erro === "string" ? ERROS[sp.erro] : undefined} />
      <form action={save} className="card space-y-4">
        <div className="space-y-1">
          <label htmlFor="full_name" className="text-sm font-medium">Nome completo (como no documento)</label>
          <input id="full_name" name="full_name" className="input" defaultValue={profile.full_name ?? ""} required autoComplete="name" />
          <p className="text-xs text-muted">Só o primeiro nome aparece para outras pessoas.</p>
        </div>
        <div className="space-y-1">
          <label htmlFor="phone" className="text-sm font-medium">Celular</label>
          <input id="phone" name="phone" className="input" inputMode="tel" defaultValue={profile.phone ? formatBrPhone(profile.phone) : ""} required />
          <p className="text-xs text-muted">Nunca é exibido publicamente.</p>
        </div>
        <div className="space-y-1">
          <label htmlFor="gender" className="text-sm font-medium">Gênero</label>
          <select id="gender" name="gender" className="input" defaultValue={profile.gender}>
            <option value="nao_informado">Prefiro não informar</option>
            <option value="feminino">Feminino</option>
            <option value="masculino">Masculino</option>
            <option value="outro">Outro</option>
          </select>
          <p className="text-xs text-muted">Usado no filtro &ldquo;só mulheres&rdquo;.</p>
        </div>
        <button className="btn btn-primary w-full">Salvar</button>
      </form>
    </div>
  );
}
