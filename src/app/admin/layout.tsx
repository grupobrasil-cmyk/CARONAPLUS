import Link from "next/link";
import { requireAdmin } from "@/lib/auth";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdmin();
  const links = [
    ["/admin", "Resumo"],
    ["/admin/verificacoes", "Verificações"],
    ["/admin/rotas", "Rotas"],
    ["/admin/convites", "Convites"],
    ["/admin/pagamentos", "Pagamentos"],
    ["/admin/metricas", "Métricas"],
    ["/admin/custos", "Custos"],
    ["/admin/denuncias", "Denúncias"],
  ] as const;
  return (
    <div className="space-y-4 pt-2">
      <nav aria-label="Administração" className="flex gap-2 overflow-x-auto pb-1">
        {links.map(([href, label]) => (
          <Link key={href} href={href} className="btn whitespace-nowrap !min-h-10 text-sm">{label}</Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
