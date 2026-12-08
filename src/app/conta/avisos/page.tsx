import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { markNotificationsRead } from "@/lib/phase2/actions";

export const metadata = { title: "Avisos" };
export const dynamic = "force-dynamic";

export default async function AvisosPage() {
  const { supabase } = await requireMember("/conta/avisos");
  const { data: items } = await supabase.from("notifications").select("id, title, body, link, read_at, created_at").order("created_at", { ascending: false }).limit(50);
  const unread = (items ?? []).filter((i) => !i.read_at).length;
  const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Araguaina", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="space-y-4 pt-2">
      <h1 className="text-2xl font-bold">Avisos</h1>
      <p className="text-sm text-muted">Avisos dentro do app. Ainda não enviamos e-mail nem WhatsApp automáticos.</p>
      {unread > 0 && <form action={markNotificationsRead}><button className="btn w-full">Marcar tudo como lido ({unread})</button></form>}
      <ul className="space-y-3">
        {(items ?? []).map((n) => (
          <li key={n.id} className={`card space-y-1 ${n.read_at ? "opacity-75" : "border-accent"}`}>
            <p className="font-semibold">{!n.read_at && <span className="sr-only">Não lido: </span>}{n.title}</p>
            {n.body && <p className="text-sm">{n.body}</p>}
            <p className="flex items-center justify-between text-xs text-muted"><span>{when(n.created_at)}</span>{n.link && <Link href={n.link} className="font-semibold text-accent underline">Abrir</Link>}</p>
          </li>
        ))}
      </ul>
      {(items ?? []).length === 0 && <p className="card text-sm text-muted">Nenhum aviso por enquanto.</p>}
    </div>
  );
}
