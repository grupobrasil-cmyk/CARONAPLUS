import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { nowMs } from "@/lib/domain/clock";
import { isUuid, type PublicTrip } from "@/lib/trips";
import { routeLabel } from "@/lib/domain/routes";
import { TripCard } from "@/components/TripCard";
import { createAdminClient } from "@/lib/supabase/admin";
import { addInterest } from "@/lib/phase2/actions";
import { localDate } from "@/lib/domain/datetime";

export const metadata = { title: "Caronas disponíveis" };
export const dynamic = "force-dynamic";

export default async function CaronasPage({ searchParams }: PageProps<"/caronas">) {
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: routes } = await supabase.from("routes").select("id, origin, destination").eq("active", true).order("origin");
  const routeId = typeof sp.rota === "string" && isUuid(sp.rota) ? sp.rota : "";
  const onlyWomen = sp.mulheres === "1";
  const date = typeof sp.data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.data) ? sp.data : "";

  let q = supabase.from("public_trips").select("*").order("departs_at").limit(50);
  if (routeId) q = q.eq("route_id", routeId);
  if (onlyWomen) q = q.eq("women_only", true);
  if (date) q = q.gte("departs_at", `${date}T00:00:00-03:00`).lt("departs_at", `${date}T23:59:59.999-03:00`);
  const { data: trips } = await q.returns<PublicTrip[]>();

  // Registro agregado da busca (sem usuário): mede demanda por sentido. Só quando há sentido escolhido. Falha nunca atrapalha a busca.
  if (routeId) {
    try { await createAdminClient().from("search_events").insert({ route_id: routeId, desired_date: date || null, results: (trips ?? []).filter((t) => !t.is_demo).length }); } catch { /* ignora */ }
  }
  const { data: { user } } = routeId ? await supabase.auth.getUser() : { data: { user: null } };
  const interestDate = date || localDate(new Date(nowMs() + 86_400_000).toISOString());

  return (
    <div className="space-y-5 pt-2">
      <h1 className="text-2xl font-bold">Caronas disponíveis</h1>
      <form className="card grid gap-3" role="search">
        <label htmlFor="rota" className="text-sm font-medium">Rota</label>
        <select id="rota" name="rota" className="input" defaultValue={routeId}>
          <option value="">Todas</option>
          {(routes ?? []).map((r) => <option key={r.id} value={r.id}>{routeLabel(r)}</option>)}
        </select>
        <label htmlFor="data" className="text-sm font-medium">Data (opcional)</label>
        <input id="data" name="data" type="date" className="input" defaultValue={date} />
        <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="mulheres" value="1" defaultChecked={onlyWomen} className="size-5" />Só viagens para mulheres</label>
        <button className="btn btn-primary">Buscar</button>
      </form>
      <ul className="space-y-3" aria-live="polite">
        {(trips ?? []).map((t) => <li key={t.id}><TripCard t={t} /></li>)}
      </ul>
      {(trips ?? []).length === 0 && (
        <section className="card space-y-3" aria-label="Nenhuma carona encontrada">
          <p className="text-sm text-muted">Nenhuma carona encontrada para esta busca. Tente outra data ou volte mais tarde.</p>
          {routeId && (user ? (
            <form action={addInterest} className="space-y-2">
              <input type="hidden" name="route_id" value={routeId} />
              <input type="hidden" name="back" value="/caronas" />
              <p className="text-sm font-semibold">Registrar interesse</p>
              <label htmlFor="int-date" className="text-sm">Data desejada</label>
              <input id="int-date" name="date" type="date" className="input" defaultValue={interestDate} required />
              <div className="grid grid-cols-2 gap-3">
                <div><label htmlFor="int-from" className="text-sm">A partir de</label><input id="int-from" name="time_from" type="time" className="input" /></div>
                <div><label htmlFor="int-to" className="text-sm">até</label><input id="int-to" name="time_to" type="time" className="input" /></div>
              </div>
              <button className="btn btn-primary w-full">Registrar interesse</button>
              <p className="text-xs text-muted">Isto <strong>não é uma reserva</strong> e não garante vaga. Seu nome e telefone não aparecem para ninguém por causa dele.</p>
            </form>
          ) : (
            <Link href={`/entrar?next=${encodeURIComponent("/caronas")}`} className="btn btn-primary w-full">Entrar para registrar interesse</Link>
          ))}
        </section>
      )}
      <Link href="/caronas/ida-e-volta" className="btn w-full">Buscar ida e volta</Link>
      <Link href="/viagens/nova" className="btn w-full">Quero oferecer uma carona</Link>
    </div>
  );
}
