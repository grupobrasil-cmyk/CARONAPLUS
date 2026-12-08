import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { routeLabel } from "@/lib/domain/routes";
import { minLocalInput } from "@/lib/domain/datetime";
import { PublishForm } from "./Form";

export const metadata = { title: "Oferecer carona" };

export default async function NovaViagemPage() {
  const { supabase, user, profile } = await requireMember("/viagens/nova");
  const [{ data: routes }, { data: vers }, { data: vehicles }] = await Promise.all([
    supabase.from("routes").select("id, origin, destination").eq("active", true).order("origin"),
    supabase.from("verifications").select("kind, status, vehicle_id").eq("user_id", user.id).eq("status", "verified"),
    supabase.from("vehicles").select("id, brand, model, color, seats").eq("owner_id", user.id),
  ]);
  const { data: pix } = await supabase.from("profiles").select("pix_key").eq("id", user.id).single();
  const ok = (k: string) => (vers ?? []).some((v) => v.kind === k);
  const verifiedVehicles = (vehicles ?? []).filter((v) => (vers ?? []).some((x) => x.kind === "vehicle" && x.vehicle_id === v.id));

  const checklist = [
    { done: ok("identity"), text: "Identidade verificada", href: "/conta/verificacoes" },
    { done: ok("cnh"), text: "CNH conferida", href: "/conta/verificacoes" },
    { done: verifiedVehicles.length > 0, text: "Veículo com documento conferido", href: "/conta/veiculos" },
    { done: (routes ?? []).length > 0, text: "Há sentido ativo no piloto", href: "" },
  ];
  const ready = checklist.every((c) => c.done);

  return (
    <div className="space-y-5 pt-2">
      <h1 className="text-2xl font-bold">Oferecer carona</h1>
      {!ready ? (
        <section className="card space-y-3" aria-label="Requisitos">
          <p className="text-sm">Para publicar, você precisa ter:</p>
          <ul className="space-y-2 text-sm">
            {checklist.map((c) => (
              <li key={c.text} className="flex items-center gap-2">
                <span aria-hidden>{c.done ? "✔" : "…"}</span>
                {c.done || !c.href ? c.text : <Link href={c.href} className="underline">{c.text}</Link>}
                <span className="sr-only">{c.done ? " (ok)" : " (pendente)"}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <>
        {!pix?.pix_key && <p role="status" className="card text-sm">Cadastre sua <Link className="underline" href="/conta/perfil">chave Pix</Link> para receber o repasse quando concluir a viagem.</p>}
        <PublishForm
          routes={(routes ?? []).map((r) => ({ id: r.id, label: routeLabel(r) }))}
          vehicles={verifiedVehicles.map((v) => ({ id: v.id, label: `${v.brand} ${v.model} ${v.color}`, seats: v.seats }))}
          canWomenOnly={profile.gender === "feminino"}
          minDeparture={minLocalInput()}
        />
        </>
      )}
    </div>
  );
}
