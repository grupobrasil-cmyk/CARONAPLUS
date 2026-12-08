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
  const pix_key = String(formData.get("pix_key") ?? "").trim() || null;
  const pix_key_type = pix_key ? String(formData.get("pix_key_type") ?? "") : null;
  if (pix_key && !["cpf", "cnpj", "email", "phone", "random"].includes(pix_key_type ?? "")) redirect("/conta/perfil?erro=pix");
  const { error } = await supabase.from("profiles").update({ full_name, display_name, phone, gender, pix_key, pix_key_type }).eq("id", user.id);
  redirect(error ? "/conta/perfil?erro=salvar" : "/conta/perfil?ok=1");
}

const ERROS: Record<string, string> = {
  nome: "Informe nome e sobrenome, como no documento.",
  telefone: "Informe um celular válido com DDD.",
  genero: "Opção de gênero inválida.",
  pix: "Tipo de chave Pix inválido.",
  salvar: "Não foi possível salvar. Tente novamente.",
};

export default async function PerfilPage({ searchParams }: PageProps<"/conta/perfil">) {
  const sp = await searchParams;
  const { supabase, user, profile } = await requireMember("/conta/perfil");
  const { data: pixRow } = await supabase.from("profiles").select("pix_key, pix_key_type").eq("id", user.id).single();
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
        <fieldset className="space-y-2 rounded-xl border border-border p-3">
          <legend className="px-1 text-sm font-medium">Chave Pix para receber (motoristas)</legend>
          <select name="pix_key_type" className="input" defaultValue={pixRow?.pix_key_type ?? "cpf"} aria-label="Tipo da chave Pix">
            <option value="cpf">CPF</option><option value="cnpj">CNPJ</option><option value="email">E-mail</option><option value="phone">Celular</option><option value="random">Chave aleatória</option>
          </select>
          <input name="pix_key" className="input" defaultValue={pixRow?.pix_key ?? ""} aria-label="Chave Pix" />
          <p className="text-xs text-muted">Usada só para repassar o valor das viagens que você concluir. Nunca é exibida a outras pessoas.</p>
        </fieldset>
        <button className="btn btn-primary w-full">Salvar</button>
      </form>
    </div>
  );
}
