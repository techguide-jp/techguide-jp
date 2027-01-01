import { and, desc, eq, lte } from "drizzle-orm";
import { addMonths } from "$lib/month";
import { db } from "$lib/server/db/client";
import {
  emailDeliveries as deliveries,
  emailNotificationEvents as events,
} from "$lib/server/db/schema";
import { productionMonthlyDelivery } from "./letterCounts";

const accepted = and(
  productionMonthlyDelivery,
  eq(deliveries.status, "accepted"),
);

// イベントの月は精算対象月。履歴の見出しとアンケートには翌月の配信月を使う。
export const listSentLetterMonths = async (latest: string) => {
  const months = await db
    .selectDistinct({ month: events.month })
    .from(events)
    .innerJoin(deliveries, eq(deliveries.eventId, events.id))
    .where(and(accepted, lte(events.month, addMonths(latest, -1))))
    .orderBy(desc(events.month));
  return months.map(({ month }) => addMonths(month, 1));
};

const sentIn = (sendMonth: string) =>
  and(accepted, eq(events.month, addMonths(sendMonth, -1)));

export const listSentLetterRecipients = async (sendMonth: string) =>
  db
    .select({ id: deliveries.id, login: deliveries.recipientLogin })
    .from(events)
    .innerJoin(deliveries, eq(deliveries.eventId, events.id))
    .where(sentIn(sendMonth))
    .orderBy(deliveries.recipientLogin, deliveries.id);

// 履歴では当時のメールを1通だけ取得する。メールアドレスや配送サービスの管理情報は返さない。
export const getSentLetterMessage = async (sendMonth: string, id: string) => {
  const [message] = await db
    .select({
      subject: deliveries.subject,
      text: deliveries.textBody,
      html: deliveries.htmlBody,
      acceptedAt: deliveries.acceptedAt,
    })
    .from(events)
    .innerJoin(deliveries, eq(deliveries.eventId, events.id))
    .where(and(sentIn(sendMonth), eq(deliveries.id, id)));
  return message ?? null;
};
