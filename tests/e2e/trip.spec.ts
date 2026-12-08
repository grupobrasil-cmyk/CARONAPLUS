import { test, expect } from "@playwright/test";

const TRIP = "11111111-1111-4111-8111-111111111111";
const setSeats = (n: number) => fetch(`http://127.0.0.1:54399/__set?seats=${n}`);

test.beforeEach(async () => { await setSeats(2); });

test("página pública mostra só dados permitidos, sem login", async ({ page }) => {
  await page.goto(`/v/${TRIP}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Itacajá → Palmas");
  await expect(page.getByText("Davi", { exact: true })).toBeVisible();
  await expect(page.getByText("2 de 3 vagas")).toBeVisible();
  await expect(page.getByText(/R\$\s*90,00/).first()).toBeVisible();
  await expect(page.getByText("Argo", { exact: false })).toBeVisible();
  const body = await page.locator("body").innerText();
  expect(body).not.toMatch(/placa|\+55|telefone:|CPF/i);
  const login = page.getByRole("link", { name: "Entrar para solicitar vaga" });
  await expect(login).toHaveAttribute("href", `/entrar?next=${encodeURIComponent(`/v/${TRIP}`)}`);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /Itacajá → Palmas/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("compartilhar no WhatsApp usa a disponibilidade do momento do clique", async ({ page }) => {
  await page.goto(`/v/${TRIP}`);
  await setSeats(1); // alguém reservou depois que a página abriu
  let shared = "";
  await page.route("https://wa.me/**", async (route) => { shared = route.request().url(); await route.fulfill({ status: 200, body: "ok" }); });
  await page.getByRole("link", { name: "Compartilhar no WhatsApp" }).click();
  await expect.poll(() => shared).toContain("wa.me");
  const text = decodeURIComponent(new URL(shared).searchParams.get("text") ?? "");
  expect(text).toContain("Itacajá → Palmas");
  expect(text).toContain("1 vaga disponível agora");
  expect(text).toContain(`/v/${TRIP}`);
  expect(text).toContain("Confirme a disponibilidade");
  expect(new URL(shared).pathname).toBe("/"); // sem número de telefone
});

test("oferta inexistente mostra página amigável (404)", async ({ page }) => {
  const res = await page.goto("/v/99999999-9999-4999-8999-999999999999");
  expect(res?.status()).toBe(404);
  await expect(page.getByText("Página ou oferta indisponível")).toBeVisible();
  const bad = await page.goto("/v/nao-e-uuid");
  expect(bad?.status()).toBe(404);
});

test("busca lista a carona e filtro só mulheres a esconde", async ({ page }) => {
  await page.goto("/caronas");
  await expect(page.getByRole("link", { name: /Itacajá → Palmas/ })).toBeVisible();
  await page.goto("/caronas?mulheres=1");
  await expect(page.getByText("Nenhuma carona encontrada")).toBeVisible();
});

test("rotas privadas redirecionam ao login", async ({ page }) => {
  for (const path of ["/viagens/nova", "/conta/viagens", "/admin"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/entrar\?next=/);
  }
});
