"use client";
import { useState } from "react";

export function CopyButton({ text, label = "Copiar código Pix" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn w-full" onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2500); }}>
      {done ? "Copiado!" : label}
    </button>
  );
}
