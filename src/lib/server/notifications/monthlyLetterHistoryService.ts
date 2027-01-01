import { previewLetterImage } from "$lib/monthlyLetterImage";
import { isMonthString } from "$lib/month";
import { latestPublishedLetterMonth } from "$lib/monthlyLetter";
import { getMonthlyWorkerSurvey } from "$lib/server/workers/workerPreferencesRepository";
import { getDeliverySummary } from "./letterCounts";
import { getMonthlyWorkerLetter } from "./monthlyLetterRepository";
import {
  getSentLetterMessage,
  listSentLetterMonths,
  listSentLetterRecipients,
} from "./monthlyLetterHistoryRepository";
import { sanitizeEmailPreviewHtml } from "./previewSafety";

export const loadMonthlyLetterHistory = async (
  month: string | undefined,
  delivery: string | null,
  now = new Date(),
) => {
  const latest = latestPublishedLetterMonth(now);
  if (month !== undefined && (!isMonthString(month) || month > latest))
    return null;
  const months = await listSentLetterMonths(latest);
  const selected = month ?? months[0];
  if (!selected && delivery === null) return { months, history: null };
  if (!months.includes(selected)) return null;

  const recipients = await listSentLetterRecipients(selected);
  const recipient =
    delivery === null
      ? recipients[0]
      : recipients.find(({ id }) => id === delivery);
  if (!recipient) return null;

  const [message, letter, survey, stats] = await Promise.all([
    getSentLetterMessage(selected, recipient.id),
    getMonthlyWorkerLetter(selected),
    getMonthlyWorkerSurvey(selected),
    getDeliverySummary(selected, { productionOnly: true }),
  ]);
  if (!message) return null;
  // 元メールを再生成しない。履歴のプレビュー内では外部通信とリンク操作をさせない。
  const html = letter?.image
    ? previewLetterImage(message.html, selected, letter.version, letter.image)
    : message.html;
  const preview = html.trim()
    ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><style>body {margin:0;overflow-wrap:anywhere} a {pointer-events:none}</style>${sanitizeEmailPreviewHtml(html).replace(/\s+href\s*=\s*(?:"[^"]*"|'[^']*'|[^ >]+)/gi, ' aria-disabled="true"')}`
    : null;
  return {
    months,
    history: {
      month: selected,
      recipients,
      recipient,
      message: {
        subject: message.subject,
        acceptedAt: message.acceptedAt,
        text: message.text,
        preview,
      },
      original: letter?.body.trim() ? letter.body : null,
      questions: survey?.questions ?? [],
      stats,
    },
  };
};
