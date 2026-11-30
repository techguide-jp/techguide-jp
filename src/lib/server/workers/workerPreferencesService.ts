import { z } from "zod";
import {
  defaultWorkerSurveyQuestions,
  isPublishedWorkerSurveyMonth,
  outdatedPreferencesFormMessage,
  preferenceAnswerMaxLength,
  surveyQuestionLimit,
  type WorkerPreferencesInput,
  type WorkerPreferencesView,
} from "$lib/workerPreferences";
import {
  getMonthlyWorkerSurvey,
  getWorkerSurveyProfile,
  saveWorkerPreferences,
} from "$lib/server/workers/workerPreferencesRepository";

const inputSchema = z.object({
  month: z.string().refine(isPublishedWorkerSurveyMonth),
  surveyVersion: z.number().int().min(0).max(2147483647),
  answers: z
    .array(
      z
        .string()
        .max(preferenceAnswerMaxLength)
        .transform((value) => value.trim()),
    )
    .min(1)
    .max(surveyQuestionLimit),
  partnerInterest: z.enum(["interested", "conditional", "not_interested"]),
  version: z.number().int().min(0).max(2147483646),
});

type Viewer = { login: string; isAdmin: boolean };

export const loadPreferencesForViewer = async (
  login: string,
  viewer: Viewer,
  month: string,
): Promise<WorkerPreferencesView | null> => {
  if (
    (viewer.login !== login && !viewer.isAdmin) ||
    !isPublishedWorkerSurveyMonth(month)
  )
    return null;
  const [saved, survey] = await Promise.all([
    getWorkerSurveyProfile(login, month),
    getMonthlyWorkerSurvey(month),
  ]);
  const response = saved?.response;
  // 既回答の表示と編集には、その人が回答した時点の設問を使う。
  const questions =
    response?.responses.map(({ label, hint }) => ({ label, hint })) ??
    survey?.questions ??
    defaultWorkerSurveyQuestions;
  return {
    month,
    surveyVersion: response?.surveyVersion ?? survey?.version ?? 0,
    questions,
    answers:
      response?.responses.map(({ answer }) => answer) ??
      questions.map(() => ""),
    partnerInterest: saved?.partnerInterest ?? "",
    version: saved?.version ?? 0,
    updatedAt: response?.updatedAt ?? null,
  };
};

export const updateOwnPreferences = async (
  login: string,
  actorLogin: string,
  input: WorkerPreferencesInput,
): Promise<{ ok: true } | { ok: false; message: string }> => {
  if (login !== actorLogin)
    return { ok: false, message: "本人以外の希望は更新できません。" };
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      message: "参画希望を選択し、各項目を2,000文字以内で入力してください。",
    };

  const { answers, ...entry } = parsed.data;
  const form = await loadPreferencesForViewer(
    login,
    { login: actorLogin, isAdmin: false },
    entry.month,
  );
  if (
    !form ||
    form.surveyVersion !== entry.surveyVersion ||
    form.questions.length !== answers.length
  ) {
    return { ok: false, message: outdatedPreferencesFormMessage };
  }

  const saved = await saveWorkerPreferences(
    login,
    entry,
    form.questions.map((question, index) => ({
      ...question,
      answer: answers[index],
    })),
  );
  return saved
    ? { ok: true }
    : {
        ok: false,
        message:
          "別の画面で希望が更新されています。入力内容を控え、再読み込みして最新の希望を確認してください。",
      };
};
