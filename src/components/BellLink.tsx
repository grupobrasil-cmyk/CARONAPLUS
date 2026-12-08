"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Contagem de avisos não lidos (só quando há sessão). Qualquer falha simplesmente não mostra o contador. */
export function BellLink() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const supabase = createClient();
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        const { count: n } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
        if (alive) setCount(n ?? 0);
      } catch { /* sem sessão/rede: segue sem contador */ }
    })();
    return () => { alive = false; };
  }, []);
  if (count === null) return null;
  return (
    <Link href="/conta/avisos" className="py-3 hover:underline" aria-label={count > 0 ? `Avisos: ${count} não lido(s)` : "Avisos"}>
      Avisos{count > 0 && <span className="ml-1 rounded-full bg-brand px-2 py-0.5 text-xs text-brand-fg" aria-hidden>{count}</span>}
    </Link>
  );
}
