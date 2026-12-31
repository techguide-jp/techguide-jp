import type {
  NotificationMessage,
  SettlementNotificationInput,
} from "$lib/server/notifications/notificationTypes";
import { markdownInline } from "$lib/markdownInline";
import {
  defaultMonthlyLetterTemplates,
  monthlyLetterAdminHref,
  monthlyLetterCutoffHour,
  monthlyLetterVariableValues,
  renderMonthlyLetterTemplate,
} from "$lib/monthlyLetter";
import { addMonths, formatMonthLabel } from "$lib/month";
import { workerSurveyEntryHref } from "$lib/workerPreferences";

const escapeHtml = (value: string): string =>
  value.replace(
    /[&<>'"]/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "'": "&#39;",
        '"': "&quot;",
      })[character] ?? character,
  );

const emailActionButton = (url: string, label: string, primary = true) => {
  const colors = primary
    ? "background:#0052cc;color:#ffffff;"
    : "background:#ffffff;color:#0052cc;border:1px solid #0052cc;";
  return `<a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;border-radius:6px;${colors}font-size:15px;font-weight:700;text-decoration:none;">${escapeHtml(label)}</a>`;
};

type LetterBlock =
  | { kind: "paragraph"; lines: string[] }
  | { kind: "heading"; level: number; text: string }
  | { kind: "divider" }
  | { kind: "list"; start: number | null; items: string[][] };

const readLetterBlocks = (body: string): LetterBlock[] => {
  const blocks: LetterBlock[] = [];
  let current: LetterBlock | undefined;
  for (const line of body.split(/\r\n?|\n/)) {
    if (!line.trim()) {
      current = undefined;
      continue;
    }
    if (/^ {0,3}-{3,}[ \t]*$/.test(line)) {
      blocks.push({ kind: "divider" });
      current = undefined;
      continue;
    }
    const heading = /^ {0,3}(#{1,6})[ \t]+(.+)$/.exec(line);
    if (heading) {
      blocks.push({
        kind: "heading",
        level: heading[1].length,
        text: heading[2],
      });
      current = undefined;
      continue;
    }
    const item = /^ {0,3}(?:[-+*]|(\d{1,9})[.)])[ \t]+(.*)$/.exec(line);
    if (item) {
      const start = item[1] ? Number(item[1]) : null;
      if (
        current?.kind === "list" &&
        (current.start === null) === (start === null)
      ) {
        current.items.push([item[2]]);
      } else {
        current = { kind: "list", start, items: [[item[2]]] };
        blocks.push(current);
      }
      continue;
    }
    if (current?.kind === "list" && /^(?: {2,}|\t)/.test(line)) {
      current.items.at(-1)?.push(line.trimStart());
      continue;
    }
    if (current?.kind === "paragraph") {
      current.lines.push(line);
    } else {
      current = { kind: "paragraph", lines: [line] };
      blocks.push(current);
    }
  }
  return blocks;
};

const renderLetterLines = (lines: string[]) => {
  const parts = lines.map((line) => markdownInline(line));
  return {
    text: parts
      .map((line) =>
        line
          .map((part) =>
            part.kind === "link" ? `${part.text} (${part.href})` : part.text,
          )
          .join(""),
      )
      .join("\n"),
    html: parts
      .map((line) =>
        line
          .map((part) => {
            const text = escapeHtml(part.text);
            if (part.kind === "strong") return `<strong>${text}</strong>`;
            if (part.kind === "code") return `<code>${text}</code>`;
            if (part.kind === "link")
              return `<a href="${escapeHtml(part.href)}" style="color:#0052cc;text-decoration:underline;">${text}</a>`;
            return text;
          })
          .join(""),
      )
      .join("<br>"),
  };
};

const renderLetterBody = (body: string) => {
  const blocks = readLetterBlocks(body).map((block) => {
    if (block.kind === "divider") {
      return {
        text: "---",
        html: '<hr style="margin:20px 0;border:0;border-top:1px solid #cbd5e1;">',
      };
    }
    if (block.kind === "list") {
      const items = block.items.map(renderLetterLines);
      const tag = block.start === null ? "ul" : "ol";
      const start =
        block.start === null || block.start === 1
          ? ""
          : ` start="${block.start}"`;
      return {
        html: `<${tag}${start} style="margin:0 0 16px;padding-left:24px;">${items.map(({ html }) => `<li>${html}</li>`).join("")}</${tag}>`,
        text: items
          .map(
            ({ text }, index) =>
              `${block.start === null ? "-" : `${block.start + index}.`} ${text.replaceAll("\n", "\n  ")}`,
          )
          .join("\n"),
      };
    }
    if (block.kind === "heading") {
      const { text, html } = renderLetterLines([block.text]);
      const tag = `h${Math.min(block.level + 1, 6)}`;
      return {
        text,
        html: `<${tag} style="margin:0 0 12px;font-size:17px;">${html}</${tag}>`,
      };
    }
    const { text, html } = renderLetterLines(block.lines);
    return { text, html: `<p style="margin:0 0 16px;">${html}</p>` };
  });
  return {
    html: `<div style="margin:0 0 24px;overflow-wrap:anywhere;">${blocks.map(({ html }) => html).join("")}</div>`,
    text: blocks.map(({ text }) => text).join("\n\n"),
  };
};

const formatMonth = (month: string): string => {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  return match ? `${match[1]}年${Number(match[2])}月分` : month;
};

const formatDate = (date: string): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match
    ? `${match[1]}年${Number(match[2])}月${Number(match[3])}日`
    : date;
};

const formatJstDateTime = (date: Date): string =>
  new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);

const formatYen = (amount: number): string =>
  `${new Intl.NumberFormat("ja-JP").format(amount)}円`;

type EmailContent = {
  subject: string;
  greeting: string;
  appreciation?: string;
  introduction: string;
  actionLabel: string;
  actionPath?: string;
  letter?: string;
  showSettlementAction?: boolean;
  details: Array<{ label: string; value: string }>;
};

const buildEmailContent = (
  input: SettlementNotificationInput,
): EmailContent => {
  const month = formatMonth(input.month);
  const repeat = input.isRepeat
    ? input.type === "settlement_submitted"
      ? "（再申請）"
      : input.type === "settlement_approved"
        ? "（再承認）"
        : "（再処理）"
    : "";
  const amountDetails = [
    { label: "精算額（税抜）", value: formatYen(input.taxExcludedYen) },
    { label: "支払金額（税込）", value: formatYen(input.taxIncludedYen) },
  ];

  if (input.type === "settlement_submitted") {
    return {
      subject: `【要確認】${input.workerDisplayName}さんが${month}の月次確定申請を提出しました${repeat}`,
      greeting: "TechGuide管理者のみなさま",
      introduction: `${input.workerDisplayName}さんから${month}の月次確定申請が届きました。内容を確認し、承認手続きをお願いします。`,
      actionLabel: "申請内容を確認・承認する",
      details: [
        { label: "対象月", value: month },
        {
          label: "申請者",
          value: `${input.workerDisplayName} (@${input.assigneeLogin})`,
        },
        ...amountDetails,
        { label: "申請日時", value: formatJstDateTime(input.occurredAt) },
      ],
    };
  }

  if (input.type === "settlement_approved") {
    return {
      subject: `【TechGuide】${month}の月次精算が承認されました${repeat}`,
      greeting: `${input.workerDisplayName}さん`,
      appreciation:
        "今月もTechGuideの業務にお力添えいただき、ありがとうございます。",
      introduction: `${month}の月次精算が承認されました。支払金額と支払い予定日をご確認ください。`,
      actionLabel: "精算内容を確認する",
      details: [
        { label: "対象月", value: month },
        ...amountDetails,
        ...(input.scheduledDate
          ? [
              {
                label: "支払い予定日",
                value: formatDate(input.scheduledDate),
              },
            ]
          : []),
        { label: "承認日時", value: formatJstDateTime(input.occurredAt) },
      ],
    };
  }

  if (input.type === "monthly_submission_reminder") {
    const applicationRequired =
      input.monthlySubmissionStatus === "required" ||
      input.monthlySubmissionStatus === "resubmit";
    const templates =
      input.monthlyLetterTemplates ?? defaultMonthlyLetterTemplates;
    const variables = monthlyLetterVariableValues(input);
    const settlementMessages = {
      required: `${month}の月次確定申請がまだ提出されていません。内容を確認し、3日を目安に申請してください。3日以降も申請できます。`,
      waiting: `${month}の精算は運営での確認が必要です。今のところ申請の操作は不要です。`,
      in_progress: `${month}の稼働に計測中の記録があります。作業を終えている場合は、稼働画面から計測を停止してください。`,
      resubmit: `${month}の申請内容に変更があります。明細を確認して再申請をお願いします。`,
      submitted: `${month}の月次確定申請は提出済みです。`,
      approved: `${month}の月次精算は承認済みです。`,
      not_required: `${month}は月次確定申請の対象となる精算がありません。`,
    };
    return {
      subject: renderMonthlyLetterTemplate(
        applicationRequired
          ? templates.requiredSubject
          : templates.standardSubject,
        variables,
      ),
      greeting: `${input.workerDisplayName}さん`,
      letter: renderMonthlyLetterTemplate(
        input.monthlyLetterBody?.trim() || templates.defaultBody,
        variables,
      ),
      introduction:
        settlementMessages[input.monthlySubmissionStatus ?? "not_required"],
      actionLabel: "今月のアンケートに回答する",
      actionPath: workerSurveyEntryHref(addMonths(input.month, 1)),
      showSettlementAction: applicationRequired,
      details: [],
    };
  }

  if (input.type === "monthly_letter_missing") {
    return {
      subject: `【TechGuide】${month}の作業者向けのお手紙が未記入です`,
      greeting: "TechGuide管理者のみなさま",
      introduction: `作業者向けのお手紙が未記入です。${formatMonthLabel(input.month)}1日午前${monthlyLetterCutoffHour}時（日本時間）までに本文を保存してください。空欄のままの場合は共通設定のデフォルト文を配信します。`,
      actionLabel: "次回配信のお手紙を書く",
      actionPath: monthlyLetterAdminHref,
      details: [],
    };
  }

  if (input.type === "supplemental_payment_scheduled") {
    return {
      subject: `【TechGuide】${month}の追加支払い予定が確定しました`,
      greeting: `${input.workerDisplayName}さん`,
      appreciation: "TechGuideの業務にお力添えいただき、ありがとうございます。",
      introduction: `${month}に帰属する固定報酬を追加支払いとして計上しました。支払金額と支払い予定日をご確認ください。`,
      actionLabel: "追加支払いを確認する",
      details: [
        { label: "成果の帰属月", value: month },
        ...amountDetails,
        ...(input.scheduledDate
          ? [
              {
                label: "支払い予定日",
                value: formatDate(input.scheduledDate),
              },
            ]
          : []),
      ],
    };
  }

  if (input.type === "supplemental_payment_paid") {
    return {
      subject: `【TechGuide】${month}分の追加支払いが完了しました${repeat}`,
      greeting: `${input.workerDisplayName}さん`,
      appreciation:
        "TechGuideの業務にお力添えいただき、ありがとうございました。",
      introduction: `${month}に帰属する固定報酬の追加支払いが完了しました。`,
      actionLabel: "追加支払いを確認する",
      details: [
        { label: "成果の帰属月", value: month },
        ...amountDetails,
        ...(input.paidOn
          ? [{ label: "支払日", value: formatDate(input.paidOn) }]
          : []),
      ],
    };
  }

  return {
    subject: `【TechGuide】${month}のお支払いが完了しました${repeat}`,
    greeting: `${input.workerDisplayName}さん`,
    appreciation:
      "今月もTechGuideの業務にお力添えいただき、ありがとうございました。",
    introduction: `${month}のお支払いが完了しました。支払内容をご確認ください。`,
    actionLabel: "支払い内容を確認する",
    details: [
      { label: "対象月", value: month },
      ...amountDetails,
      ...(input.paidOn
        ? [{ label: "支払日", value: formatDate(input.paidOn) }]
        : []),
      ...(input.workerComment
        ? [{ label: "管理者からのコメント", value: input.workerComment }]
        : []),
    ],
  };
};

export const buildSettlementNotification = (
  input: SettlementNotificationInput,
  appOrigin: string,
  hasReplyTo = false,
): NotificationMessage => {
  const origin = appOrigin.replace(/\/$/, "");
  const detailUrl = `${origin}/settlements/${encodeURIComponent(input.month)}/${encodeURIComponent(input.assigneeLogin)}`;
  const noticeUrl = input.supplementalPaymentId
    ? `${detailUrl}/notice?supplemental=${encodeURIComponent(input.supplementalPaymentId)}`
    : `${detailUrl}/notice`;
  const content = buildEmailContent(input);
  const letter = content.letter ? renderLetterBody(content.letter) : undefined;
  const actionUrl = content.actionPath
    ? `${origin}${content.actionPath}`
    : detailUrl;
  const settlementLabel = "月次精算を確認・申請する";
  const textDetails = content.details
    .map(({ label, value }) => `${label}: ${value}`)
    .join("\n");
  const noticeText = input.hasPaymentNotice
    ? `\n支払い通知書を確認する\n${noticeUrl}\n`
    : "";
  const replyText = hasReplyTo
    ? "ご不明な点は、このメールへの返信でお問い合わせください。"
    : "このメールには返信できません。お問い合わせは管理者へお願いします。";
  const text = [
    `${content.greeting}\n`,
    content.appreciation,
    letter?.text,
    content.introduction,
    content.showSettlementAction ? `${settlementLabel}\n${detailUrl}` : "",
    textDetails,
    `${content.actionLabel}\n${actionUrl}`,
    noticeText.trim(),
    replyText,
    "※このメールはTechGuideの稼働精算システムから自動送信されています。",
  ]
    .filter(Boolean)
    .join("\n\n");

  const htmlDetails = content.details
    .map(
      ({ label, value }) =>
        `<tr><th style="padding:10px 12px;text-align:left;color:#52606d;font-size:13px;font-weight:600;border-bottom:1px solid #e8edf2;white-space:nowrap;">${escapeHtml(label)}</th><td style="padding:10px 12px;color:#172b4d;font-size:14px;border-bottom:1px solid #e8edf2;">${escapeHtml(value)}</td></tr>`,
    )
    .join("");
  const noticeHtml = input.hasPaymentNotice
    ? `<p style="margin:16px 0 0;"><a href="${escapeHtml(noticeUrl)}" style="color:#0052cc;font-size:14px;font-weight:600;">支払い通知書を確認する</a></p>`
    : "";
  const appreciationHtml = content.appreciation
    ? `<p style="margin:0 0 16px;font-size:15px;">${escapeHtml(content.appreciation)}</p>`
    : "";
  const letterHtml = letter?.html ?? "";
  const settlementHtml = content.showSettlementAction
    ? `<p style="margin:0 0 12px;">${emailActionButton(detailUrl, settlementLabel)}</p>`
    : "";
  const actionHtml = emailActionButton(
    actionUrl,
    content.actionLabel,
    !content.showSettlementAction,
  );
  const detailsHtml = htmlDetails
    ? `<table role="presentation" style="width:100%;margin:0 0 24px;border-collapse:collapse;background:#f8fafc;border:1px solid #e8edf2;">${htmlDetails}</table>`
    : "";
  const html = `<div style="margin:0 auto;max-width:640px;padding:32px 24px;color:#172b4d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.7;"><p style="margin:0 0 20px;font-size:15px;">${escapeHtml(content.greeting)}</p><h1 style="margin:0 0 16px;font-size:22px;line-height:1.4;">${escapeHtml(content.subject)}</h1>${appreciationHtml}${letterHtml}<p style="margin:0 0 24px;font-size:15px;">${escapeHtml(content.introduction)}</p>${settlementHtml}${detailsHtml}<p style="margin:0;">${actionHtml}</p>${noticeHtml}<hr style="margin:28px 0 20px;border:0;border-top:1px solid #e8edf2;"><p style="margin:0 0 8px;color:#52606d;font-size:13px;">${escapeHtml(replyText)}</p><p style="margin:0;color:#7a869a;font-size:12px;">※このメールはTechGuideの稼働精算システムから自動送信されています。</p></div>`;

  return {
    subject: content.subject,
    text,
    html,
  };
};
