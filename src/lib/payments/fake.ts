import { UnauthorizedWebhook, type PaymentProvider, type WebhookEvent } from "./provider";
import { safeEqual } from "./secure-compare";

/** Provedor local/teste: não move dinheiro. O "pagamento" é simulado por uma ação explícita. */
export class FakePixProvider implements PaymentProvider {
  readonly name = "fake" as const;
  constructor(private webhookToken = process.env.PIX_WEBHOOK_TOKEN ?? "") {}

  async createPixCharge(i: Parameters<PaymentProvider["createPixCharge"]>[0]) {
    const ref = `fake_${crypto.randomUUID()}`;
    return { providerRef: ref, pixPayload: `00020126FAKE-PIX-SANDBOX|${ref}|${(i.amountCents / 100).toFixed(2)}` };
  }
  async refund() { /* sem efeito externo */ }
  async transfer(i: Parameters<PaymentProvider["transfer"]>[0]) { return { transferRef: `fake_tr_${i.reference}` }; }

  parseWebhook(headers: Headers, rawBody: string): WebhookEvent {
    if (!safeEqual(headers.get("x-webhook-token"), this.webhookToken)) throw new UnauthorizedWebhook();
    const body = JSON.parse(rawBody) as { type?: string; providerRef?: string };
    if ((body.type === "paid" || body.type === "refunded") && body.providerRef) return { type: body.type, providerRef: body.providerRef };
    return { type: "ignored" };
  }
}
