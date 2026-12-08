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

// Sessão de admin simulada: o stub aceita o token "admin-token" (não é o Supabase real).
async function loginAsAdmin(context: import("@playwright/test").BrowserContext) {
  const session = { access_token: "admin-token", refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 4102444800,
    user: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
  const value = "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");
  await context.addCookies([{ name: "sb-127-auth-token", value, domain: "localhost", path: "/" }]);
}

test("admin: métricas por sentido mostram números, demonstração fora e ressalvas", async ({ page, context }) => {
  await loginAsAdmin(context);
  await page.goto("/admin/metricas?dias=30");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Métricas por sentido");
  await expect(page.getByText("26 registro(s) de demonstração foram deixados de fora")).toBeVisible();
  const card = page.getByRole("article", { name: "Itacajá → Palmas" });
  await expect(card.getByText("Buscas sem resultado")).toBeVisible();
  await expect(card.getByText("5 / 1")).toBeVisible();                   // aceitas / recusadas
  await expect(card.getByText("aceitação 83%", { exact: false })).toBeVisible();
  await expect(card.getByText("67%", { exact: true })).toBeVisible();                      // ocupação 6/9
  await expect(card.getByText("2 de 3 (67%)")).toBeVisible();             // reutilização 7 dias
  await expect(card.getByText(/R\$\s*27,00/)).toBeVisible();              // taxas
  await expect(page.getByRole("article", { name: "Palmas → Itacajá" }).getByText("Sentido inativo")).toBeVisible();
  await expect(page.getByRole("article", { name: "Todos os sentidos" })).toBeVisible();
  await expect(page.getByText("Como ler estes números")).toBeVisible();
  await page.getByRole("link", { name: "Interesses" }).click();
  await expect(page).toHaveURL(/fonte=interesse/);
  await expect(page.getByRole("table").first()).toBeVisible();
});

test("admin: custos listam o lançamento e exigem valor", async ({ page, context }) => {
  await loginAsAdmin(context);
  await page.goto("/admin/custos");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Custos variáveis");
  await expect(page.getByRole("listitem").filter({ hasText: "Hospedagem / servidor" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "servidor" }).getByText(/R\$\s*3,00/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Lançar custo" })).toBeVisible();
});

test("métricas e custos exigem login de admin", async ({ page }) => {
  for (const path of ["/admin/metricas", "/admin/custos"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/entrar\?next=/);
  }
});
