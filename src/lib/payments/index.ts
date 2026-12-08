import "server-only";
import { AsaasSandboxProvider } from "./asaas";
import { FakePixProvider } from "./fake";
import type { PaymentProvider } from "./provider";

/** PAYMENT_PROVIDER=fake (padrão em dev) | asaas_sandbox. Não existe modo produção no MVP. */
export function getPaymentProvider(): PaymentProvider {
  const which = process.env.PAYMENT_PROVIDER ?? "fake";
  if (which === "asaas_sandbox") {
    const { ASAAS_API_URL, ASAAS_API_KEY, ASAAS_WEBHOOK_TOKEN, ASAAS_SANDBOX_TEST_CPF } = process.env;
    if (!ASAAS_API_URL || !ASAAS_API_KEY || !ASAAS_WEBHOOK_TOKEN || !ASAAS_SANDBOX_TEST_CPF) throw new Error("Asaas sandbox não configurado (.env).");
    return new AsaasSandboxProvider({ baseUrl: ASAAS_API_URL, apiKey: ASAAS_API_KEY, webhookToken: ASAAS_WEBHOOK_TOKEN, testCpf: ASAAS_SANDBOX_TEST_CPF });
  }
  if (which !== "fake") throw new Error(`PAYMENT_PROVIDER inválido: ${which}`);
  return new FakePixProvider();
}
