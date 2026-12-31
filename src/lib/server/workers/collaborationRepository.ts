import { and, desc, eq, gte, lt, count, sql } from "drizzle-orm";
import { db } from "$lib/server/db/client";
import {
  monthlyWorkerSurveyResponses as answers,
  workerCollaborations as cases,
  workerProfiles,
} from "$lib/server/db/schema";
import { addMonths } from "$lib/month";

export const loadCollaborationRows = async (month: string) => {
  const [responses, records, resolved, yearResolved, repeatWorkers] =
    await Promise.all([
      db
        .select({ login: answers.workerLogin, answers: answers.responses })
        .from(answers)
        .where(eq(answers.sendMonth, month)),
      db
        .select({
          id: cases.id,
          login: cases.workerLogin,
          stage: cases.stage,
          title: cases.title,
          followUpOn: cases.followUpOn,
          resolutionKey: cases.resolutionKey,
          resolvedOn: cases.resolvedOn,
          coordinationMinutes: cases.coordinationMinutes,
          version: cases.version,
        })
        .from(cases)
        .where(eq(cases.sendMonth, month))
        .orderBy(desc(cases.updatedAt)),
      resolvedCount(month, addMonths(month, 1)),
      resolvedCount(
        month.slice(0, 4) + "-01",
        addMonths(month.slice(0, 4) + "-01", 12),
      ),
      db
        .select({ login: cases.workerLogin })
        .from(cases)
        .where(
          and(
            eq(cases.stage, "completed"),
            lt(cases.sendMonth, addMonths(month, 1)),
          ),
        )
        .groupBy(cases.workerLogin)
        .having(sql`count(*) >= 2`),
    ]);
  return { responses, records, resolved, yearResolved, repeatWorkers };
};

const resolvedCount = async (start: string, end: string) => {
  const [row] = await db
    .select({ value: count() })
    .from(cases)
    .where(
      and(
        gte(cases.resolvedOn, start + "-01"),
        lt(cases.resolvedOn, end + "-01"),
      ),
    );
  return row.value;
};

export const isRegisteredWorker = async (login: string) => {
  const [row] = await db
    .select({ login: workerProfiles.login })
    .from(workerProfiles)
    .where(eq(workerProfiles.login, login));
  return !!row;
};

export const writeCollaboration = async (
  input: typeof cases.$inferInsert & { id: string; version: number },
) => {
  const { id, version, workerLogin, sendMonth, ...values } = input;
  const result =
    version === 0
      ? await db
          .insert(cases)
          .values({ ...values, id, workerLogin, sendMonth })
          .onConflictDoNothing()
          .returning()
      : await db
          .update(cases)
          .set({ ...values, updatedAt: new Date(), version: version + 1 })
          .where(
            and(
              eq(cases.id, id),
              eq(cases.workerLogin, workerLogin),
              eq(cases.sendMonth, sendMonth),
              eq(cases.version, version),
            ),
          )
          .returning();
  return !!result.length;
};
