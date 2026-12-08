import { rateBooking } from "@/lib/trips/actions";

export function RatingForm({ bookingId, backTo, who }: { bookingId: string; backTo: string; who: string }) {
  return (
    <form action={rateBooking} className="card space-y-3">
      <input type="hidden" name="id" value={bookingId} /><input type="hidden" name="back" value={backTo} />
      <h2 className="text-lg font-bold">Avaliar {who}</h2>
      <fieldset className="flex gap-2">
        <legend className="sr-only">Nota de 1 a 5</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="flex-1">
            <input type="radio" name="score" value={n} required defaultChecked={n === 5} className="peer sr-only" />
            <span className="btn peer-checked:bg-brand peer-checked:text-brand-fg peer-focus-visible:outline peer-focus-visible:outline-2">{n}★</span>
          </label>
        ))}
      </fieldset>
      <input name="comment" className="input" placeholder="Comentário (opcional)" maxLength={500} aria-label="Comentário" />
      <button className="btn btn-primary w-full">Enviar avaliação</button>
    </form>
  );
}
