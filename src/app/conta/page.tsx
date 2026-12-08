import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { VerifiedBadge } from "@/components/VerifiedBadge";

export const metadata = { title: "Minha conta" };

async function signOut() {
  "use server";
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

const KINDS = [
  { kind: "identity", label: "Identidade" },
  { kind: "cnh", label: "Habilitação (CNH)" },
  { kind: "vehicle", label: "Veículo" },
] as const;

export default async function ContaPage({ searchParams }: PageProps<"/conta">) {
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/entrar?next=/conta");

  const [{ data: profile }, { data: vers }] = await Promise.all([
    supabase.from("profiles").select("display_name, invite_redeemed_at, banned_at").eq("id", user.id).single(),
    supabase.from("verifications").select("kind, status").eq("user_id", user.id),
  ]);

  if (profile?.banned_at) {
    return <p role="alert" className="card">Sua conta está suspensa. Entre em contato com o suporte.</p>;
  }
  if (!profile?.invite_redeemed_at) redirect("/convite");

  const verified = (k: string) => (vers ?? []).some((v) => v.kind === k && v.status === "verified");

  return (
    <div className="space-y-6 pt-4">
      {sp.convite === "ok" && <p role="status" className="card text-sm">Convite validado. Bem-vindo(a) ao piloto!</p>}
      <h1 className="text-2xl font-bold">Olá{profile?.display_name ? `, ${profile.display_name}` : ""}</h1>

      <section className="card space-y-3" aria-labelledby="verif">
        <h2 id="verif" className="text-lg font-semibold">Verificações</h2>
        <p className="text-sm text-muted">Apenas nossa equipe concede os selos. Identidade verificada é necessária para reservar; motoristas precisam dos três.</p>
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => <VerifiedBadge key={k.kind} label={k.label} verified={verified(k.kind)} />)}
        </div>
      </section>

      <form action={signOut}><button className="btn w-full">Sair</button></form>
    </div>
  );
}
