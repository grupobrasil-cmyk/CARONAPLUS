"use client";
import { useActionState, useState } from "react";
import { copyTrip, type CopyState } from "@/lib/phase2/actions";

type Row = { key: number; when: string; seats: string; price: string };
const MAX = 8;

export function CopyForm({ source, suggestions, min, seats, priceCents }: { source: string; suggestions: string[]; min: string; seats: number; priceCents: number }) {
  const [state, action, pending] = useActionState<CopyState, FormData>(copyTrip, {});
  const [rows, setRows] = useState<Row[]>([{ key: 1, when: "", seats: "", price: "" }]);
  const [next, setNext] = useState(2);
  const add = () => { if (rows.length < MAX) { setRows([...rows, { key: next, when: "", seats: "", price: "" }]); setNext(next + 1); } };
  const suggest = () => { setRows(suggestions.slice(0, MAX).map((w, i) => ({ key: next + i, when: w, seats: "", price: "" }))); setNext(next + suggestions.length); };
  const set = (key: number, patch: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const priceHint = (priceCents / 100).toFixed(2).replace(".", ",");
  return (
    <form action={action} className="card grid gap-4">
      <input type="hidden" name="source" value={source} />
      {suggestions.length > 0 && <button type="button" onClick={suggest} className="btn">Sugerir as próximas {suggestions.length} semanas (mesmo dia e hora)</button>}
      <ol className="space-y-4">
        {rows.map((r, i) => (
          <li key={r.key} className="space-y-2 rounded-xl border border-border p-3">
            <div className="flex items-center justify-between"><p className="text-sm font-semibold">Data {i + 1}</p>
              {rows.length > 1 && <button type="button" className="text-sm underline" onClick={() => setRows(rows.filter((x) => x.key !== r.key))}>Remover<span className="sr-only"> data {i + 1}</span></button>}</div>
            <label className="block text-sm font-medium" htmlFor={`when-${r.key}`}>Saída (horário de Tocantins)</label>
            <input id={`when-${r.key}`} name="when" type="datetime-local" min={min} className="input" value={r.when} onChange={(e) => set(r.key, { when: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <div><label className="block text-sm font-medium" htmlFor={`seats-${r.key}`}>Vagas</label>
                <input id={`seats-${r.key}`} name="seats" type="number" min={1} max={8} className="input" placeholder={String(seats)} value={r.seats} onChange={(e) => set(r.key, { seats: e.target.value })} /></div>
              <div><label className="block text-sm font-medium" htmlFor={`price-${r.key}`}>Valor (R$)</label>
                <input id={`price-${r.key}`} name="price" inputMode="decimal" className="input" placeholder={priceHint} value={r.price} onChange={(e) => set(r.key, { price: e.target.value })} /></div>
            </div>
          </li>
        ))}
      </ol>
      {rows.length < MAX && <button type="button" onClick={add} className="btn">Adicionar outra data</button>}
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="confirm" className="mt-1 size-5" required />Revisei as datas, horários, vagas e valores. Entendo que cada data será publicada como uma viagem separada.</label>
      <button className="btn btn-primary" disabled={pending}>{pending ? "Publicando…" : "Publicar cópias"}</button>
      <p className="text-xs text-muted">Tudo ou nada: se uma data não puder ser publicada (ex.: outra viagem sua a menos de 2 h), nenhuma é criada.</p>
      {state.error && <p role="alert" className="text-sm font-medium text-danger">{state.error}</p>}
    </form>
  );
}
