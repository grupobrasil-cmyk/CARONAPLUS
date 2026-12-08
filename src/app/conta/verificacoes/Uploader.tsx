"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { documentPath, validateDocument } from "@/lib/domain/documents";

type Props = {
  uid: string;
  kind: "identity" | "cnh" | "vehicle";
  vehicleId?: string;
  slots: { id: string; label: string }[];
  disabled?: boolean;
};

export function Uploader({ uid, kind, vehicleId, slots, disabled }: Props) {
  const router = useRouter();
  const [files, setFiles] = useState<Record<string, File | undefined>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    for (const s of slots) {
      const f = files[s.id];
      if (!f) return setMsg({ type: "err", text: `Falta: ${s.label}.` });
      const bad = validateDocument(f);
      if (bad) return setMsg({ type: "err", text: `${s.label}: ${bad}` });
    }
    setBusy(true);
    const supabase = createClient();
    const paths: string[] = [];
    for (const s of slots) {
      const f = files[s.id]!;
      const path = documentPath(uid, kind, s.id, f.type, crypto.randomUUID());
      const { error } = await supabase.storage.from("documents").upload(path, f, { contentType: f.type, upsert: false });
      if (error) { setBusy(false); return setMsg({ type: "err", text: "Falha no envio. Tente novamente." }); }
      paths.push(path);
    }
    const { error } = await supabase.rpc("submit_verification", { p_kind: kind, p_vehicle_id: vehicleId ?? null, p_paths: paths });
    setBusy(false);
    if (error) return setMsg({ type: "err", text: error.message.includes("already_verified") ? "Já verificado." : "Não foi possível registrar o envio." });
    setMsg({ type: "ok", text: "Enviado! Nossa equipe vai analisar." });
    setFiles({});
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {slots.map((s) => (
        <div key={s.id} className="space-y-1">
          <label htmlFor={`${kind}-${vehicleId ?? ""}-${s.id}`} className="text-sm font-medium">{s.label}</label>
          <input id={`${kind}-${vehicleId ?? ""}-${s.id}`} type="file" accept="image/jpeg,image/png,image/webp,application/pdf"
            capture={s.id === "selfie" ? "user" : undefined} className="input py-2" disabled={disabled || busy}
            onChange={(e) => setFiles((p) => ({ ...p, [s.id]: e.target.files?.[0] }))} />
        </div>
      ))}
      <button className="btn btn-primary w-full" disabled={disabled || busy}>{busy ? "Enviando…" : "Enviar para análise"}</button>
      {msg && <p role={msg.type === "err" ? "alert" : "status"} className={`text-sm font-medium ${msg.type === "err" ? "text-danger" : "text-accent"}`}>{msg.text}</p>}
    </form>
  );
}
