import { UnauthorizedWebhook, type PaymentProvider, type WebhookEvent } from "./provider";
import { safeEqual } from "./secure-compare";

type Cfg = { baseUrl: string; apiKey: string; webhookToken: string; testCpf: string; fetchImpl?: typeof fetch };

/**
 * Asaas — SOMENTE SANDBOX no MVP (baseUrl deve ser api-sandbox.asaas.com).
 * ATENÇÃO: escrito contra a documentação pública; ainda NÃO exercitado com chave real (ver docs/decisoes-pendentes.md).
 * O Asaas exige CPF/CNPJ do pagador: no sandbox usamos um CPF de teste fixo; em produção será preciso coletar o dado (LGPD).
 */
export class AsaasSandboxProvider implements PaymentProvider {
  readonly name = "asaas_sandbox" as const;
  private f: typeof fetch;
  constructor(private cfg: Cfg) {
    if (!/sandbox/.test(cfg.baseUrl)) throw new Error("AsaasSandboxProvider só aceita a URL de sandbox no MVP.");
    this.f = cfg.fetchImpl ?? fetch;
  }

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await this.f(`${this.cfg.baseUrl}${path}`, {
      method,
      headers: { "content-type": "application/json", access_token: this.cfg.apiKey, "user-agent": "caronas-tocantins" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`Asaas ${method} ${path} → ${res.status}`);
    return (await res.json()) as T;
  }

  async createPixCharge(i: Parameters<PaymentProvider["createPixCharge"]>[0]) {
    const customer = await this.call<{ id: string }>("POST", "/customers", { name: i.payerName, cpfCnpj: this.cfg.testCpf });
    const payment = await this.call<{ id: string }>("POST", "/payments", {
      customer: customer.id, billingType: "PIX", value: i.amountCents / 100, dueDate: i.dueDate,
      description: i.description, externalReference: i.bookingId,
    });
    const qr = await this.call<{ payload: string; expirationDate?: string }>("GET", `/payments/${payment.id}/pixQrCode`);
    return { providerRef: payment.id, pixPayload: qr.payload, expiresAt: qr.expirationDate };
  }

  async refund(i: { providerRef: string; amountCents: number }) {
    await this.call("POST", `/payments/${i.providerRef}/refund`, { value: i.amountCents / 100 });
  }

  async transfer(i: Parameters<PaymentProvider["transfer"]>[0]) {
    const types = { cpf: "CPF", cnpj: "CNPJ", email: "EMAIL", phone: "PHONE", random: "EVP" } as const;
    const r = await this.call<{ id: string }>("POST", "/transfers", {
      value: i.amountCents / 100, pixAddressKey: i.pixKey, pixAddressKeyType: types[i.pixKeyType], description: "Repasse carona+", externalReference: i.reference,
    });
    return { transferRef: r.id };
  }

  parseWebhook(headers: Headers, rawBody: string): WebhookEvent {
    if (!safeEqual(headers.get("asaas-access-token"), this.cfg.webhookToken)) throw new UnauthorizedWebhook();
    const body = JSON.parse(rawBody) as { event?: string; payment?: { id?: string } };
    const id = body.payment?.id;
    if (!id) return { type: "ignored" };
    if (body.event === "PAYMENT_RECEIVED" || body.event === "PAYMENT_CONFIRMED") return { type: "paid", providerRef: id };
    if (body.event === "PAYMENT_REFUNDED") return { type: "refunded", providerRef: id };
    return { type: "ignored" };
  }
}
