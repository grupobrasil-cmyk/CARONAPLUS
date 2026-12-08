import { test, expect } from "@playwright/test";

test("início: duas escolhas (carona / oferecer) e fluxo de verificação do motorista", async ({ page }) => {
  await page.goto("/");
  const tab = (n: RegExp) => page.getByRole("tab", { name: n });
  await expect(tab(/Quero uma carona/)).toHaveAttribute("aria-selected", "true");
  // painel do passageiro: busca por rota e data
  const painel = page.getByRole("tabpanel");
  await expect(painel.getByRole("heading", { name: "Para onde você vai?" })).toBeVisible();
  await painel.getByLabel("Rota").selectOption({ index: 1 });
  await painel.getByRole("button", { name: "Buscar carona" }).click();
  await expect(page).toHaveURL(/\/caronas\?rota=/);

  // painel do motorista: explica a verificação e leva ao cadastro
  await page.goto("/");
  await tab(/Quero oferecer uma carona/).click();
  await expect(tab(/Quero oferecer uma carona/)).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Nossa equipe confere")).toBeVisible();
  await expect(page.getByText("Ninguém se aprova sozinho", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "Quero oferecer uma carona" }).click();
  await expect(page).toHaveURL(/\/entrar\?next=%2Fviagens%2Fnova/);   // visitante vai entrar antes de cadastrar
});

test("início: teclado troca de aba (setas)", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: /Quero uma carona/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: /Quero oferecer uma carona/ })).toHaveAttribute("aria-selected", "true");
});

test("login de passageiro e de motorista: contexto certo, só Google enquanto não há SMS", async ({ page }) => {
  await page.goto("/entrar");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Entrar");
  await expect(page.getByText("Para só ver as caronas disponíveis, não precisa de login.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continuar com Google" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Receber código por SMS" })).toHaveCount(0);   // SMS não configurado: não mostra caminho quebrado

  await page.goto("/entrar?next=%2Fviagens%2Fnova");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Entrar para oferecer carona");
  await expect(page.getByText("Nossa equipe confere tudo antes de você publicar.")).toBeVisible();

  await page.goto("/entrar?erro=oauth");
  await expect(page.getByText("Não foi possível concluir o login.")).toBeVisible();
});

test("convite preserva o destino e ignora destino externo", async ({ page, context }) => {
  const session = { access_token: "admin-token", refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 4102444800,
    user: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
  await context.addCookies([{ name: "sb-127-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" }]);
  await page.goto("/convite?next=%2Fviagens%2Fnova");
  await expect(page.locator('input[name="next"]')).toHaveValue("/viagens/nova");
  await page.goto("/convite?next=https%3A%2F%2Fmal.example");
  await expect(page.locator('input[name="next"]')).toHaveValue("");
  await page.goto("/convite?next=%2F%2Fmal.example");
  await expect(page.locator('input[name="next"]')).toHaveValue("");
});

test("início: ilustrações acessíveis (carro com pessoas, escudo de verificação)", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("img", { name: /pessoas sorrindo dentro de um carro/ })).toBeVisible();
  await expect(page.getByRole("img", { name: /Escudo com visto/ }).first()).toBeVisible();
});
