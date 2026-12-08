import { test, expect } from "@playwright/test";

const ROUTE = "22222222-2222-4222-8222-222222222222";
const stub = "http://127.0.0.1:54399";

test.beforeEach(async () => { await fetch(`${stub}/__reset`); await fetch(`${stub}/__set?seats=2`); });

test("ida e volta: dois trechos independentes e aviso de que a volta nunca é reservada sozinha", async ({ page }) => {
  await page.goto(`/caronas/ida-e-volta?rota=${ROUTE}&ida=2099-12-14&volta=2099-12-16`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ida e volta");
  await expect(page.getByText("Nunca reservamos nem cobramos a volta automaticamente")).toBeVisible();
  const ida = page.getByRole("region", { name: /^Ida/ }), volta = page.getByRole("region", { name: /^Volta/ });
  await expect(ida.getByRole("link", { name: /Itacajá → Palmas/ })).toBeVisible();
  await expect(volta.getByRole("link", { name: /Palmas → Itacajá/ })).toBeVisible();
  // visitante: sem resumo de reservas (não há reserva a mostrar)
  await expect(page.getByText(/Ida confirmada|Nenhum trecho reservado/)).toHaveCount(0);
});

test("busca sem resultado oferece interesse (não reserva) e registra a busca sem dados pessoais", async ({ page }) => {
  await page.goto(`/caronas?rota=${ROUTE}&mulheres=1`);
  await expect(page.getByText("Nenhuma carona encontrada")).toBeVisible();
  await expect(page.getByRole("link", { name: "Entrar para registrar interesse" })).toBeVisible();
  const calls: { fn: string; args: Record<string, unknown> }[] = await (await fetch(`${stub}/__calls`)).json();
  const ev = calls.find((c) => c.fn === "search_events");
  expect(ev).toBeTruthy();
  expect(Object.keys(ev!.args).sort()).toEqual(["desired_date", "results", "route_id"]); // nada de usuário
  expect(ev!.args.results).toBe(0);
});

test("lista de espera: visitante vê 'sem vagas', sem prometer reserva", async ({ page }) => {
  await fetch(`${stub}/__set?seats=0`);
  await page.goto("/v/11111111-1111-4111-8111-111111111111");
  await expect(page.getByText("Sem vagas no momento").first()).toBeVisible();
});

test("rotina, interesses, avisos e cópia exigem login", async ({ page }) => {
  for (const path of ["/conta/rotina", "/conta/interesses", "/conta/avisos", "/conta/viagens/11111111-1111-4111-8111-111111111111/copiar"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/entrar\?next=/);
  }
});
