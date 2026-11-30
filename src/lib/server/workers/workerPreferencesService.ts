import { z } from "zod";
import { markdownInline } from "$lib/markdownInline";
import {
  defaultWorkerPartnerQuestion,
  defaultWorkerSurveyQuestions,
  isPublishedWorkerSurveyMonth,
  outdatedPreferencesFormMessage,
  preferenceAnswerMaxLength,
  surveyOptionLimit,
  surveyOptionMaxLength,
  surveyQuestionLimit,
  type WorkerPreferencesInput,
  type WorkerPreferencesView,
  type WorkerSurveyQuestion,
  type WorkerSurveyResponse,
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
      z.union([
        z
          .string()
          .max(preferenceAnswerMaxLength)
          .transform((value) => value.trim()),
        z.array(z.string().max(surveyOptionMaxLength)).max(surveyOptionLimit),
      ]),
    )
    .min(1)
    .max(surveyQuestionLimit),
  partnerInterest: z.enum(["", "interested", "conditional", "not_interested"]),
  version: z.number().int().min(0).max(2147483646),
});

type Viewer = { login: string; isAdmin: boolean };

const isAllowedSurveyAnswer = (
  question: WorkerSurveyQuestion,
  answer: WorkerSurveyResponse,
): boolean => {
  if (question.format === "multiple") {
    return (
      Array.isArray(answer) &&
      new Set(answer).size === answer.length &&
      answer.every((choice) => question.options.includes(choice))
    );
  }
  return (
    typeof answer === "string" &&
    (question.format !== "single" ||
      answer === "" ||
      question.options.includes(answer))
  );
};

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
  const savedQuestions = response?.responses.filter(
    (question) => question.kind !== "partnerInterest",
  );
  const questions: readonly WorkerSurveyQuestion[] =
    savedQuestions?.map(({ label, hint, format, options, required }) =>
      format === "single" || format === "multiple"
        ? { label, hint, format, options, required }
        : { label, hint, required },
    ) ??
    survey?.questions.filter(
      (question) => question.kind !== "partnerInterest",
    ) ??
    defaultWorkerSurveyQuestions;
  const savedPartner = response?.responses.find(
    (question) => question.kind === "partnerInterest",
  );
  const partnerQuestion =
    (response
      ? savedPartner
      : survey?.questions.find(
          (question) => question.kind === "partnerInterest",
        )) ?? defaultWorkerPartnerQuestion;
  return {
    month,
    surveyVersion: response?.surveyVersion ?? survey?.version ?? 0,
    questions,
    partnerQuestion: {
      kind: partnerQuestion.kind,
      label: partnerQuestion.label,
      required: partnerQuestion.required,
    },
    answers:
      savedQuestions?.map(({ answer }) => answer) ??
      questions.map(({ format }) => (format === "multiple" ? [] : "")),
    partnerInterest: savedPartner?.answer ?? saved?.partnerInterest ?? "",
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
      message:
        "自由記述は2,000文字以内で入力し、選択式は表示されている選択肢から選んでください。",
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
  if (
    !form.questions.every((question, index) =>
      isAllowedSurveyAnswer(question, answers[index]),
    )
  ) {
    return {
      ok: false,
      message: "選択式の設問は表示されている選択肢から回答してください。",
    };
  }

  const unanswered = form.questions.find(
    (question, index) => question.required && answers[index].length === 0,
  );
  if (unanswered) {
    const label = markdownInline(unanswered.label)
      .map(({ text }) => text)
      .join("");
    return {
      ok: false,
      message: `「${label}」は必須です。回答してください。`,
    };
  }
  if (form.partnerQuestion.required && !entry.partnerInterest) {
    return { ok: false, message: "提携案件への参画希望は必須です。" };
  }

  const saved = await saveWorkerPreferences(login, entry, [
    ...form.questions.map((question, index) => ({
      ...question,
      answer: answers[index],
    })),
    { ...form.partnerQuestion, answer: entry.partnerInterest },
  ]);
  return saved
    ? { ok: true }
    : {
        ok: false,
        message:
          "別の画面で希望が更新されています。入力内容を控え、再読み込みして最新の希望を確認してください。",
      };
};
