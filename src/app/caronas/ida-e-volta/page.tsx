import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { isUuid, type PublicTrip } from "@/lib/trips";
import { routeLabel } from "@/lib/domain/routes";
import { legState, reverseRoute, roundTripSummary, type LegState } from "@/lib/domain/roundtrip";
import { ACTIVE_BOOKING } from "@/lib/domain/booking";
import { TripCard } from "@/components/TripCard";

export const metadata = { title: "Ida e volta" };
export const dynamic = "force-dynamic";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const day = (d: string) => ({ from: `${d}T00:00:00-03:00`, to: `${d}T23:59:59.999-03:00` });

function Leg({ title, trips, empty, mine }: { title: string; trips: PublicTrip[]; empty: string; mine: Map<string, string> }) {
  return (
    <section className="space-y-3" aria-label={title}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {trips.length === 0 ? <p className="card text-sm text-muted">{empty}</p> : (
        <ul className="space-y-3">
          {trips.map((t) => (
            <li key={t.id} className="space-y-1">
              {mine.has(t.id) && <p className="text-xs font-bold text-accent">✔ Você tem reserva nesta viagem ({legState(mine.get(t.id)) === "confirmed" ? "confirmada" : "em andamento"})</p>}
              <TripCard t={t} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function IdaEVoltaPage({ searchParams }: PageProps<"/caronas/ida-e-volta">) {
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: routes } = await supabase.from("routes").select("id, origin, destination").eq("active", true).order("origin");
  const withReturn = (routes ?? []).filter((r) => reverseRoute(routes ?? [], r.id));
  const routeId = typeof sp.rota === "string" && isUuid(sp.rota) ? sp.rota : "";
  const goDate = typeof sp.ida === "string" && DATE.test(sp.ida) ? sp.ida : "";
  const backDate = typeof sp.volta === "string" && DATE.test(sp.volta) ? sp.volta : "";
  const out = withReturn.find((r) => r.id === routeId) ?? null;
  const ret = out ? reverseRoute(routes ?? [], out.id) : null;

  const fetchLeg = async (route: string, date: string) => {
    let q = supabase.from("public_trips").select("*").eq("route_id", route).order("departs_at").limit(30);
    if (date) { const r = day(date); q = q.gte("departs_at", r.from).lt("departs_at", r.to); }
    return (await q.returns<PublicTrip[]>()).data ?? [];
  };
  const searched = Boolean(out && ret && (goDate || backDate));
  const [goTrips, backTrips] = searched && out && ret ? await Promise.all([fetchLeg(out.id, goDate), fetchLeg(ret.id, backDate)]) : [[], []];

  // reservas do próprio usuário (se logado), por viagem: cada trecho é uma reserva independente
  const { data: { user } } = await supabase.auth.getUser();
  const mine = new Map<string, string>();
  if (user && searched) {
    const ids = [...goTrips, ...backTrips].map((t) => t.id);
    if (ids.length) {
      const { data } = await supabase.from("my_bookings").select("trip_id, status").in("trip_id", ids).in("status", [...ACTIVE_BOOKING, "completed"]);
      for (const b of data ?? []) mine.set(b.trip_id, b.status);
    }
  }
  const best = (trips: PublicTrip[]): LegState => {
    const s = trips.map((t) => legState(mine.get(t.id)));
    return s.includes("confirmed") ? "confirmed" : s.includes("pending") ? "pending" : "none";
  };

  return (
    <div className="space-y-5 pt-2">
      <h1 className="text-2xl font-bold">Ida e volta</h1>
      <form className="card grid gap-3" role="search">
        <label htmlFor="rota" className="text-sm font-medium">Sentido da ida</label>
        <select id="rota" name="rota" className="input" defaultValue={routeId} required>
          <option value="">Escolha</option>
          {withReturn.map((r) => <option key={r.id} value={r.id}>{routeLabel(r)}</option>)}
        </select>
        <label htmlFor="ida" className="text-sm font-medium">Data da ida</label>
        <input id="ida" name="ida" type="date" className="input" defaultValue={goDate} />
        <label htmlFor="volta" className="text-sm font-medium">Data da volta</label>
        <input id="volta" name="volta" type="date" className="input" defaultValue={backDate} />
        <button className="btn btn-primary">Buscar ida e volta</button>
      </form>
      <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm">Cada trecho é uma reserva <strong>separada</strong>, com motorista, pagamento e cancelamento próprios. <strong>Nunca reservamos nem cobramos a volta automaticamente</strong> — você escolhe e solicita cada um.</p>
      {withReturn.length === 0 && <p className="card text-sm text-muted">Ainda não há sentidos de ida e volta ativos. <Link href="/caronas" className="underline">Buscar carona simples</Link>.</p>}
      {searched && out && ret && (
        <>
          {user && <p className="card text-sm font-semibold" role="status">{roundTripSummary(best(goTrips), best(backTrips))}</p>}
          <Leg mine={mine} title={`Ida · ${routeLabel(out)}${goDate ? ` · ${goDate.split("-").reverse().join("/")}` : ""}`} trips={goTrips} empty="Nenhuma carona de ida para esta busca." />
          <Leg mine={mine} title={`Volta · ${routeLabel(ret)}${backDate ? ` · ${backDate.split("-").reverse().join("/")}` : ""}`} trips={backTrips} empty="Nenhuma carona de volta para esta busca. Você pode reservar só a ida e procurar a volta depois." />
        </>
      )}
    </div>
  );
}
