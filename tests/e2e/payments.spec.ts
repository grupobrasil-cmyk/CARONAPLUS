import { test, expect } from "@playwright/test";

const STUB = "http://127.0.0.1:54399";
const calls = async () => (await (await fetch(`${STUB}/__calls`)).json()) as { fn: string; args: Record<string, unknown> }[];
test.beforeEach(async () => { await fetch(`${STUB}/__reset`); });

test("webhook Pix recusa chamadas sem token ou com token errado", async ({ request }) => {
  const body = { type: "paid", providerRef: "fake_1" };
  expect((await request.post("/api/webhooks/pix", { data: body })).status()).toBe(401);
  expect((await request.post("/api/webhooks/pix", { data: body, headers: { "x-webhook-token": "errado" } })).status()).toBe(401);
  expect((await calls()).filter((c) => c.fn === "confirm_payment")).toHaveLength(0);
});

test("webhook Pix autenticado confirma o pagamento no banco", async ({ request }) => {
  const res = await request.post("/api/webhooks/pix", { data: { type: "paid", providerRef: "fake_1" }, headers: { "x-webhook-token": "tok-e2e" } });
  expect(res.status()).toBe(200);
  expect(await calls()).toContainEqual({ fn: "confirm_payment", args: { p_ref: "fake_1" } });
});

test("webhook ignora eventos que não são pagamento", async ({ request }) => {
  const res = await request.post("/api/webhooks/pix", { data: { type: "refunded", providerRef: "fake_1" }, headers: { "x-webhook-token": "tok-e2e" } });
  expect(res.status()).toBe(200);
  expect((await calls()).filter((c) => c.fn === "confirm_payment")).toHaveLength(0);
});

test("cron exige segredo e roda expiração", async ({ request }) => {
  expect((await request.get("/api/cron/maintenance")).status()).toBe(401);
  expect((await request.get("/api/cron/maintenance", { headers: { authorization: "Bearer errado" } })).status()).toBe(401);
  const ok = await request.get("/api/cron/maintenance", { headers: { authorization: "Bearer cron-e2e" } });
  expect(ok.status()).toBe(200);
  expect((await ok.json()).expired).toBe(3);
  expect((await calls()).map((c) => c.fn)).toContain("expire_stale_bookings");
});

test("página pública: anônimo vê convite a entrar, nunca formulário de reserva", async ({ page }) => {
  await page.goto("/v/11111111-1111-4111-8111-111111111111");
  await expect(page.getByRole("link", { name: "Entrar para solicitar vaga" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Solicitar vaga" })).toHaveCount(0);
  await page.goto("/conta/reservas");
  await expect(page).toHaveURL(/\/entrar\?next=/);
});
