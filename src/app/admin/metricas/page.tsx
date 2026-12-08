import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { formatBRL } from "@/lib/domain/money";
import { routeLabel } from "@/lib/domain/routes";
import { localDate } from "@/lib/domain/datetime";
import { nowMs } from "@/lib/domain/clock";
import { WEEKDAY_NAMES } from "@/lib/domain/routine";
import {
  BANDS, PERIODS, acceptanceRate, demandGrid, lastDays, occupancyRate, showPct, totalMetrics,
  type DemandRow, type ReuseRow, type RouteMetrics,
} from "@/lib/domain/metrics";

export const metadata = { title: "Admin · Métricas" };
export const dynamic = "force-dynamic";

const SOURCES = { busca: "Buscas", interesse: "Interesses", solicitacao: "Pedidos de vaga" } as const;
type Source = keyof typeof SOURCES;

function Row({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border py-1.5 last:border-0">
      <dt className="text-sm">{label}{hint && <span className="block text-xs text-muted">{hint}</span>}</dt>
      <dd className="text-right font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return <section aria-label={title} className="space-y-1"><h3 className="pt-2 text-xs font-bold uppercase tracking-wide text-muted">{title}</h3><dl>{children}</dl></section>;
}

function Card({ title, subtitle, m, reuse }: { title: string; subtitle?: string; m: Omit<RouteMetrics, "route_id" | "origin" | "destination" | "active">; reuse?: ReuseRow }) {
  return (
    <article className="card space-y-1" aria-label={title}>
      <header><h2 className="text-lg font-bold">{title}</h2>{subtitle && <p className="text-xs text-muted">{subtitle}</p>}</header>
      <Block title="Procura">
        <Row label="Buscas" value={m.searches} hint="tendência, não pessoas (robôs e recarregamentos contam)" />
        <Row label="Buscas sem resultado" value={m.searches_no_result} />
        <Row label="Pessoas interessadas" value={m.interested_people} hint={`${m.interests} interesse(s) registrado(s)`} />
      </Block>
      <Block title="Oferta">
        <Row label="Motoristas com ofertas" value={m.drivers_with_offers} />
        <Row label="Viagens ofertadas" value={m.trips_offered} />
      </Block>
      <Block title="Solicitações e reservas">
        <Row label="Solicitações" value={m.requests} />
        <Row label="Aceitas / recusadas" value={`${m.accepted} / ${m.rejected}`} hint={`aceitação ${showPct(acceptanceRate(m))} (sem contar expiradas)`} />
        <Row label="Reservas confirmadas" value={m.confirmed} hint="já chegaram a ser confirmadas (pagas)" />
      </Block>
      <Block title="Viagens">
        <Row label="Concluídas" value={m.trips_completed} />
        <Row label="Ocupação (concluídas)" value={showPct(occupancyRate(m))} hint={`${m.seats_used} de ${m.seats_offered} vagas`} />
        <Row label="Cancelamentos após confirmar" value={m.cancelled_after_confirm} />
        <Row label="Viagens canceladas" value={m.trips_cancelled} />
        <Row label="Faltas (não compareceu)" value={m.no_shows} />
      </Block>
      {reuse && (
        <Block title="Reutilização (1ª viagem concluída no período)">
          <Row label="Voltaram em 7 dias" value={reuse.cohort7 ? `${reuse.returned7} de ${reuse.cohort7} (${showPct(Math.round((reuse.returned7 / reuse.cohort7) * 100))})` : "— (ninguém completou 7 dias ainda)"} />
          <Row label="Voltaram em 30 dias" value={reuse.cohort30 ? `${reuse.returned30} de ${reuse.cohort30} (${showPct(Math.round((reuse.returned30 / reuse.cohort30) * 100))})` : "— (ninguém completou 30 dias ainda)"} />
        </Block>
      )}
      <Block title="Financeiro">
        <Row label="Receita de taxas" value={formatBRL(m.fee_cents)} hint="reconhecida quando o pagamento é liberado" />
        <Row label="Custos variáveis lançados" value={formatBRL(m.cost_cents)} />
      </Block>
    </article>
  );
}

function Heat({ rows }: { rows: DemandRow[] }) {
  const g = demandGrid(rows);
  if (rows.length === 0) return <p className="text-sm text-muted">Sem dados neste período.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-center text-xs">
        <thead><tr><th scope="col" className="p-1 text-left">Dia</th>{BANDS.map((b) => <th key={b.key} scope="col" className="p-1">{b.label}</th>)}<th scope="col" className="p-1">sem hora</th></tr></thead>
        <tbody>
          {WEEKDAY_NAMES.map((d, i) => (
            <tr key={d}>
              <th scope="row" className="p-1 text-left font-medium">{d}</th>
              {[...g.cells[i], g.noHour[i]].map((n, j) => (
                <td key={j} className="p-1"><span className="block rounded px-1 py-1.5 font-semibold tabular-nums" style={{ background: n ? `color-mix(in srgb, var(--brand) ${Math.round((n / g.max) * 70) + 10}%, transparent)` : "transparent" }}>{n || "·"}</span></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function MetricasPage({ searchParams }: PageProps<"/admin/metricas">) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const dias = PERIODS.find((p) => String(p) === sp.dias) ?? 30;
  const fonte: Source = typeof sp.fonte === "string" && sp.fonte in SOURCES ? (sp.fonte as Source) : "busca";
  const { from, to } = lastDays(localDate(new Date(nowMs()).toISOString()), dias);
  const args = { p_from: from, p_to: to };
  const [m, r, d, gen, demo] = await Promise.all([
    supabase.rpc("admin_metrics", args), supabase.rpc("admin_reuse", args), supabase.rpc("admin_demand", args),
    supabase.rpc("admin_costs_general", args), supabase.rpc("admin_demo_counts"),
  ]);
  const rows = (m.data ?? []) as RouteMetrics[];
  const reuse = new Map(((r.data ?? []) as ReuseRow[]).map((x) => [x.route_id, x]));
  const demand = ((d.data ?? []) as DemandRow[]).filter((x) => x.source === fonte);
  const total = totalMetrics(rows);
  const general = Number(gen.data ?? 0);
  const dm = (demo.data ?? [])[0] as { trips: number; bookings: number; interests: number; searches: number; costs: number } | undefined;
  const demoHidden = dm ? dm.trips + dm.bookings + dm.interests + dm.searches + dm.costs : 0;

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">Métricas por sentido</h1>
        <p className="text-sm text-muted">{from.split("-").reverse().join("/")} a {to.split("-").reverse().join("/")} (horário de Tocantins).</p>
        <nav aria-label="Período" className="flex gap-2">
          {PERIODS.map((p) => <Link key={p} href={`/admin/metricas?dias=${p}&fonte=${fonte}`} aria-current={p === dias ? "page" : undefined} className={`btn !min-h-10 text-sm ${p === dias ? "btn-primary" : ""}`}>{p} dias</Link>)}
        </nav>
      </header>
      {(m.error || r.error || d.error) && <p role="alert" className="card text-sm text-danger">Não foi possível carregar todas as métricas.</p>}
      <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm">Só dados reais. {demoHidden > 0 ? <><strong>{demoHidden} registro(s) de demonstração foram deixados de fora</strong> de todos os números abaixo.</> : "Não há dados de demonstração no banco."}</p>

      <Card title="Todos os sentidos" subtitle="Soma dos quatro sentidos. Pessoas e motoristas são contados por sentido: quem aparece em mais de um conta em cada." m={total} />
      <p className="text-sm text-muted">Custos gerais (sem sentido) no período: <strong>{formatBRL(general)}</strong> · resultado de taxas − custos (sentidos + geral): <strong>{formatBRL(total.fee_cents - total.cost_cents - general)}</strong>. <Link href="/admin/custos" className="underline">Lançar custos</Link></p>

      {rows.map((x) => <Card key={x.route_id} title={routeLabel(x)} subtitle={x.active ? "Sentido ativo" : "Sentido inativo"} m={x} reuse={reuse.get(x.route_id)} />)}

      <section className="space-y-3" aria-labelledby="proc">
        <h2 id="proc" className="text-lg font-bold">Procura por dia da semana e horário</h2>
        <nav aria-label="Fonte da procura" className="flex flex-wrap gap-2">
          {(Object.keys(SOURCES) as Source[]).map((s) => <Link key={s} href={`/admin/metricas?dias=${dias}&fonte=${s}`} aria-current={s === fonte ? "page" : undefined} className={`btn !min-h-10 text-sm ${s === fonte ? "btn-primary" : ""}`}>{SOURCES[s]}</Link>)}
        </nav>
        <p className="text-xs text-muted">{fonte === "busca" ? "Dia da data buscada; buscas não têm horário." : fonte === "interesse" ? "Dia e hora de início da faixa desejada." : "Dia e hora de saída da viagem em que se pediu vaga."} Dados agregados, sem identificar pessoas.</p>
        {rows.map((x) => (
          <article key={x.route_id} className="card space-y-2" aria-label={`Procura ${routeLabel(x)}`}>
            <h3 className="font-semibold">{routeLabel(x)}</h3>
            <Heat rows={demand.filter((y) => y.route_id === x.route_id)} />
          </article>
        ))}
      </section>

      <section className="card space-y-1 text-sm text-muted" aria-label="Como ler">
        <h2 className="font-semibold text-foreground">Como ler estes números</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Buscas, interesses e pedidos de vaga entram pela <strong>data em que aconteceram</strong>; ofertas, viagens, reservas e taxas pela <strong>data de saída</strong> da viagem.</li>
          <li>Ocupação considera só viagens <strong>concluídas</strong>: vagas que embarcaram ÷ vagas ofertadas.</li>
          <li>Reutilização: de quem teve a 1ª viagem concluída no período (como passageiro ou motorista), quantos viajaram de novo em 7 / 30 dias. Só entram na conta quem já teve esse tempo para voltar.</li>
          <li>Receita de taxas = valor liberado − repasse ao motorista. Faltas e pagamentos em revisão não geram taxa até serem decididos.</li>
          <li>Com poucos dados, percentuais oscilam muito: olhe os números absolutos ao lado.</li>
        </ul>
      </section>
    </div>
  );
}
