import { blockUser, reportUser } from "@/lib/trips/actions";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";

const REASONS = ["Comportamento inadequado", "Direção perigosa", "Assédio ou desrespeito", "Cobrança fora do combinado", "Não compareceu / atraso", "Outro"];

export function ReportBlock({ bookingId, backTo, who }: { bookingId: string; backTo: string; who: string }) {
  return (
    <details className="card text-sm">
      <summary className="cursor-pointer font-bold">Denunciar ou bloquear {who}</summary>
      <form action={reportUser} className="mt-3 space-y-2">
        <input type="hidden" name="id" value={bookingId} /><input type="hidden" name="back" value={backTo} />
        <label htmlFor={`r-${bookingId}`} className="font-medium">Motivo da denúncia</label>
        <select id={`r-${bookingId}`} name="reason" className="input">{REASONS.map((r) => <option key={r}>{r}</option>)}</select>
        <textarea name="details" className="input py-2" rows={3} maxLength={2000} placeholder="O que aconteceu? (opcional)" aria-label="Detalhes" />
        <button className="btn w-full">Enviar denúncia à equipe</button>
      </form>
      <form action={blockUser} className="mt-3">
        <input type="hidden" name="id" value={bookingId} /><input type="hidden" name="back" value={backTo} />
        <ConfirmSubmit message={`Bloquear ${who}? Vocês não poderão mais reservar um com o outro.`} className="btn w-full">Bloquear {who}</ConfirmSubmit>
      </form>
    </details>
  );
}
