"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { EscudoVerificado } from "./Illustrations";

type Tab = "passageiro" | "motorista";
type Route = { id: string; label: string };

const PASSOS_MOTORISTA = [
  { t: "Entre com seu convite", d: "O piloto é aberto por convite. Entre com Google ou telefone." },
  { t: "Envie identidade e CNH", d: "Fotos dos documentos, guardadas em área privada." },
  { t: "Cadastre o veículo", d: "Placa, modelo, lugares e documento do carro." },
  { t: "Nossa equipe confere", d: "Só depois da aprovação você pode publicar. Ninguém se aprova sozinho." },
  { t: "Publique sua carona", d: "Defina data, lugares e o valor por pessoa. A divisão de custos é sua." },
];

export function HomeChoice({ routes }: { routes: Route[] }) {
  const [tab, setTab] = useState<Tab>("passageiro");
  const id = useId();
  const tabs: { key: Tab; emoji: string; title: string; sub: string }[] = [
    { key: "passageiro", emoji: "🙋", title: "Quero uma carona", sub: "Buscar viagens" },
    { key: "motorista", emoji: "🚗", title: "Quero oferecer uma carona", sub: "Dividir os custos" },
  ];

  return (
    <section aria-label="O que você quer fazer?" className="space-y-3">
      <div role="tablist" aria-label="Escolha seu perfil" className="grid grid-cols-2 gap-3">
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`${id}-tab-${t.key}`}
              aria-selected={active}
              aria-controls={`${id}-panel-${t.key}`}
              tabIndex={active ? 0 : -1}
              onClick={() => setTab(t.key)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight" || e.key === "ArrowLeft") setTab(t.key === "passageiro" ? "motorista" : "passageiro");
              }}
              className={`choice flex min-h-28 flex-col items-start justify-between gap-2 rounded-2xl border-2 p-4 text-left ${
                active ? "choice-active border-transparent" : "border-border bg-surface"
              }`}
            >
              <span className="choice-emoji text-3xl" aria-hidden>{t.emoji}</span>
              <span>
                <span className="block text-base font-extrabold leading-tight">{t.title}</span>
                <span className={`block text-xs ${active ? "opacity-80" : "text-muted"}`}>{t.sub}</span>
              </span>
            </button>
          );
        })}
      </div>

      {tab === "passageiro" ? (
        <div role="tabpanel" id={`${id}-panel-passageiro`} aria-labelledby={`${id}-tab-passageiro`} className="card panel space-y-3">
          <h2 className="text-lg font-bold">Para onde você vai?</h2>
          <form action="/caronas" role="search" className="grid gap-3">
            <label htmlFor={`${id}-rota`} className="text-sm font-medium">Rota</label>
            <select id={`${id}-rota`} name="rota" className="input" defaultValue="">
              <option value="">Todas as rotas</option>
              {routes.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            <label htmlFor={`${id}-data`} className="text-sm font-medium">Data (opcional)</label>
            <input id={`${id}-data`} name="data" type="date" className="input" />
            <button className="btn btn-primary">Buscar carona</button>
          </form>
          <p className="text-xs text-muted">
            Você só paga depois que o motorista aprovar o seu pedido, e o valor fica protegido até o fim da viagem.
          </p>
        </div>
      ) : (
        <div role="tabpanel" id={`${id}-panel-motorista`} aria-labelledby={`${id}-tab-motorista`} className="card panel space-y-3">
          <div className="flex items-center gap-3">
            <EscudoVerificado className="h-14 w-12 flex-none" />
            <h2 className="text-lg font-bold">Todo motorista passa por verificação</h2>
          </div>
          <ol className="space-y-2">
            {PASSOS_MOTORISTA.map((p, i) => (
              <li key={p.t} className="flex gap-3">
                <span className="step-num" aria-hidden>{i + 1}</span>
                <span className="text-sm">
                  <strong className="block">{p.t}</strong>
                  <span className="text-muted">{p.d}</span>
                </span>
              </li>
            ))}
          </ol>
          <Link href="/viagens/nova" className="btn btn-primary">Quero oferecer uma carona</Link>
          <p className="text-xs text-muted">
            Carona com divisão de custos entre pessoas que já vão viajar. Não é transporte profissional.
          </p>
        </div>
      )}
    </section>
  );
}
