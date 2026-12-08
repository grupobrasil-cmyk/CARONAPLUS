import { requireMember } from "@/lib/auth";
import { formatBrPhone } from "@/lib/domain/phone";
import { tripErrorMessage } from "@/lib/domain/trip-errors";
import { Flash } from "@/components/Flash";
import { addEmergencyContact, removeEmergencyContact, unblockUser } from "@/lib/trips/actions";

export const metadata = { title: "Segurança" };

export default async function SegurancaPage({ searchParams }: PageProps<"/conta/seguranca">) {
  const sp = await searchParams;
  const { supabase, user } = await requireMember("/conta/seguranca");
  const [{ data: contacts }, { data: blocks }] = await Promise.all([
    supabase.from("emergency_contacts").select("id, name, phone").eq("user_id", user.id).order("created_at"),
    supabase.from("my_blocks").select("blocked_id, display_name"),
  ]);
  return (
    <div className="space-y-6 pt-2">
      <h1 className="text-2xl font-black">Segurança</h1>
      <Flash ok={sp.ok ? "Salvo." : undefined} error={typeof sp.erro === "string" ? tripErrorMessage(sp.erro) : undefined} />
      <section className="card space-y-3" aria-labelledby="ec">
        <h2 id="ec" className="text-lg font-bold">Contatos de emergência</h2>
        <p className="text-sm text-muted">Se você acionar o SOS numa viagem, preparamos uma mensagem com sua localização, o carro e a placa para estes contatos. Até 5 pessoas.</p>
        <ul className="space-y-2">
          {(contacts ?? []).map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
              <span><strong>{c.name}</strong> · {formatBrPhone(c.phone)}</span>
              <form action={removeEmergencyContact}><input type="hidden" name="id" value={c.id} /><button className="btn !min-h-10 text-xs" aria-label={`Remover ${c.name}`}>Remover</button></form>
            </li>
          ))}
          {(contacts ?? []).length === 0 && <li className="text-sm text-muted">Nenhum contato cadastrado.</li>}
        </ul>
        <form action={addEmergencyContact} className="grid gap-2">
          <input name="name" className="input" placeholder="Nome (ex.: Mãe)" required aria-label="Nome do contato" maxLength={60} />
          <input name="phone" className="input" inputMode="tel" placeholder="(63) 99999-0000" required aria-label="Telefone do contato" />
          <button className="btn btn-primary">Adicionar contato</button>
        </form>
      </section>
      <section className="card space-y-3" aria-labelledby="bl">
        <h2 id="bl" className="text-lg font-bold">Pessoas bloqueadas</h2>
        {(blocks ?? []).length === 0 && <p className="text-sm text-muted">Você não bloqueou ninguém.</p>}
        {(blocks ?? []).map((b) => (
          <form key={b.blocked_id} action={unblockUser} className="flex items-center justify-between text-sm">
            <span>{b.display_name ?? "Usuário"}</span><input type="hidden" name="blocked_id" value={b.blocked_id} /><button className="btn !min-h-10 text-xs">Desbloquear</button>
          </form>
        ))}
      </section>
    </div>
  );
}
