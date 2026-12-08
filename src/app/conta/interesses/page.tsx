import { requireMember } from "@/lib/auth";
import { routeLabel } from "@/lib/domain/routes";
import { tripErrorMessage } from "@/lib/domain/trip-errors";
import { localDate } from "@/lib/domain/datetime";
import { nowMs } from "@/lib/domain/clock";
import { Flash } from "@/components/Flash";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { deleteInterest } from "@/lib/phase2/actions";

export const metadata = { title: "Meus interesses" };
export const dynamic = "force-dynamic";

export default async function InteressesPage({ searchParams }: PageProps<"/conta/interesses">) {
  const sp = await searchParams;
  const { supabase } = await requireMember("/conta/interesses");
  const { data: items } = await supabase.from("interests").select("id, desired_date, time_from, time_to, route:routes(origin, destination)").gte("desired_date", localDate(new Date(nowMs()).toISOString())).order("desired_date");
  const { data: wait } = await supabase.from("waitlist").select("trip_id, trip:trips(departs_at, route:routes(origin, destination))");
  return (
    <div className="space-y-5 pt-2">
      <Flash ok={sp.ok === "registrado" ? "Interesse registrado. Avisaremos quando houver carona." : sp.ok ? "Atualizado." : undefined} error={typeof sp.erro === "string" ? tripErrorMessage(sp.erro) : undefined} />
      <h1 className="text-2xl font-bold">Meus interesses</h1>
      <p className="card text-sm">Interesse é um aviso de que você procura carona numa data. <strong>Não é reserva</strong> e não garante vaga. Seu nome e telefone nunca aparecem para motoristas por causa dele.</p>
      <ul className="space-y-3">
        {(items ?? []).map((i) => {
          const r = Array.isArray(i.route) ? i.route[0] : i.route;
          return (
            <li key={i.id} className="card flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold">{r ? routeLabel(r) : "Sentido"}</p>
                <p className="text-sm text-muted">{i.desired_date.split("-").reverse().join("/")}{i.time_from ? ` · ${i.time_from.slice(0, 5)}${i.time_to ? ` às ${i.time_to.slice(0, 5)}` : ""}` : ""}</p>
              </div>
              <form action={deleteInterest}><input type="hidden" name="id" value={i.id} /><ConfirmSubmit message="Remover este interesse?" className="btn !min-h-11 text-sm">Remover</ConfirmSubmit></form>
            </li>
          );
        })}
      </ul>
      {(items ?? []).length === 0 && <p className="text-sm text-muted">Nenhum interesse ativo. Quando uma busca não achar carona, você pode registrar interesse por lá.</p>}
      {(wait ?? []).length > 0 && (
        <section className="space-y-2" aria-labelledby="esp">
          <h2 id="esp" className="text-lg font-semibold">Lista de espera</h2>
          <ul className="space-y-2">
            {(wait ?? []).map((w) => {
              const trip = Array.isArray(w.trip) ? w.trip[0] : w.trip;
              const r = trip ? (Array.isArray(trip.route) ? trip.route[0] : trip.route) : null;
              return <li key={w.trip_id}><a className="card block text-sm underline" href={`/v/${w.trip_id}`}>{r ? routeLabel(r) : "Viagem"}</a></li>;
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
