import type { WorkerSurveyAnswer } from "$lib/workerPreferences";
export const stages = {
  contacted: "相談済み",
  agreed: "依頼合意",
  completed: "作業完了",
  declined: "見送り",
} as const;
export type Stage = keyof typeof stages;

// 一覧には選択式の回答のみを返す。提携先の希望は自社案件の絞り込みに含めない。
export const surveyChoices = (answers: WorkerSurveyAnswer[]) => {
  const choices = answers.flatMap((item, index) => {
    if (
      item.kind === "partnerInterest" ||
      !item.format ||
      item.format === "text"
    )
      return [];
    const selected = Array.isArray(item.answer) ? item.answer : [item.answer];
    return (item.options ?? [])
      .filter((option) => selected.includes(option))
      .map((option) => ({
        key: JSON.stringify([index, item.label, option]),
        question: item.label,
        option,
      }));
  });
  const partner = answers.find((item) => item.kind === "partnerInterest");
  return {
    choices,
    partner: partner?.kind === "partnerInterest" ? partner.answer : "",
  };
};
