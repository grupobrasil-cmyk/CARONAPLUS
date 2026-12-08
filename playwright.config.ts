import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

// Em ambientes com Chromium pré-instalado, usa-o em vez de baixar outro.
const preinstalled = "/opt/pw-browsers/chromium";

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1, // o stub guarda estado (vagas) compartilhado entre testes
  use: {
    baseURL: "http://localhost:3100",
    trace: "off",
    launchOptions: existsSync(preinstalled) ? { executablePath: preinstalled, args: ["--no-sandbox"] } : {},
  },
  webServer: [
    { command: "node tests/e2e/stub-supabase.mjs", url: "http://127.0.0.1:54399/rest/v1/routes", reuseExistingServer: !process.env.CI },
    {
      command: "npm run build && npx next start -p 3100",
      url: "http://localhost:3100",
      reuseExistingServer: false,
      timeout: 240_000,
      env: {
        NEXT_PUBLIC_SITE_URL: "http://localhost:3100",
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54399",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "stub-key",
        SUPABASE_SERVICE_ROLE_KEY: "stub-service-key",
        PAYMENT_PROVIDER: "fake",
        PIX_WEBHOOK_TOKEN: "tok-e2e",
        CRON_SECRET: "cron-e2e",
      },
    },
  ],
});
