import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { VERIFICATION_SLOTS } from "@/lib/domain/documents";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { Uploader } from "./Uploader";

export const metadata = { title: "Verificações" };

const STATUS: Record<string, string> = {
  pending: "Em análise",
  verified: "Verificado",
  rejected: "Recusado — reenvie",
  revoked: "Revogado — reenvie",
};

type BlockProps = {
  uid: string;
  kind: "identity" | "cnh" | "vehicle";
  vehicleId?: string;
  subtitle?: string;
  v?: { status: string; review_note: string | null };
  profileIncomplete: boolean;
};

function Block({ uid, kind, vehicleId, subtitle, v, profileIncomplete }: BlockProps) {
  const cfg = VERIFICATION_SLOTS[kind];
  return (
    <section className="card space-y-3" aria-label={cfg.title}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{cfg.title}{subtitle ? ` · ${subtitle}` : ""}</h2>
        <VerifiedBadge label={v ? STATUS[v.status] : "Não enviado"} verified={v?.status === "verified"} />
      </div>
      <p className="text-sm text-muted">{cfg.help}</p>
      {v?.review_note && v.status !== "verified" && <p className="text-sm text-danger">Motivo: {v.review_note}</p>}
      {v?.status === "verified" ? null : v?.status === "pending" ? (
        <p className="text-sm text-muted">Recebemos seus documentos. Você será liberado após a análise.</p>
      ) : (
        <Uploader uid={uid} kind={kind} vehicleId={vehicleId} slots={cfg.slots} disabled={profileIncomplete} />
      )}
    </section>
  );
}

export default async function VerificacoesPage() {
  const { supabase, user, profile } = await requireMember("/conta/verificacoes");
  const [{ data: vers }, { data: vehicles }] = await Promise.all([
    supabase.from("verifications").select("kind, status, vehicle_id, review_note").eq("user_id", user.id),
    supabase.from("vehicles").select("id, brand, model, plate").eq("owner_id", user.id).order("created_at"),
  ]);
  const find = (kind: string, vehicleId?: string) => (vers ?? []).find((v) => v.kind === kind && (v.vehicle_id ?? undefined) === vehicleId);
  const profileIncomplete = !profile.full_name || !profile.phone;
  const block = (kind: "identity" | "cnh" | "vehicle", vehicleId?: string, subtitle?: string) => (
    <Block key={`${kind}-${vehicleId ?? ""}`} uid={user.id} kind={kind} vehicleId={vehicleId} subtitle={subtitle} v={find(kind, vehicleId)} profileIncomplete={profileIncomplete} />
  );

  return (
    <div className="space-y-6 pt-4">
      <h1 className="text-2xl font-bold">Verificações</h1>
      <p className="text-sm text-muted">Seus documentos ficam em armazenamento privado e só a equipe de verificação os vê. Cada acesso é registrado.</p>
      {profileIncomplete && (
        <p role="alert" className="card text-sm">Antes de enviar, complete seu <Link className="underline" href="/conta/perfil">perfil</Link> (nome completo e celular).</p>
      )}
      {block("identity")}
      <h2 className="pt-2 text-sm font-semibold uppercase tracking-wide text-muted">Para oferecer caronas</h2>
      {block("cnh")}
      {(vehicles ?? []).length === 0 ? (
        <p className="card text-sm">Cadastre um <Link className="underline" href="/conta/veiculos">veículo</Link> para enviar o documento dele.</p>
      ) : (
        (vehicles ?? []).map((v) => block("vehicle", v.id, `${v.brand} ${v.model}`))
      )}
    </div>
  );
}
