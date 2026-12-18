import { defineEnvVars } from "@sveltejs/kit/env";

const optionalString = (value: string | undefined) => value;

export const variables = defineEnvVars({
  ADMIN_GITHUB_LOGINS: { schema: optionalString },
  APP_ORIGIN: { schema: optionalString },
  CRON_SECRET: { schema: optionalString },
  DATABASE_URL: { schema: optionalString },
  E2E_TEST_MODE: { schema: optionalString },
  EMAIL_DELIVERY_MODE: { schema: optionalString },
  EMAIL_FROM: { schema: optionalString },
  EMAIL_PREVIEW_DIR: { schema: optionalString },
  EMAIL_RECIPIENT_OVERRIDE: { schema: optionalString },
  EMAIL_REPLY_TO: { schema: optionalString },
  GITHUB_CLIENT_ID: { schema: optionalString },
  GITHUB_CLIENT_SECRET: { schema: optionalString },
  GITHUB_PROJECT_TOKEN: { schema: optionalString },
  PAYOUT_ACCOUNT_ENCRYPTION_KEY: { schema: optionalString },
  RESEND_API_KEY: { schema: optionalString },
  SESSION_SECRET: { schema: optionalString },
  SETTLEMENT_RULE_V2_ENABLED: { schema: optionalString },
  VERCEL_ENV: { schema: optionalString },
  PUBLIC_APP_ORIGIN: { public: true, schema: optionalString },
});
