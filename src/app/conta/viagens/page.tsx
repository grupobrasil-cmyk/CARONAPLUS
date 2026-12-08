import Link from "next/link";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { tripDbErrorMessage } from "@/lib/domain/trip";
import { formatBRL } from "@/lib/domain/money";
import { formatTripWhen } from "@/lib/domain/datetime";
import { ShareButton } from "@/components/ShareButton";
import { Flash } from "@/components/Flash";

export const metadata = { title: "Minhas viagens" };

async function setStatus(formData: FormData) {
  "use server";
  const { supabase, user } = await requireMember("/conta/viagens");
  const status = formData.get("status") === "published" ? "published" : "draft";
  const { error } = await supabase.from("trips").update({ status }).eq("id", String(formData.get("id"))).eq("driver_id", user.id);
  if (error) redirect(`/conta/viagens?erro=${encodeURIComponent(error.message.match(/has_active_bookings|driver_not_verified|route_inactive|departure_in_past|price_above_cap/)?.[0] ?? "falha")}`);
  redirect("/conta/viagens?ok=1");
}

const STATUS: Record<string, string> = { draft: "Despublicada", published: "Publicada", in_progress: "Em andamento", completed: "Concluída", cancelled: "Cancelada" };

export default async function MinhasViagens({ searchParams }: PageProps<"/conta/viagens">) {
  const sp = await searchParams;
  const { supabase, user } = await requireMember("/conta/viagens");
  const { data: trips } = await supabase
    .from("trips")
    .select("id, departs_at, seats_total, price_cents, status, route:routes(origin, destination)")
    .eq("driver_id", user.id)
    .order("departs_at", { ascending: false })
    .limit(50);
  const ids = (trips ?? []).map((t) => t.id);
  const { data: bks } = ids.length
    ? await supabase.from("bookings").select("trip_id, seats, status").in("trip_id", ids)
    : { data: [] as { trip_id: string; seats: number; status: string }[] };
  const taken = (id: string) => (bks ?? []).filter((b) => b.trip_id === id && ["approved", "confirmed", "boarded", "completed"].includes(b.status)).reduce((n, b) => n + b.seats, 0);
  const requests = (id: string) => (bks ?? []).filter((b) => b.trip_id === id && b.status === "requested").length;
  const erro = typeof sp.erro === "string" ? tripDbErrorMessage(sp.erro) : undefined;

  return (
    <div className="space-y-5 pt-2">
      <h1 className="text-2xl font-bold">Minhas viagens</h1>
      <Flash ok={sp.nova ? "Carona publicada! Compartilhe o link no WhatsApp para encher as vagas." : sp.ok === "copiadas" ? "Cópias publicadas. Cada data é uma viagem independente." : sp.ok ? "Atualizado." : undefined} error={erro} />
      <Link href="/viagens/nova" className="btn btn-primary w-full">Oferecer nova carona</Link>
      {(trips ?? []).length === 0 && <p className="text-sm text-muted">Você ainda não publicou caronas.</p>}
      {(trips ?? []).map((t) => {
        const route = Array.isArray(t.route) ? t.route[0] : t.route;
        const free = Math.max(t.seats_total - taken(t.id), 0);
        return (
          <article key={t.id} className="card space-y-3">
            <header className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{route?.origin} → {route?.destination}</h2>
                <p className="text-sm text-muted">{formatTripWhen(t.departs_at)} · {formatBRL(t.price_cents)} · {free}/{t.seats_total} vagas livres</p>
              </div>
              <span className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">{STATUS[t.status]}</span>
            </header>
            {requests(t.id) > 0 && <p className="text-sm font-medium">{requests(t.id)} solicitação(ões) aguardando você</p>}
            {t.status === "published" && (
              <ShareButton tripId={t.id} origin={route?.origin ?? ""} destination={route?.destination ?? ""} departsAt={t.departs_at} priceCents={t.price_cents} seatsAvailable={free} />
            )}
            <div className="grid grid-cols-2 gap-2">
              <Link href={`/conta/viagens/${t.id}`} className="btn !min-h-11 text-sm">Gerenciar</Link>
              {(t.status === "published" || t.status === "draft") && (
                <form action={setStatus}><input type="hidden" name="id" value={t.id} />
                  <button name="status" value={t.status === "published" ? "draft" : "published"} className="btn !min-h-11 w-full text-sm">
                    {t.status === "published" ? "Despublicar" : "Republicar"}
                  </button>
                </form>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
