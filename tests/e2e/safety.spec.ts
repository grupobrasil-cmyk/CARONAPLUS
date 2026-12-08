import { test, expect } from "@playwright/test";

const TOKEN = "abcdef0123456789abcdef0123456789";

test("link de acompanhamento mostra viagem, carro, placa e localização — sem telefone", async ({ page }) => {
  await page.goto(`/acompanhar/${TOKEN}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Itacajá → Palmas");
  await expect(page.getByText("Ana compartilhou esta viagem com você")).toBeVisible();
  await expect(page.getByText("ABC1D23")).toBeVisible();
  await expect(page.getByText("Em andamento")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver no mapa" })).toHaveAttribute("href", /openstreetmap\.org.*mlat=-10\.2/);
  expect(await page.locator("body").innerText()).not.toMatch(/\+55|\(\d{2}\) \d{4,5}-\d{4}/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("token inválido ou expirado mostra 'link indisponível'", async ({ page }) => {
  await page.goto("/acompanhar/00000000000000000000000000");
  await expect(page.getByText("Link indisponível")).toBeVisible();
  await page.goto("/acompanhar/lixo");
  await expect(page.getByText("Link indisponível")).toBeVisible();
});

test("novas áreas privadas exigem login", async ({ page }) => {
  for (const p of ["/conta/seguranca", "/conta/reservas", "/admin/pagamentos"]) {
    await page.goto(p);
    await expect(page).toHaveURL(/\/entrar\?next=/);
  }
});

test("marca carona+: título, manifest e logo acessível", async ({ page, request }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/carona\+/);
  await expect(page.getByRole("img", { name: "carona+" }).first()).toBeVisible();
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.short_name).toBe("carona+");
  expect(m.theme_color).toBe("#ff5c45");
});
