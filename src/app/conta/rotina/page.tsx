import { requireMember } from "@/lib/auth";
import { routeLabel } from "@/lib/domain/routes";
import { RETURN_LABEL, WEEKDAY_LABELS, WEEKDAY_NAMES, describeWeekdays, matchesRoutine } from "@/lib/domain/routine";
import { tripErrorMessage } from "@/lib/domain/trip-errors";
import { Flash } from "@/components/Flash";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { TripCard } from "@/components/TripCard";
import { deleteRoutine, saveRoutine } from "@/lib/phase2/actions";
import { nowMs } from "@/lib/domain/clock";
import type { PublicTrip } from "@/lib/trips";

export const metadata = { title: "Minha rotina" };
export const dynamic = "force-dynamic";

export default async function RotinaPage({ searchParams }: PageProps<"/conta/rotina">) {
  const sp = await searchParams;
  const { supabase } = await requireMember("/conta/rotina");
  const [{ data: routes }, { data: routines }] = await Promise.all([
    supabase.from("routes").select("id, origin, destination").eq("active", true).order("origin"),
    supabase.from("routines").select("id, route_id, weekdays, time_from, time_to, meeting_points, return_preference").order("created_at"),
  ]);
  const label = new Map((routes ?? []).map((r) => [r.id, routeLabel(r)]));
  const limit = new Date(nowMs() + 14 * 86_400_000).toISOString();
  const { data: upcoming } = (routines ?? []).length
    ? await supabase.from("public_trips").select("*").in("route_id", [...new Set((routines ?? []).map((r) => r.route_id))]).lte("departs_at", limit).order("departs_at").limit(100).returns<PublicTrip[]>()
    : { data: [] as PublicTrip[] };

  return (
    <div className="space-y-6 pt-2">
      <Flash ok={sp.ok ? (sp.ok === "removida" ? "Rotina removida." : "Rotina salva.") : undefined} error={typeof sp.erro === "string" ? tripErrorMessage(sp.erro) : undefined} />
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">Minha rotina</h1>
        <p className="card text-sm">A rotina só <strong>facilita suas buscas</strong>: mostramos as caronas que combinam com ela. Ela <strong>não reserva vaga, não cobra nada e não garante carona</strong>. Para viajar, você ainda solicita a vaga em cada viagem.</p>
      </header>

      {(routines ?? []).map((r) => {
        const matches = (upcoming ?? []).filter((t) => t.route_id === r.route_id && matchesRoutine(r, t.departs_at));
        return (
          <section key={r.id} className="card space-y-3" aria-label={`Rotina ${label.get(r.route_id) ?? ""}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{label.get(r.route_id) ?? "Sentido inativo no momento"}</h2>
                <p className="text-sm text-muted">{describeWeekdays(r.weekdays)} · {r.time_from.slice(0, 5)} às {r.time_to.slice(0, 5)}{r.return_preference ? ` · ${RETURN_LABEL[r.return_preference]}` : ""}</p>
                {r.meeting_points.length > 0 && <p className="text-sm text-muted">Pontos preferidos: {r.meeting_points.join(", ")}</p>}
              </div>
              <form action={deleteRoutine}><input type="hidden" name="id" value={r.id} /><ConfirmSubmit message="Remover esta rotina?" className="btn !min-h-11 text-sm">Remover</ConfirmSubmit></form>
            </div>
            <h3 className="text-sm font-semibold">Caronas dos próximos 14 dias que combinam ({matches.length})</h3>
            {matches.length === 0 ? <p className="text-sm text-muted">Nenhuma por enquanto. Você pode registrar interesse na busca.</p>
              : <ul className="space-y-3">{matches.map((t) => <li key={t.id}><TripCard t={t} /></li>)}</ul>}
          </section>
        );
      })}

      <form action={saveRoutine} className="card grid gap-4">
        <h2 className="text-lg font-semibold">Nova rotina</h2>
        <div className="space-y-1">
          <label htmlFor="route_id" className="text-sm font-medium">Sentido</label>
          <select id="route_id" name="route_id" className="input" required>{(routes ?? []).map((r) => <option key={r.id} value={r.id}>{routeLabel(r)}</option>)}</select>
        </div>
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">Dias da semana</legend>
          <div className="flex flex-wrap gap-2">
            {WEEKDAY_LABELS.map((d, i) => (
              <label key={d} className="flex min-h-11 items-center gap-2 rounded-xl border border-border px-3 text-sm">
                <input type="checkbox" name="weekdays" value={i} className="size-5" /><span aria-hidden>{d}</span><span className="sr-only">{WEEKDAY_NAMES[i]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1"><label htmlFor="time_from" className="text-sm font-medium">Saída a partir de</label><input id="time_from" name="time_from" type="time" defaultValue="06:00" className="input" required /></div>
          <div className="space-y-1"><label htmlFor="time_to" className="text-sm font-medium">até</label><input id="time_to" name="time_to" type="time" defaultValue="09:00" className="input" required /></div>
        </div>
        <div className="space-y-1">
          <label htmlFor="meeting_points" className="text-sm font-medium">Pontos de encontro preferidos (opcional, até 3, um por linha)</label>
          <textarea id="meeting_points" name="meeting_points" rows={3} className="input py-2" />
        </div>
        <div className="space-y-1">
          <label htmlFor="return_preference" className="text-sm font-medium">Volta</label>
          <select id="return_preference" name="return_preference" className="input" defaultValue="none">
            {Object.entries(RETURN_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <button className="btn btn-primary">Salvar rotina</button>
        <p className="text-xs text-muted">Até 5 rotinas. Horários no fuso de Tocantins.</p>
      </form>
    </div>
  );
}
