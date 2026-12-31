import { currentJstMonth, formatMonthLabel, isMonthString } from "$lib/month";
import { latestPublishedSurveyMonth } from "$lib/monthlyLetter";

export const workerPreferencesEntryHref = "/work/preferences";
export const workerPreferencesAnchor = "preferences-heading";

export const workerSurveyEntryHref = (month: string) =>
  `${workerPreferencesEntryHref}/${month}`;

export const isWorkerSurveyEntryHref = (path: string) =>
  path === workerPreferencesEntryHref ||
  (path.startsWith(`${workerPreferencesEntryHref}/`) &&
    isMonthString(path.slice(workerPreferencesEntryHref.length + 1)));

export const isPublishedWorkerSurveyMonth = (month: string) =>
  isMonthString(month) && month <= latestPublishedSurveyMonth();

export const workerSurveyTitle = (month: string) =>
  `${month === currentJstMonth() ? "今月" : formatMonthLabel(month)}のアンケート`;

export const surveyQuestionFormats = {
  text: "自由記述",
  single: "単一選択",
  multiple: "複数選択",
} as const;
export type WorkerSurveyQuestionFormat = keyof typeof surveyQuestionFormats;

export const isSurveyQuestionFormat = (
  value: string | undefined,
): value is WorkerSurveyQuestionFormat =>
  typeof value === "string" && Object.hasOwn(surveyQuestionFormats, value);

export type WorkerSurveyQuestion = {
  kind?: never;
  label: string;
  hint: string;
  required?: boolean;
} & (
  | { format?: "text"; options?: never }
  | { format: "single" | "multiple"; options: string[] }
);
export type WorkerPartnerQuestion = {
  kind: "partnerInterest";
  label: string;
  required: boolean;
};
export type WorkerSurveyDefinitionQuestion =
  | WorkerSurveyQuestion
  | WorkerPartnerQuestion;
export type WorkerSurveyResponse = string | string[];
export type WorkerSurveyAnswer =
  | (WorkerSurveyQuestion & { answer: WorkerSurveyResponse })
  | (WorkerPartnerQuestion & { answer: PartnerInterest | "" });

export const surveyMultipleAnswerField = (index: number) =>
  `answerChoices-${index}`;

export const readSurveyOptions = (text: string) =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

export const defaultWorkerSurveyQuestions: readonly WorkerSurveyQuestion[] = [
  { label: "仕事や日々の生活で、大切にしていることは何ですか？", hint: "" },
  {
    label:
      "これまでに取り組んだことの中で、特に印象に残っていることは何ですか？",
    hint: "印象に残っている理由も、よければ教えてください。",
  },
  {
    label: "最近、夢中になっていることはありますか？",
    hint: "趣味や学んでいることなど、どんなことでも構いません。",
  },
];

export const surveyQuestionLimit = 10;
export const surveyQuestionMaxLength = 200;
export const surveyHintMaxLength = 250;
export const surveyOptionMaxLength = 100;
export const surveyOptionLimit = 20;
export const preferenceAnswerMaxLength = 2000;
export const outdatedPreferencesFormMessage =
  "アンケートの設問が更新されました。再読み込みして最新の設問を確認してください。";

export const partnerInterestQuestion =
  "提携パートナー企業が紹介する他社の業務委託案件は、フルタイムでの稼働が条件です。参画を希望しますか？";
export const defaultWorkerPartnerQuestion: WorkerPartnerQuestion = {
  kind: "partnerInterest",
  label: partnerInterestQuestion,
  required: true,
};
export const partnerInterestOptions = [
  { value: "interested", label: "希望する" },
  { value: "conditional", label: "条件次第で検討したい" },
  { value: "not_interested", label: "現時点では希望しない" },
] as const;
export type PartnerInterest = (typeof partnerInterestOptions)[number]["value"];

export type WorkerPreferencesInput = {
  month: string;
  surveyVersion: number;
  answers: WorkerSurveyResponse[];
  partnerInterest: PartnerInterest | "";
  version: number;
};

export type WorkerPreferencesView = WorkerPreferencesInput & {
  questions: readonly WorkerSurveyQuestion[];
  partnerQuestion: WorkerPartnerQuestion;
  updatedAt: Date | string | null;
};

export const readPreferencesInput = (
  form: FormData,
): WorkerPreferencesInput | null => {
  const month = form.get("surveyMonth");
  const answers = form.getAll("answer");
  // 旧フォームに存在しない入力欄を空欄の回答として保存しない。
  if (
    typeof month !== "string" ||
    answers.length === 0 ||
    !answers.every((answer) => typeof answer === "string")
  ) {
    return null;
  }
  const responses: WorkerSurveyResponse[] = [];
  for (const [index, answer] of answers.entries()) {
    const choices = form.getAll(surveyMultipleAnswerField(index));
    if (choices.length === 0) {
      responses.push(answer);
      continue;
    }
    if (
      answer !== "" ||
      !choices.every((choice) => typeof choice === "string")
    ) {
      return null;
    }
    responses.push(choices.filter(Boolean));
  }
  return {
    month,
    answers: responses,
    surveyVersion: Number(form.get("surveyVersion") ?? "invalid"),
    partnerInterest: String(
      form.get("partnerInterest") ?? "",
    ) as WorkerPreferencesInput["partnerInterest"],
    version: Number(form.get("preferencesVersion") ?? "invalid"),
  };
};
