import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { FakePixProvider } from "./fake";
import { AsaasSandboxProvider } from "./asaas";
import { UnauthorizedWebhook } from "./provider";

describe("FakePixProvider", () => {
  const p = new FakePixProvider("segredo");
  it("cria cobrança com referência única", async () => {
    const a = await p.createPixCharge({ bookingId: "b", amountCents: 9000, description: "x", dueDate: "2026-12-14", payerName: "Ana" });
    const b = await p.createPixCharge({ bookingId: "b", amountCents: 9000, description: "x", dueDate: "2026-12-14", payerName: "Ana" });
    expect(a.providerRef).not.toBe(b.providerRef);
    expect(a.pixPayload).toContain("90.00");
  });
  it("webhook exige token correto", () => {
    const bad = new Headers({ "x-webhook-token": "errado" });
    expect(() => p.parseWebhook(bad, "{}")).toThrow(UnauthorizedWebhook);
    expect(() => p.parseWebhook(new Headers(), "{}")).toThrow(UnauthorizedWebhook);
    const ok = new Headers({ "x-webhook-token": "segredo" });
    expect(p.parseWebhook(ok, JSON.stringify({ type: "paid", providerRef: "r1" }))).toEqual({ type: "paid", providerRef: "r1" });
    expect(p.parseWebhook(ok, JSON.stringify({ type: "x" }))).toEqual({ type: "ignored" });
  });
  it("token vazio nunca autentica", () => {
    expect(() => new FakePixProvider("").parseWebhook(new Headers({ "x-webhook-token": "" }), "{}")).toThrow(UnauthorizedWebhook);
  });
});

describe("AsaasSandboxProvider", () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    const u = String(url);
    const body = u.endsWith("/customers") ? { id: "cus_1" } : u.endsWith("/payments") ? { id: "pay_1" } : u.includes("pixQrCode") ? { payload: "PAYLOAD", expirationDate: "2026-12-14 12:00:00" } : {};
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
  const mk = () => new AsaasSandboxProvider({ baseUrl: "https://api-sandbox.asaas.com/v3", apiKey: "K", webhookToken: "T", testCpf: "00000000000", fetchImpl });

  it("recusa URL que não seja sandbox", () => {
    expect(() => new AsaasSandboxProvider({ baseUrl: "https://api.asaas.com/v3", apiKey: "K", webhookToken: "T", testCpf: "1" })).toThrow();
  });
  it("cria cliente, cobrança PIX em reais e busca o payload", async () => {
    const r = await mk().createPixCharge({ bookingId: "bk", amountCents: 8550, description: "Carona", dueDate: "2026-12-14", payerName: "Ana" });
    expect(r).toEqual({ providerRef: "pay_1", pixPayload: "PAYLOAD", expiresAt: "2026-12-14 12:00:00" });
    const pay = calls.find((c) => c.url.endsWith("/payments") && c.init?.method === "POST")!;
    const sent = JSON.parse(String(pay.init!.body));
    expect(sent).toMatchObject({ billingType: "PIX", value: 85.5, externalReference: "bk", customer: "cus_1" });
    expect((pay.init!.headers as Record<string, string>).access_token).toBe("K");
  });
  it("devolução parcial em reais", async () => {
    await mk().refund({ providerRef: "pay_1", amountCents: 4500 });
    const c = calls.at(-1)!;
    expect(c.url).toContain("/payments/pay_1/refund");
    expect(JSON.parse(String(c.init!.body))).toEqual({ value: 45 });
  });
  it("webhook: autentica e mapeia eventos", () => {
    const h = new Headers({ "asaas-access-token": "T" });
    expect(mk().parseWebhook(h, JSON.stringify({ event: "PAYMENT_RECEIVED", payment: { id: "pay_1" } }))).toEqual({ type: "paid", providerRef: "pay_1" });
    expect(mk().parseWebhook(h, JSON.stringify({ event: "PAYMENT_OVERDUE", payment: { id: "pay_1" } }))).toEqual({ type: "ignored" });
    expect(() => mk().parseWebhook(new Headers({ "asaas-access-token": "X" }), "{}")).toThrow(UnauthorizedWebhook);
  });
  it("erro HTTP do provedor propaga", async () => {
    const bad = new AsaasSandboxProvider({ baseUrl: "https://api-sandbox.asaas.com/v3", apiKey: "K", webhookToken: "T", testCpf: "1", fetchImpl: (async () => new Response("{}", { status: 400 })) as unknown as typeof fetch });
    await expect(bad.refund({ providerRef: "x", amountCents: 1 })).rejects.toThrow(/400/);
  });
});

describe("repasse (transfer)", () => {
  it("fake devolve referência derivada", async () => {
    const r = await new FakePixProvider("t").transfer({ pixKey: "a@b.com", pixKeyType: "email", amountCents: 8100, reference: "pay1" });
    expect(r.transferRef).toBe("fake_tr_pay1");
  });
  it("Asaas: transferência Pix em reais com tipo de chave mapeado", async () => {
    const sent: { url: string; body: unknown }[] = [];
    const f = (async (u: string, init?: RequestInit) => { sent.push({ url: String(u), body: JSON.parse(String(init?.body)) }); return new Response(JSON.stringify({ id: "tr_9" }), { status: 200 }); }) as unknown as typeof fetch;
    const p = new AsaasSandboxProvider({ baseUrl: "https://api-sandbox.asaas.com/v3", apiKey: "K", webhookToken: "T", testCpf: "1", fetchImpl: f });
    const r = await p.transfer({ pixKey: "00000000-0000-4000-8000-000000000000", pixKeyType: "random", amountCents: 8100, reference: "pay1" });
    expect(r.transferRef).toBe("tr_9");
    expect(sent[0].url).toContain("/transfers");
    expect(sent[0].body).toMatchObject({ value: 81, pixAddressKeyType: "EVP", externalReference: "pay1" });
  });
});
