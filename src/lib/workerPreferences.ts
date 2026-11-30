import { currentJstMonth, isMonthString } from "$lib/month";

export const workerPreferencesEntryHref = "/work/preferences";
export const workerPreferencesAnchor = "preferences-heading";

export const workerSurveyEntryHref = (month: string) =>
  `${workerPreferencesEntryHref}/${month}`;

export const isWorkerSurveyEntryHref = (path: string) =>
  path === workerPreferencesEntryHref ||
  (path.startsWith(`${workerPreferencesEntryHref}/`) &&
    isMonthString(path.slice(workerPreferencesEntryHref.length + 1)));

export const isPublishedWorkerSurveyMonth = (month: string) =>
  isMonthString(month) && month <= currentJstMonth();

export type WorkerSurveyQuestion = { label: string; hint: string };
export type WorkerSurveyAnswer = WorkerSurveyQuestion & { answer: string };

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
export const preferenceAnswerMaxLength = 2000;
export const outdatedPreferencesFormMessage =
  "アンケートの設問が更新されました。再読み込みして最新の設問を確認してください。";

export const partnerInterestQuestion =
  "提携パートナー企業経由の他社業務委託案件への参画を希望しますか？";
export const partnerInterestOptions = [
  { value: "interested", label: "希望する" },
  { value: "conditional", label: "条件次第で検討したい" },
  { value: "not_interested", label: "現時点では希望しない" },
] as const;
export type PartnerInterest = (typeof partnerInterestOptions)[number]["value"];

export type WorkerPreferencesInput = {
  month: string;
  surveyVersion: number;
  answers: string[];
  partnerInterest: PartnerInterest | "";
  version: number;
};

export type WorkerPreferencesView = WorkerPreferencesInput & {
  questions: readonly WorkerSurveyQuestion[];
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
  return {
    month,
    answers,
    surveyVersion: Number(form.get("surveyVersion") ?? "invalid"),
    partnerInterest: String(
      form.get("partnerInterest") ?? "",
    ) as WorkerPreferencesInput["partnerInterest"],
    version: Number(form.get("preferencesVersion") ?? "invalid"),
  };
};
