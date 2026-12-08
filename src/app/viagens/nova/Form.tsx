"use client";
import { useActionState } from "react";
import { publishTrip, type PublishState } from "./actions";

type Opt = { id: string; label: string };
type Props = { routes: Opt[]; vehicles: (Opt & { seats: number })[]; canWomenOnly: boolean; minDeparture: string };

export function PublishForm({ routes, vehicles, canWomenOnly, minDeparture }: Props) {
  const [state, action, pending] = useActionState<PublishState, FormData>(publishTrip, {});
  return (
    <form action={action} className="card grid gap-4">
      <div className="space-y-1">
        <label htmlFor="route_id" className="text-sm font-medium">Rota</label>
        <select id="route_id" name="route_id" className="input" required>{routes.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select>
      </div>
      <div className="space-y-1">
        <label htmlFor="vehicle_id" className="text-sm font-medium">Veículo (verificado)</label>
        <select id="vehicle_id" name="vehicle_id" className="input" required>{vehicles.map((v) => <option key={v.id} value={v.id}>{v.label} · até {v.seats} vaga(s)</option>)}</select>
      </div>
      <div className="space-y-1">
        <label htmlFor="departs_local" className="text-sm font-medium">Saída (horário de Tocantins)</label>
        <input id="departs_local" name="departs_local" type="datetime-local" className="input" min={minDeparture} required />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label htmlFor="seats_total" className="text-sm font-medium">Vagas</label>
          <input id="seats_total" name="seats_total" type="number" min={1} max={8} defaultValue={3} className="input" required />
        </div>
        <div className="space-y-1">
          <label htmlFor="price" className="text-sm font-medium">Valor por pessoa (R$)</label>
          <input id="price" name="price" inputMode="decimal" className="input" placeholder="0,00" required />
        </div>
      </div>
      <p className="-mt-2 text-xs text-muted">Divisão de custos da viagem que você já vai fazer — não é serviço de transporte.</p>
      <div className="space-y-1">
        <label htmlFor="meeting_point" className="text-sm font-medium">Ponto de encontro</label>
        <input id="meeting_point" name="meeting_point" className="input" placeholder="Ex.: Posto Shell da entrada da cidade" required maxLength={200} />
        <p className="text-xs text-muted">Só aparece para quem tiver a solicitação aprovada.</p>
      </div>
      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">Regras</legend>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="allow_luggage" defaultChecked className="size-5" />Bagagem permitida</label>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="allow_pet" className="size-5" />Aceito pets</label>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="allow_smoking" className="size-5" />Pode fumar</label>
        {canWomenOnly && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="women_only" className="size-5" />Somente mulheres</label>}
      </fieldset>
      <div className="space-y-1">
        <label htmlFor="notes" className="text-sm font-medium">Observações (opcional)</label>
        <textarea id="notes" name="notes" className="input py-2" rows={3} maxLength={500} />
      </div>
      <button className="btn btn-primary" disabled={pending}>{pending ? "Publicando…" : "Publicar carona"}</button>
      {state.error && <p role="alert" className="text-sm font-medium text-danger">{state.error}</p>}
    </form>
  );
}
