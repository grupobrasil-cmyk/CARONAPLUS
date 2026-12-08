import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { normalizeInviteCode, looksLikeInviteCode } from "@/lib/domain/invite";

export const metadata = { title: "Convite do piloto" };

async function redeem(formData: FormData) {
  "use server";
  const code = normalizeInviteCode(String(formData.get("code") ?? ""));
  if (!looksLikeInviteCode(code)) redirect("/convite?erro=invalido");
  const supabase = await createClient();
  const { error } = await supabase.rpc("redeem_invite", { p_code: code });
  if (error) redirect("/convite?erro=invalido"); // mensagem genérica: não revela se o código existe
  redirect("/conta?convite=ok");
}

export default async function ConvitePage({ searchParams }: PageProps<"/convite">) {
  const sp = await searchParams;
  const erro = sp.erro === "invalido";
  return (
    <div className="space-y-6 pt-4">
      <h1 className="text-2xl font-bold">Convite do piloto</h1>
      <p className="text-muted">O acesso ao piloto é por convite. Digite o código que você recebeu.</p>
      <form action={redeem} className="card space-y-3">
        <label htmlFor="code" className="block text-sm font-medium">Código do convite</label>
        <input id="code" name="code" className="input font-mono" autoComplete="off" autoCapitalize="none" defaultValue={typeof sp.c === "string" ? sp.c : ""} required />
        <button className="btn btn-primary w-full">Validar convite</button>
        {erro && <p role="alert" className="text-sm font-medium text-danger">Convite inválido, usado ou expirado.</p>}
      </form>
    </div>
  );
}
