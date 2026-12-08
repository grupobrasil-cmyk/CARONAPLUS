import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { Flash } from "@/components/Flash";

export const metadata = { title: "Meus veículos" };

const PLATE = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/; // antiga (ABC1234) e Mercosul (ABC1D23)

async function add(formData: FormData) {
  "use server";
  const { supabase, user } = await requireMember("/conta/veiculos");
  const plate = String(formData.get("plate") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const brand = String(formData.get("brand") ?? "").trim();
  const model = String(formData.get("model") ?? "").trim();
  const color = String(formData.get("color") ?? "").trim();
  const year = Number(formData.get("year"));
  const seats = Number(formData.get("seats"));
  if (!PLATE.test(plate)) redirect("/conta/veiculos?erro=placa");
  if (!brand || !model || !color) redirect("/conta/veiculos?erro=campos");
  if (!Number.isInteger(year) || year < 1990 || year > new Date().getFullYear() + 1) redirect("/conta/veiculos?erro=ano");
  if (!Number.isInteger(seats) || seats < 1 || seats > 8) redirect("/conta/veiculos?erro=vagas");
  const { error } = await supabase.from("vehicles").insert({ owner_id: user.id, brand, model, color, plate, year, seats });
  redirect(error ? "/conta/veiculos?erro=salvar" : "/conta/veiculos?ok=1");
}

async function remove(formData: FormData) {
  "use server";
  const { supabase } = await requireMember("/conta/veiculos");
  const { error } = await supabase.from("vehicles").delete().eq("id", String(formData.get("id")));
  redirect(error ? "/conta/veiculos?erro=remover" : "/conta/veiculos?ok=1");
}

const ERROS: Record<string, string> = {
  placa: "Placa inválida (ex.: ABC1D23).",
  campos: "Preencha marca, modelo e cor.",
  ano: "Ano inválido.",
  vagas: "Vagas para passageiros: de 1 a 8.",
  salvar: "Não foi possível salvar o veículo.",
  remover: "Não foi possível remover (há viagens associadas?).",
};

export default async function VeiculosPage({ searchParams }: PageProps<"/conta/veiculos">) {
  const sp = await searchParams;
  const { supabase, user } = await requireMember("/conta/veiculos");
  const { data: vehicles } = await supabase.from("vehicles").select("id, brand, model, color, plate, year, seats").eq("owner_id", user.id).order("created_at");

  return (
    <div className="space-y-6 pt-4">
      <h1 className="text-2xl font-bold">Meus veículos</h1>
      <Flash ok={sp.ok ? "Salvo." : undefined} error={typeof sp.erro === "string" ? ERROS[sp.erro] : undefined} />
      <ul className="space-y-3">
        {(vehicles ?? []).map((v) => (
          <li key={v.id} className="card flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold">{v.brand} {v.model} · {v.color}</p>
              <p className="text-sm text-muted">Placa {v.plate} · {v.year} · {v.seats} vaga(s)</p>
            </div>
            <form action={remove}><input type="hidden" name="id" value={v.id} /><button className="btn" aria-label={`Remover ${v.model}`}>Remover</button></form>
          </li>
        ))}
        {(vehicles ?? []).length === 0 && <li className="text-sm text-muted">Nenhum veículo cadastrado.</li>}
      </ul>
      <form action={add} className="card grid gap-3">
        <h2 className="text-lg font-semibold">Adicionar veículo</h2>
        <p className="text-xs text-muted">A placa completa é privada: só a equipe de verificação a vê.</p>
        <input name="brand" className="input" placeholder="Marca (ex.: Fiat)" required aria-label="Marca" />
        <input name="model" className="input" placeholder="Modelo (ex.: Argo)" required aria-label="Modelo" />
        <input name="color" className="input" placeholder="Cor" required aria-label="Cor" />
        <input name="plate" className="input uppercase" placeholder="Placa" required aria-label="Placa" maxLength={8} />
        <div className="grid grid-cols-2 gap-3">
          <input name="year" className="input" inputMode="numeric" placeholder="Ano" required aria-label="Ano" />
          <input name="seats" className="input" inputMode="numeric" placeholder="Vagas p/ passageiros" required aria-label="Vagas para passageiros" />
        </div>
        <button className="btn btn-primary">Adicionar</button>
      </form>
    </div>
  );
}
