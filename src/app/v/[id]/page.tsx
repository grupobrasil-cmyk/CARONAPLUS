import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchPublicTrip } from "@/lib/trips";
import { formatBRL } from "@/lib/domain/money";
import { formatTripWhen } from "@/lib/domain/datetime";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { Rating } from "@/components/TripCard";
import { ShareButton } from "@/components/ShareButton";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/v/[id]">): Promise<Metadata> {
  const { id } = await params;
  const t = await fetchPublicTrip(id).catch(() => null);
  if (!t) return { title: "Oferta indisponível", robots: { index: false } };
  const when = formatTripWhen(t.departs_at);
  const title = `${t.origin} → ${t.destination} · ${when}`;
  const description = `${formatBRL(t.price_cents)} por pessoa · ${t.seats_available > 0 ? `${t.seats_available} vaga(s)` : "sem vagas"} · motorista verificado. Confirme a disponibilidade no link.`;
  return { title, description, robots: { index: false, follow: false }, openGraph: { title, description, type: "website", locale: "pt_BR" } };
}

function Rule({ ok, yes, no }: { ok: boolean; yes: string; no: string }) {
  return <li className="flex items-center gap-2"><span aria-hidden>{ok ? "✔" : "✕"}</span>{ok ? yes : no}</li>;
}

export default async function TripPage({ params }: PageProps<"/v/[id]">) {
  const { id } = await params;
  const t = await fetchPublicTrip(id);
  if (!t) notFound();
  const since = new Date(t.driver_member_since).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "America/Araguaina" });

  return (
    <div className="space-y-5 pt-2">
      <header className="space-y-1">
        {t.is_demo && <p className="text-xs font-semibold text-warn-fg">Oferta de demonstração</p>}
        <h1 className="text-2xl font-bold">{t.origin} → {t.destination}</h1>
        <p className="text-lg">{formatTripWhen(t.departs_at)}</p>
      </header>

      <section className="card flex items-end justify-between" aria-label="Valor e vagas">
        <div><p className="text-3xl font-bold">{formatBRL(t.price_cents)}</p><p className="text-sm text-muted">por pessoa · divisão de custos</p></div>
        <p className="text-right font-semibold">{t.seats_available > 0 ? `${t.seats_available} de ${t.seats_total} vagas` : "Sem vagas no momento"}</p>
      </section>
      {t.women_only && <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm font-semibold text-accent">Viagem somente para mulheres</p>}

      <section className="card space-y-3" aria-labelledby="mot">
        <h2 id="mot" className="text-lg font-semibold">Motorista</h2>
        <p className="text-xl font-semibold">{t.driver_first_name ?? "Motorista"}</p>
        <div className="flex flex-wrap gap-2">
          <VerifiedBadge label="Identidade" verified={t.driver_identity_verified} />
          <VerifiedBadge label="CNH" verified={t.driver_cnh_verified} />
          <VerifiedBadge label="Veículo" verified={t.vehicle_verified} />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          <Rating avg={t.driver_rating_avg} count={t.driver_rating_count} />
          <span>{t.driver_trips_completed} viagem(ns) concluída(s)</span>
          <span>Na plataforma desde {since}</span>
        </div>
        <p className="text-sm">{t.vehicle_brand} {t.vehicle_model} · {t.vehicle_color}</p>
      </section>

      <section className="card space-y-2" aria-labelledby="regras">
        <h2 id="regras" className="text-lg font-semibold">Regras da viagem</h2>
        <ul className="space-y-1 text-sm">
          <Rule ok={t.allow_luggage} yes="Bagagem permitida" no="Sem bagagem" />
          <Rule ok={t.allow_pet} yes="Aceita pets" no="Não aceita pets" />
          <Rule ok={t.allow_smoking} yes="Pode fumar" no="Proibido fumar" />
        </ul>
        <p className="text-xs text-muted">O ponto de encontro é informado após a aprovação da sua solicitação.</p>
      </section>

      <div className="space-y-3">
        {t.seats_available > 0 ? (
          <Link href={`/entrar?next=${encodeURIComponent(`/v/${t.id}`)}`} className="btn btn-primary w-full">Entrar para solicitar vaga</Link>
        ) : (
          <p className="btn w-full opacity-70" role="status">Sem vagas no momento</p>
        )}
        <ShareButton tripId={t.id} origin={t.origin} destination={t.destination} departsAt={t.departs_at} priceCents={t.price_cents} seatsAvailable={t.seats_available} primary={false} />
      </div>
      <p className="text-xs text-muted">Carona com divisão de custos entre pessoas que já vão viajar. Telefones e documentos nunca são públicos.</p>
    </div>
  );
}
