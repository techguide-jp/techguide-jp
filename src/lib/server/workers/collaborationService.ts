import { z } from "zod";
import { latestPublishedSurveyMonth } from "$lib/monthlyLetter";
import { isMonthString, todayJst } from "$lib/month";
import { surveyChoices } from "$lib/collaboration";
import {
  loadCollaborationRows,
  isRegisteredWorker,
  writeCollaboration,
} from "./collaborationRepository";
import { listAdminWorkerProfiles } from "./workerProfileService";

export const loadWorkerDirectory = async (month: string) => {
  const [profiles, rows] = await Promise.all([
    listAdminWorkerProfiles(),
    loadCollaborationRows(month),
  ]);
  const responses = new Map(
    rows.responses.map((entry) => [entry.login, surveyChoices(entry.answers)]),
  );
  const repeat = new Set(rows.repeatWorkers.map((row) => row.login));
  const workers = profiles.map((worker) => {
    const answers = responses.get(worker.login);
    return {
      ...worker,
      answered: !!answers,
      choices: answers?.choices ?? [],
      partner: answers?.partner ?? "",
      records: rows.records.filter((record) => record.login === worker.login),
    };
  });
  const completed = workers.filter((w) =>
    w.records.some((record) => record.stage === "completed"),
  );
  const times = rows.records
    .map((r) => r.coordinationMinutes)
    .filter((v) => v !== null);
  return {
    workers,
    month,
    stats: {
      answered: workers.filter((w) => w.answered).length,
      contacted: workers.filter((w) => w.records.length > 0).length,
      agreed: workers.filter((w) =>
        w.records.some(
          (record) => record.stage === "agreed" || record.stage === "completed",
        ),
      ).length,
      completed: completed.length,
      repeated: completed.filter((w) => repeat.has(w.login)).length,
      resolved: rows.resolved,
      yearResolved: rows.yearResolved,
      minutes: times.length ? times.reduce((sum, time) => sum + time, 0) : null,
      timeEntries: times.length,
      records: rows.records.length,
    },
  };
};

const optionalDate = z
  .union([z.iso.date(), z.literal("")])
  .transform((v) => v || null);
const recordSchema = z.object({
  id: z.uuid(),
  version: z.coerce.number().int().nonnegative().max(2147483646),
  workerLogin: z.string().trim().min(1).max(100),
  sendMonth: z
    .string()
    .refine(isMonthString)
    .refine((v) => v <= latestPublishedSurveyMonth()),
  title: z.string().trim().min(1).max(120),
  stage: z.enum(["contacted", "agreed", "completed", "declined"]),
  followUpOn: optionalDate,
  resolvedOn: optionalDate,
  resolutionKey: z
    .string()
    .trim()
    .max(100)
    .transform((v) => v || null),
  coordinationMinutes: z.union([
    z.literal("").transform(() => null),
    z.coerce.number().int().min(0).max(1000000),
  ]),
});
export const parseCollaboration = (form: FormData) => {
  const parsed = recordSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return "対象月・相談内容・日付・確認時間を確認してください。";
  const { resolvedOn, resolutionKey, stage } = parsed.data;
  if (!!resolvedOn !== !!resolutionKey)
    return "解決日と課題の識別名を両方入力してください。";
  if (resolvedOn && (stage !== "completed" || resolvedOn > todayJst()))
    return "解決日は作業完了を選び、日本時間の今日以前を入力してください。";
  return parsed.data;
};

export const saveCollaboration = async (form: FormData, actor: string) => {
  const record = parseCollaboration(form);
  if (typeof record === "string") return { error: record };
  if (!(await isRegisteredWorker(record.workerLogin)))
    return { error: "登録者を確認できません。画面を再読み込みしてください。" };
  const conflict =
    "他の操作で更新されたか、同じ課題がすでに記録されています。最新の内容と課題の識別名を確認してください。";
  try {
    if (!(await writeCollaboration({ ...record, updatedBy: actor })))
      return { error: conflict };
    return { error: null };
  } catch (error) {
    const code = error as { code?: string; cause?: { code?: string } };
    if (code?.code === "23505" || code?.cause?.code === "23505")
      return { error: conflict };
    throw error;
  }
};
