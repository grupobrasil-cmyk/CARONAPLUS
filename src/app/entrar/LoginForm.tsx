"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { formatBrPhone, normalizeBrPhone } from "@/lib/domain/phone";

/** Só aceita caminhos internos (evita open redirect). */
function safeNext(n: string | null): string {
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/conta";
}

// O login por SMS só aparece quando o provedor de SMS estiver configurado no Supabase (NEXT_PUBLIC_SMS_LOGIN=1).
const SMS_LOGIN = process.env.NEXT_PUBLIC_SMS_LOGIN === "1";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [phone, setPhone] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isSupabaseConfigured()) {
    return <p role="alert" className="card text-sm">Login indisponível: servidor ainda não configurado.</p>;
  }

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const normalized = normalizeBrPhone(phoneInput);
    if (!normalized) return setError("Informe um celular válido com DDD, ex.: (63) 99999-0000.");
    setBusy(true);
    const { error } = await createClient().auth.signInWithOtp({ phone: normalized });
    setBusy(false);
    if (error) return setError("Não foi possível enviar o código. Tente novamente em instantes.");
    setPhone(normalized);
    setStep("code");
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!phone || !/^\d{6}$/.test(code)) return setError("Digite o código de 6 dígitos.");
    setBusy(true);
    const { error } = await createClient().auth.verifyOtp({ phone, token: code, type: "sms" });
    setBusy(false);
    if (error) return setError("Código inválido ou expirado.");
    router.replace(next);
    router.refresh();
  }

  async function google() {
    setError(null);
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) setError("Não foi possível entrar com o Google.");
  }

  const googleBtn = <button type="button" className="btn btn-primary w-full" onClick={google}>Continuar com Google</button>;

  if (!SMS_LOGIN) {
    return (
      <div className="space-y-3">
        {googleBtn}
        {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
        <p className="text-xs text-muted">Login por celular (SMS) em breve.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {step === "phone" ? (
        <form onSubmit={sendCode} className="card space-y-3" noValidate>
          <label htmlFor="tel" className="block text-sm font-medium">Celular (com DDD)</label>
          <input id="tel" className="input" type="tel" inputMode="tel" autoComplete="tel-national"
            placeholder="(63) 99999-0000" value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)} />
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Enviando…" : "Receber código por SMS"}</button>
        </form>
      ) : (
        <form onSubmit={verify} className="card space-y-3" noValidate>
          <p className="text-sm text-muted">Enviamos um código para {phone ? formatBrPhone(phone) : ""}.</p>
          <label htmlFor="otp" className="block text-sm font-medium">Código de 6 dígitos</label>
          <input id="otp" className="input tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Verificando…" : "Entrar"}</button>
          <button type="button" className="btn w-full" onClick={() => { setStep("phone"); setCode(""); }}>Trocar número</button>
        </form>
      )}
      <div className="flex items-center gap-3 text-xs text-muted"><hr className="flex-1 border-border" />ou<hr className="flex-1 border-border" /></div>
      <button type="button" className="btn w-full" onClick={google}>Continuar com Google</button>
      {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}
