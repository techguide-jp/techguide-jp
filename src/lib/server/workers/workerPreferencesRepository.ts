import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "$lib/server/db/client";
import {
  monthlyWorkerSurveyResponses,
  monthlyWorkerSurveys,
  workerProfiles,
} from "$lib/server/db/schema";
import { latestPublishedSurveyMonth } from "$lib/monthlyLetter";
import type {
  WorkerPreferencesInput,
  WorkerSurveyAnswer,
  WorkerSurveyDefinitionQuestion,
} from "$lib/workerPreferences";

export const getMonthlyWorkerSurvey = async (sendMonth: string) => {
  const rows = await db
    .select()
    .from(monthlyWorkerSurveys)
    .where(eq(monthlyWorkerSurveys.sendMonth, sendMonth));
  return rows.at(0) ?? null;
};

export const saveMonthlyWorkerSurvey = async (input: {
  sendMonth: string;
  questions: WorkerSurveyDefinitionQuestion[];
  updatedBy: string;
  version: number;
}) => {
  const { sendMonth, questions, updatedBy, version } = input;
  if (version === 0) {
    const rows = await db
      .insert(monthlyWorkerSurveys)
      .values({ sendMonth, questions, updatedBy })
      .onConflictDoNothing({ target: monthlyWorkerSurveys.sendMonth })
      .returning();
    return rows.length > 0;
  }
  const rows = await db
    .update(monthlyWorkerSurveys)
    .set({
      questions,
      updatedBy,
      updatedAt: new Date(),
      version: sql`${monthlyWorkerSurveys.version} + 1`,
    })
    .where(
      and(
        eq(monthlyWorkerSurveys.sendMonth, sendMonth),
        eq(monthlyWorkerSurveys.version, version),
      ),
    )
    .returning();
  return rows.length > 0;
};

export const getWorkerSurveyProfile = async (login: string, month: string) => {
  const rows = await db
    .select({
      partnerInterest: workerProfiles.partnerInterest,
      version: workerProfiles.preferencesVersion,
      response: monthlyWorkerSurveyResponses,
    })
    .from(workerProfiles)
    .leftJoin(
      monthlyWorkerSurveyResponses,
      and(
        eq(monthlyWorkerSurveyResponses.workerLogin, workerProfiles.login),
        eq(monthlyWorkerSurveyResponses.sendMonth, month),
      ),
    )
    .where(eq(workerProfiles.login, login));
  return rows.at(0) ?? null;
};

export const listAnsweredWorkerSurveyMonths = async (login: string) => {
  const rows = await db
    .select({ month: monthlyWorkerSurveyResponses.sendMonth })
    .from(monthlyWorkerSurveyResponses)
    .where(eq(monthlyWorkerSurveyResponses.workerLogin, login))
    .orderBy(desc(monthlyWorkerSurveyResponses.sendMonth));
  return rows.map(({ month }) => month);
};

export const saveWorkerPreferences = async (
  login: string,
  input: Omit<WorkerPreferencesInput, "answers">,
  responses: WorkerSurveyAnswer[],
): Promise<boolean> =>
  db.transaction(async (tx) => {
    const updatedAt = new Date();
    // 過去の回答を編集しても、次回に引き継ぐ現在の参画希望は変えない。
    const currentInterest =
      input.month === latestPublishedSurveyMonth(updatedAt)
        ? { partnerInterest: input.partnerInterest || null }
        : {};
    const [saved] = await tx
      .insert(workerProfiles)
      .values({
        login,
        displayName: login,
        ...currentInterest,
        preferencesVersion: 1,
        preferencesUpdatedAt: updatedAt,
      })
      .onConflictDoUpdate({
        target: workerProfiles.login,
        set: {
          ...currentInterest,
          preferencesVersion: sql`${workerProfiles.preferencesVersion} + 1`,
          preferencesUpdatedAt: updatedAt,
          updatedAt,
        },
        setWhere: eq(workerProfiles.preferencesVersion, input.version),
      })
      .returning();
    if (!saved) return false;

    const surveyResponse = {
      responses,
      surveyVersion: input.surveyVersion,
      updatedAt,
    };
    await tx
      .insert(monthlyWorkerSurveyResponses)
      .values({ workerLogin: login, sendMonth: input.month, ...surveyResponse })
      .onConflictDoUpdate({
        target: [
          monthlyWorkerSurveyResponses.workerLogin,
          monthlyWorkerSurveyResponses.sendMonth,
        ],
        set: surveyResponse,
      });
    return true;
  });
