import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/auth";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { Flash } from "@/components/Flash";

export const metadata = { title: "Minha conta" };

async function signOut() {
  "use server";
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export default async function ContaPage({ searchParams }: PageProps<"/conta">) {
  const sp = await searchParams;
  const { supabase, user, profile } = await requireMember("/conta");
  const { data: vers } = await supabase.from("verifications").select("kind, status, vehicle_id").eq("user_id", user.id);
  const has = (k: string) => (vers ?? []).some((v) => v.kind === k && v.status === "verified");
  const vehicleOk = (vers ?? []).some((v) => v.kind === "vehicle" && v.status === "verified");

  return (
    <div className="space-y-6 pt-4">
      {sp.convite === "ok" && <Flash ok="Convite validado. Bem-vindo(a) ao piloto!" />}
      <h1 className="text-2xl font-bold">Olá{profile.display_name ? `, ${profile.display_name}` : ""}</h1>

      <section className="card space-y-3" aria-labelledby="verif">
        <h2 id="verif" className="text-lg font-semibold">Verificações</h2>
        <p className="text-sm text-muted">Só nossa equipe concede os selos. Identidade verificada é necessária para reservar; motoristas precisam dos três.</p>
        <div className="flex flex-wrap gap-2">
          <VerifiedBadge label="Identidade" verified={has("identity")} />
          <VerifiedBadge label="Habilitação (CNH)" verified={has("cnh")} />
          <VerifiedBadge label="Veículo" verified={vehicleOk} />
        </div>
        <Link href="/conta/verificacoes" className="btn w-full">Enviar / acompanhar verificações</Link>
      </section>

      <nav className="grid gap-3" aria-label="Minha conta">
        <Link href="/conta/perfil" className="btn">Meu perfil</Link>
        <Link href="/conta/veiculos" className="btn">Meus veículos</Link>
        <Link href="/conta/seguranca" className="btn">Segurança e contatos de emergência</Link>
        <Link href="/viagens/nova" className="btn">Oferecer carona</Link>
        <Link href="/conta/viagens" className="btn">Minhas viagens</Link>
        <Link href="/conta/reservas" className="btn">Minhas reservas</Link>
        <Link href="/conta/rotina" className="btn">Minha rotina</Link>
        <Link href="/conta/interesses" className="btn">Meus interesses e lista de espera</Link>
        <Link href="/conta/avisos" className="btn">Avisos</Link>
        <Link href="/caronas" className="btn">Buscar caronas</Link>
        {profile.role === "admin" && <Link href="/admin" className="btn btn-primary">Painel administrativo</Link>}
      </nav>

      <form action={signOut}><button className="btn w-full">Sair</button></form>
    </div>
  );
}
