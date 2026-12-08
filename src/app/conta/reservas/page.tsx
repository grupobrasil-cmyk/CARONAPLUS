import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { BOOKING_STATUS_LABEL } from "@/lib/domain/booking";
import { formatBRL } from "@/lib/domain/money";
import { formatTripWhen } from "@/lib/domain/datetime";

export const metadata = { title: "Minhas reservas" };

export default async function ReservasPage() {
  const { supabase } = await requireMember("/conta/reservas");
  const { data } = await supabase.from("my_bookings").select("id, status, origin, destination, departs_at, total_cents, seats, driver_first_name").order("departs_at", { ascending: false }).limit(50);
  return (
    <div className="space-y-4 pt-2">
      <h1 className="text-2xl font-bold">Minhas reservas</h1>
      {(data ?? []).length === 0 && <p className="card text-sm text-muted">Você ainda não solicitou vagas. <Link className="underline" href="/caronas">Buscar caronas</Link></p>}
      {(data ?? []).map((b) => (
        <Link key={b.id} href={`/conta/reservas/${b.id}`} className="card block space-y-1 hover:border-accent">
          <p className="font-semibold">{b.origin} → {b.destination}</p>
          <p className="text-sm text-muted">{formatTripWhen(b.departs_at)} · {b.seats} vaga(s) · {formatBRL(b.total_cents)} · {b.driver_first_name}</p>
          <p className="text-sm font-medium">{BOOKING_STATUS_LABEL[b.status] ?? b.status}</p>
        </Link>
      ))}
    </div>
  );
}
