import { addMonths, currentJstMonth, formatMonthLabel } from "$lib/month";

export const monthlyLetterAdminHref = "/admin/email-previews/monthly-letter";
export const monthlyLetterHistoryHref = `${monthlyLetterAdminHref}/history`;
export const monthlyLetterMaxLength = 4000;
export const monthlyLetterSubjectMaxLength = 200;
export const monthlyLetterCutoffHour = 3;

// 配信月の1日午前3時（日本時間）までは本文と設問を編集でき、回答は前月分まで。
export const latestPublishedLetterMonth = (now = new Date()) =>
  currentJstMonth(
    new Date(now.getTime() - monthlyLetterCutoffHour * 60 * 60 * 1000),
  );

// お手紙とアンケートを同じ配信月・同じ時刻に公開する。
export const latestPublishedSurveyMonth = latestPublishedLetterMonth;

export const monthlyLetterEditPeriod = (now = new Date()) => {
  const settlementMonth = latestPublishedSurveyMonth(now);
  const sendMonth = addMonths(settlementMonth, 1);
  return { settlementMonth, sendMonth, surveyMonth: sendMonth };
};

export const monthlyLetterSubmissionStatuses = [
  { value: "required", label: "未申請（精算対象あり）" },
  { value: "waiting", label: "運営の確認待ち" },
  { value: "in_progress", label: "未終了の計測あり" },
  { value: "resubmit", label: "再申請が必要" },
  { value: "submitted", label: "申請済み" },
  { value: "approved", label: "承認済み" },
  { value: "not_required", label: "精算対象なし" },
] as const;

export type MonthlyLetterSubmissionStatus =
  (typeof monthlyLetterSubmissionStatuses)[number]["value"];

export const defaultMonthlyLetterTemplates = {
  requiredSubject: "【TechGuide】{配信月}のお手紙と{対象月}分の精算のお願い",
  standardSubject: "【TechGuide】{配信月}のお手紙とアンケート",
  defaultBody:
    "{対象月}も、TechGuideの業務にお力添えいただき、ありがとうございました。今月のアンケートで、あなたのことをお聞かせいただけると幸いです。",
};

export type MonthlyLetterTemplates = typeof defaultMonthlyLetterTemplates;

export const monthlyLetterVariables = [
  "対象月",
  "配信月",
  "名前",
  "GitHubユーザー名",
  "申請状況",
] as const;
export type MonthlyLetterVariable = (typeof monthlyLetterVariables)[number];

type MonthlyLetterRecipient = {
  month: string;
  workerDisplayName: string;
  assigneeLogin: string;
  monthlySubmissionStatus?: MonthlyLetterSubmissionStatus;
};

export const monthlyLetterVariableValues = (
  recipient: MonthlyLetterRecipient,
): Record<MonthlyLetterVariable, string> => ({
  対象月: formatMonthLabel(recipient.month),
  配信月: formatMonthLabel(addMonths(recipient.month, 1)),
  名前:
    recipient.workerDisplayName
      .replace(/[\r\n\u0085\u2028\u2029]+/g, " ")
      .trim() || recipient.assigneeLogin,
  GitHubユーザー名: recipient.assigneeLogin,
  申請状況:
    monthlyLetterSubmissionStatuses.find(
      ({ value }) =>
        value === (recipient.monthlySubmissionStatus ?? "not_required"),
    )?.label ?? "",
});

export const renderMonthlyLetterTemplate = (
  template: string,
  values: Record<MonthlyLetterVariable, string>,
) =>
  template.replace(/\{([^{}]+)\}/g, (token, key: string) =>
    Object.hasOwn(values, key) ? values[key as MonthlyLetterVariable] : token,
  );
