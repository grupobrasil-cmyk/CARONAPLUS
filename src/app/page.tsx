import Link from "next/link";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { routeLabel, type RouteRow } from "@/lib/domain/routes";
import { HomeChoice } from "@/components/HomeChoice";
import { CaronaIlustracao, EscudoVerificado } from "@/components/Illustrations";

// Lista de rotas ativas muda pelo admin: nunca pré-renderizar.
export const dynamic = "force-dynamic";

async function loadActiveRoutes(): Promise<RouteRow[] | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("routes").select("id, origin, destination, active").eq("active", true).order("origin");
    return data ?? [];
  } catch {
    return null;
  }
}

export default async function Home() {
  const routes = await loadActiveRoutes();
  return (
    <div className="space-y-6">
      <header className="space-y-2 pt-4">
        <p className="text-sm font-bold text-accent">Pessoas conectadas. Caminhos compartilhados.</p>
        <h1 className="text-4xl font-black leading-tight">Na mesma direção.</h1>
        <p className="text-muted">
          Caronas intermunicipais com divisão de custos entre pessoas que já vão viajar. Motoristas verificados, pagamento
          protegido e compartilhamento fácil pelo WhatsApp.
        </p>
      </header>

      <CaronaIlustracao className="w-full rounded-3xl" />

      <HomeChoice routes={(routes ?? []).map((r) => ({ id: r.id, label: routeLabel(r) }))} />

      <section aria-labelledby="rotas" className="card space-y-3">
        <h2 id="rotas" className="text-lg font-semibold">Rotas em operação</h2>
        {routes === null ? (
          <p className="text-sm text-muted">Configuração do servidor pendente.</p>
        ) : routes.length === 0 ? (
          <p className="text-sm text-muted">Piloto em preparação. As primeiras rotas serão abertas em breve, por convite.</p>
        ) : (
          <ul className="space-y-2">
            {routes.map((r) => (
              <li key={r.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                <span className="font-medium">{routeLabel(r)}</span>
                <span className="text-xs text-muted">sentido ativo</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card space-y-3" aria-labelledby="seguranca">
        <div className="flex items-center gap-4">
          <EscudoVerificado className="h-24 w-20 flex-none" />
          <h2 id="seguranca" className="text-lg font-semibold">Segurança em primeiro lugar</h2>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
          <li>Identidade, CNH e veículo conferidos por nossa equipe.</li>
          <li>Telefone nunca é público; contato só após reserva confirmada.</li>
          <li>Botão SOS e compartilhamento da viagem com contato de confiança.</li>
          <li>O pagamento fica protegido até o fim da viagem.</li>
        </ul>
      </section>

      <div className="flex flex-col gap-3">
        <Link href="/caronas" className="btn">Ver todas as caronas</Link>
        <Link href="/entrar" className="btn">Entrar</Link>
        <Link href="/convite" className="btn">Tenho um convite</Link>
      </div>
      <p className="text-xs text-muted">
        Carona com divisão de custos: o valor por pessoa é definido pelo motorista e não é transporte profissional.
      </p>
    </div>
  );
}
