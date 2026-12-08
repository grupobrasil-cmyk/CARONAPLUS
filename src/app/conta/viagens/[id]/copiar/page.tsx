import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { isUuid } from "@/lib/trips";
import { formatTripWhen, minLocalInput } from "@/lib/domain/datetime";
import { formatBRL } from "@/lib/domain/money";
import { suggestWeekly } from "@/lib/domain/copy";
import { nowMs } from "@/lib/domain/clock";
import { CopyForm } from "./Form";

export const metadata = { title: "Copiar viagem" };
export const dynamic = "force-dynamic";

export default async function CopiarViagemPage({ params }: PageProps<"/conta/viagens/[id]/copiar">) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase, user } = await requireMember(`/conta/viagens/${id}/copiar`);
  const { data: trip } = await supabase.from("trips").select("id, departs_at, seats_total, price_cents, status, route:routes(origin, destination)").eq("id", id).eq("driver_id", user.id).maybeSingle();
  if (!trip) notFound();
  const route = Array.isArray(trip.route) ? trip.route[0] : trip.route;
  return (
    <div className="space-y-5 pt-2">
      <h1 className="text-2xl font-bold">Copiar viagem</h1>
      <p className="card text-sm">Modelo: <strong>{route?.origin} → {route?.destination}</strong> · {formatTripWhen(trip.departs_at)} · {trip.seats_total} vaga(s) · {formatBRL(trip.price_cents)} por pessoa.</p>
      <p className="text-sm text-muted">Cada data vira uma <strong>viagem independente</strong>, com vagas, reservas e cancelamento próprios. Nada se repete sozinho: você escolhe até 8 datas, nos próximos 60 dias, e confirma. Ponto de encontro, regras e veículo seguem o modelo.</p>
      <CopyForm source={id} suggestions={suggestWeekly(trip.departs_at, 4, nowMs())} min={minLocalInput()} seats={trip.seats_total} priceCents={trip.price_cents} />
    </div>
  );
}
