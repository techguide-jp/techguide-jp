import { and, count, eq, like } from "drizzle-orm";
import { addMonths } from "$lib/month";
import { db } from "$lib/server/db/client";
import {
  workerProfiles,
  userNotificationContacts,
  monthlyWorkerSurveyResponses as answers,
  emailDeliveries as deliveries,
  emailNotificationEvents as events,
} from "$lib/server/db/schema";
import { emailRuntimePrefix } from "./emailRuntime";
import { normalizeNotificationLogin } from "./contactRepository";
import { guidanceFor } from "../settlements/monthlyGuidance";
import { loadSettlementMonth } from "../settlements/settlementService";

// 送信処理と同じ単位で重複を除く。メールアドレスや個別の金額はクライアントへ渡さない。
export const getAudienceEstimate = async (month: string) => {
  const [workers, contacts, settlement] = await Promise.all([
    db.select({ login: workerProfiles.login }).from(workerProfiles),
    db
      .select({ login: userNotificationContacts.githubLogin })
      .from(userNotificationContacts),
    loadSettlementMonth(month, { readOnly: true }).catch(() => null),
  ]);
  const logins = new Set(
    workers.map((w) => normalizeNotificationLogin(w.login)),
  );
  const available = new Set(
    contacts.map((c) => normalizeNotificationLogin(c.login)),
  );
  const recipients = [...logins].filter((login) => available.has(login));
  const guidance =
    settlement &&
    !settlement.projectFetchError &&
    !settlement.settlementCalculationError
      ? guidanceFor(settlement)
      : null;
  return {
    total: logins.size,
    synced: recipients.length,
    checkedAt: new Date(),
    required: guidance
      ? recipients.filter((login) =>
          ["required", "resubmit"].includes(
            guidance(login).monthlySubmissionStatus,
          ),
        ).length
      : null,
  };
};

export const productionMonthlyDelivery = and(
  eq(events.type, "monthly_submission_reminder"),
  like(deliveries.idempotencyKey, `${emailRuntimePrefix(true)}/%`),
);

export const getDeliverySummary = async (
  sendMonth: string,
  options: { productionOnly?: boolean } = {},
) => {
  const [rows, [answered]] = await Promise.all([
    db
      .select({ status: deliveries.status, value: count() })
      .from(deliveries)
      .innerJoin(events, eq(events.id, deliveries.eventId))
      .where(
        and(
          eq(events.month, addMonths(sendMonth, -1)),
          options.productionOnly
            ? productionMonthlyDelivery
            : eq(events.type, "monthly_submission_reminder"),
        ),
      )
      .groupBy(deliveries.status),
    db
      .select({ value: count() })
      .from(answers)
      .where(eq(answers.sendMonth, sendMonth)),
  ]);
  const counts = new Map(rows.map((r) => [r.status, r.value]));
  return {
    month: sendMonth,
    answered: answered.value,
    accepted: counts.get("accepted") ?? 0,
    skipped: counts.get("skipped") ?? 0,
    failed: counts.get("failed") ?? 0,
    unknown: counts.get("unknown") ?? 0,
    waiting: (counts.get("pending") ?? 0) + (counts.get("sending") ?? 0),
  };
};
