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
