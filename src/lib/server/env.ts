import { dev } from "$app/env";
import * as privateEnv from "$app/env/private";
import * as publicEnv from "$app/env/public";

const normalize = (value: string | undefined): string | undefined =>
  value && value.trim().length > 0 ? value.trim() : undefined;

const optional = (name: keyof typeof privateEnv): string | undefined => {
  const value = privateEnv[name];
  return value && value.trim().length > 0 ? value.trim() : undefined;
};

const optionalPublic = (name: keyof typeof publicEnv): string | undefined =>
  normalize(publicEnv[name]);

const loginSet = (name: keyof typeof privateEnv): Set<string> => {
  return new Set(
    (optional(name) ?? "")
      .split(",")
      .map((login) => login.trim().toLowerCase())
      .filter(Boolean),
  );
};

const emailDeliveryMode = (): "preview" | "resend" =>
  optional("EMAIL_DELIVERY_MODE") === "resend" ? "resend" : "preview";

export const env = {
  databaseUrl: optional("DATABASE_URL"),
  githubClientId: optional("GITHUB_CLIENT_ID"),
  githubClientSecret: optional("GITHUB_CLIENT_SECRET"),
  githubProjectToken: optional("GITHUB_PROJECT_TOKEN"),
  sessionSecret:
    optional("SESSION_SECRET") ??
    (dev ? "development-session-secret" : undefined),
  appOrigin: optional("APP_ORIGIN") ?? optionalPublic("PUBLIC_APP_ORIGIN"),
  adminGithubLogins: loginSet("ADMIN_GITHUB_LOGINS"),
  resendApiKey: optional("RESEND_API_KEY"),
  emailFrom: optional("EMAIL_FROM"),
  emailReplyTo: optional("EMAIL_REPLY_TO"),
  emailDeliveryMode: emailDeliveryMode(),
  emailPreviewDir: optional("EMAIL_PREVIEW_DIR") ?? ".local/email-previews",
  emailRecipientOverride: optional("EMAIL_RECIPIENT_OVERRIDE"),
  cronSecret: optional("CRON_SECRET"),
  settlementRuleV2Enabled:
    optional("SETTLEMENT_RULE_V2_ENABLED") === "true" ||
    optional("E2E_TEST_MODE") === "1",
  vercelEnvironment: optional("VERCEL_ENV"),
  payoutAccountEncryptionKey:
    optional("PAYOUT_ACCOUNT_ENCRYPTION_KEY") ??
    (dev ? "MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE=" : undefined),
  e2eTestMode: optional("E2E_TEST_MODE") === "1",
};

export const requireEnv = (value: string | undefined, name: string): string => {
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
};
