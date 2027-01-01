import { addMonths, currentJstMonth, isMonthString } from "$lib/month";
import {
  latestPublishedLetterMonth,
  monthlyLetterVariableValues,
  renderMonthlyLetterTemplate,
} from "$lib/monthlyLetter";
import { guidanceFor } from "$lib/server/settlements/monthlyGuidance";
import { loadSettlementMonth } from "$lib/server/settlements/settlementService";
import {
  getLetterForReader,
  listPublishedLetterMonths,
} from "./monthlyLetterRepository";

const readerStatus = async (month: string, login: string) => {
  try {
    const settlement = await loadSettlementMonth(month, { readOnly: true });
    if (!settlement.projectFetchError && !settlement.settlementCalculationError)
      return guidanceFor(settlement)(login).monthlySubmissionStatus;
  } catch {
    // 精算を取得できなくても、本文は読めるようにする。
  }
  return undefined;
};

export const loadLetterArchive = async (
  login: string,
  requestedMonth?: string,
  now = new Date(),
) => {
  const throughMonth = latestPublishedLetterMonth(now);
  if (
    requestedMonth !== undefined &&
    (!isMonthString(requestedMonth) || requestedMonth > throughMonth)
  )
    return null;

  const months = (await listPublishedLetterMonths(throughMonth)).filter(
    isMonthString,
  );
  const currentMonth = currentJstMonth(now);
  const month = requestedMonth ?? months[0];
  if (!month) return { months, currentMonth, letter: null };
  if (!months.includes(month)) return null;

  // 個人宛のメール履歴は使わず、配信月の本文に閲覧者本人の情報だけを差し込む。
  const row = await getLetterForReader(month, login);
  if (!row?.body.trim()) return null;
  const settlementMonth = addMonths(month, -1);
  const needsStatus = row.body.includes("{申請状況}");
  const monthlySubmissionStatus = needsStatus
    ? await readerStatus(settlementMonth, login)
    : undefined;
  const values = monthlyLetterVariableValues({
    month: settlementMonth,
    workerDisplayName: row.displayName,
    assigneeLogin: login,
    monthlySubmissionStatus,
  });
  if (needsStatus && !monthlySubmissionStatus)
    values.申請状況 = "確認できません";
  return {
    months,
    currentMonth,
    letter: {
      month,
      image: row.image,
      body: renderMonthlyLetterTemplate(row.body, values),
      answered: row.answered,
    },
  };
};
