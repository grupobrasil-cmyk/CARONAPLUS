/** Contrato do provedor de pagamento. Trocar de provedor = nova implementação, sem tocar nas regras (que vivem no banco). */
export type PixCharge = { providerRef: string; pixPayload: string; expiresAt?: string };

export type WebhookEvent =
  | { type: "paid"; providerRef: string }
  | { type: "refunded"; providerRef: string }
  | { type: "ignored" };

export interface PaymentProvider {
  readonly name: "fake" | "asaas_sandbox";
  /** Cria cobrança Pix. Valor em centavos. */
  createPixCharge(input: { bookingId: string; amountCents: number; description: string; dueDate: string; payerName: string }): Promise<PixCharge>;
  /** Devolve (parcial ou total) ao pagador. */
  refund(input: { providerRef: string; amountCents: number }): Promise<void>;
  /** Repasse Pix ao motorista (valor já sem taxa). Retorna a referência da transferência. */
  transfer(input: { pixKey: string; pixKeyType: "cpf" | "cnpj" | "email" | "phone" | "random"; amountCents: number; reference: string }): Promise<{ transferRef: string }>;
  /** Valida a autenticidade e interpreta o webhook. Lança Error('unauthorized') se inválido. */
  parseWebhook(headers: Headers, rawBody: string): WebhookEvent;
}

export class UnauthorizedWebhook extends Error {
  constructor() { super("unauthorized"); }
}
