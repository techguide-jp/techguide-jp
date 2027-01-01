import { and, desc, eq, lte, sql } from "drizzle-orm";
import { db } from "$lib/server/db/client";
import {
  monthlyWorkerLetters,
  monthlyWorkerLetterSettings,
  monthlyWorkerSurveyResponses,
  workerProfiles,
} from "$lib/server/db/schema";
import {
  defaultMonthlyLetterTemplates,
  latestPublishedLetterMonth,
  type MonthlyLetterTemplates,
} from "$lib/monthlyLetter";

export const getMonthlyLetterTemplates = async () => {
  const { requiredSubject, standardSubject, defaultBody, version } =
    monthlyWorkerLetterSettings;
  const [settings] = await db
    .select({ requiredSubject, standardSubject, defaultBody, version })
    .from(monthlyWorkerLetterSettings);
  return settings ?? { ...defaultMonthlyLetterTemplates, version: 0 };
};

export const saveMonthlyLetterTemplates = async (
  templates: MonthlyLetterTemplates,
  version: number,
): Promise<boolean> => {
  if (version === 0) {
    const rows = await db
      .insert(monthlyWorkerLetterSettings)
      .values(templates)
      .onConflictDoNothing({ target: monthlyWorkerLetterSettings.id })
      .returning();
    return rows.length > 0;
  }
  const rows = await db
    .update(monthlyWorkerLetterSettings)
    .set({
      ...templates,
      version: sql`${monthlyWorkerLetterSettings.version} + 1`,
    })
    .where(
      and(
        eq(monthlyWorkerLetterSettings.id, 1),
        eq(monthlyWorkerLetterSettings.version, version),
      ),
    )
    .returning();
  return rows.length > 0;
};

export const getMonthlyWorkerLetter = async (
  sendMonth: string,
): Promise<typeof monthlyWorkerLetters.$inferSelect | null> => {
  const [letter] = await db
    .select()
    .from(monthlyWorkerLetters)
    .where(eq(monthlyWorkerLetters.sendMonth, sendMonth));
  return letter ?? null;
};

// 現在の共通文を過去の号として扱わない。本文が確定した月だけを一覧に返す。
const hasBody = sql`${monthlyWorkerLetters.body} ~ '[^[:space:]]'`;
export const listPublishedLetterMonths = async (throughMonth: string) => {
  const letters = await db
    .select({ month: monthlyWorkerLetters.sendMonth })
    .from(monthlyWorkerLetters)
    .where(and(lte(monthlyWorkerLetters.sendMonth, throughMonth), hasBody))
    .orderBy(desc(monthlyWorkerLetters.sendMonth));
  return letters.map(({ month }) => month);
};

export const hasPublishedLetter = async (month: string) => {
  if (month > latestPublishedLetterMonth()) return false;
  const [row] = await db
    .select({ month: monthlyWorkerLetters.sendMonth })
    .from(monthlyWorkerLetters)
    .where(and(eq(monthlyWorkerLetters.sendMonth, month), hasBody));
  return Boolean(row);
};

export const getLetterForReader = async (month: string, login: string) => {
  const [row] = await db
    .select({
      body: monthlyWorkerLetters.body,
      image: monthlyWorkerLetters.image,
      displayName: workerProfiles.displayName,
      answered: sql<boolean>`${monthlyWorkerSurveyResponses.workerLogin} is not null`,
    })
    .from(monthlyWorkerLetters)
    .innerJoin(workerProfiles, eq(workerProfiles.login, login))
    .leftJoin(
      monthlyWorkerSurveyResponses,
      and(
        eq(monthlyWorkerSurveyResponses.workerLogin, workerProfiles.login),
        eq(
          monthlyWorkerSurveyResponses.sendMonth,
          monthlyWorkerLetters.sendMonth,
        ),
      ),
    )
    .where(and(eq(monthlyWorkerLetters.sendMonth, month), hasBody));
  return row ?? null;
};

export const saveMonthlyWorkerLetter = async (input: {
  sendMonth: string;
  body: string;
  image: typeof monthlyWorkerLetters.$inferSelect.image;
  updatedBy: string;
  version: number;
}): Promise<boolean> => {
  const { sendMonth, body, image, updatedBy, version } = input;
  if (version === 0) {
    const rows = await db
      .insert(monthlyWorkerLetters)
      .values({ sendMonth, body, image, updatedBy })
      .onConflictDoNothing({ target: monthlyWorkerLetters.sendMonth })
      .returning();
    return rows.length > 0;
  }
  const rows = await db
    .update(monthlyWorkerLetters)
    .set({
      body,
      image,
      updatedBy,
      updatedAt: new Date(),
      version: sql`${monthlyWorkerLetters.version} + 1`,
    })
    .where(
      and(
        eq(monthlyWorkerLetters.sendMonth, sendMonth),
        eq(monthlyWorkerLetters.version, version),
      ),
    )
    .returning();
  return rows.length > 0;
};
