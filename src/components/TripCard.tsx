import Link from "next/link";
import { formatBRL } from "@/lib/domain/money";
import { formatTripWhen } from "@/lib/domain/datetime";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import type { PublicTrip } from "@/lib/trips";

export function Rating({ avg, count }: { avg: number | null; count: number }) {
  if (!count || avg === null) return <span className="text-sm text-muted">Novo(a) por aqui</span>;
  return <span className="text-sm"><span aria-hidden>★</span> {Number(avg).toFixed(1)} <span className="text-muted">({count})</span></span>;
}

export function TripCard({ t }: { t: PublicTrip }) {
  return (
    <Link href={`/v/${t.id}`} className="card block space-y-2 hover:border-accent">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{t.origin} → {t.destination}</p>
          <p className="text-sm text-muted">{formatTripWhen(t.departs_at)}</p>
        </div>
        <p className="text-lg font-bold">{formatBRL(t.price_cents)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm">{t.driver_first_name ?? "Motorista"}</span>
        {t.driver_identity_verified && <VerifiedBadge label="Identidade" verified />}
        {t.women_only && <span className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">Só mulheres</span>}
        {t.is_demo && <span className="rounded-full bg-warn-soft px-2.5 py-1 text-xs font-semibold text-warn-fg">Demonstração</span>}
      </div>
      <p className="text-sm text-muted">{t.seats_available > 0 ? `${t.seats_available} de ${t.seats_total} vagas` : "Sem vagas no momento"}</p>
    </Link>
  );
}
