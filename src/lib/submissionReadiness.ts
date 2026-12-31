import type { WorkSession } from "$lib/server/db/schema";
import type { SettlementSummary } from "$lib/server/settlements/settlementTypes";
import type { MonthlyLetterSubmissionStatus } from "$lib/monthlyLetter";

const isOpenSession = (session: WorkSession): boolean =>
  !session.endedAt && !session.excludedAt;

export const getWorkSubmissionBlockingReasons = (
  summary: SettlementSummary,
): string[] => {
  return [
    ...summary.blockingReasons,
    ...summary.pendingRequests.map(
      (request) =>
        `未処理の修正申請: ${request.repository}#${request.issueNumber}`,
    ),
    ...summary.lines.flatMap((line) =>
      line.sessions
        .filter(isOpenSession)
        .map(
          (session) =>
            `終了していない稼働ログ: ${session.repository}#${session.issueNumber}`,
        ),
    ),
    ...summary.unsettledProjectIssues.flatMap((line) =>
      line.sessions
        .filter(isOpenSession)
        .map(
          (session) =>
            `終了していない未精算予定ログ: ${session.repository}#${session.issueNumber}`,
        ),
    ),
    ...summary.unsettledIssueSessions
      .filter(isOpenSession)
      .map(
        (session) =>
          `終了していない未精算予定ログ: ${session.repository}#${session.issueNumber}`,
      ),
  ];
};

export const groupSubmissionTasks = (reasons: string[]) => {
  const timeReviews = new Set<string>();
  const unfinishedWork = new Set<string>();
  const settlementSettings = new Set<string>();
  // 既存の精算・スナップショットの理由は変えず、画面で担当者と次の操作に整理する。
  for (const reason of reasons) {
    if (reason.startsWith("未処理の修正申請: ")) {
      timeReviews.add(reason.slice("未処理の修正申請: ".length));
    } else if (
      /^(未終了ログ|終了していない稼働ログ|終了していない未精算予定ログ): /.test(
        reason,
      )
    ) {
      unfinishedWork.add(reason.slice(reason.indexOf(": ") + 2));
    } else {
      settlementSettings.add(reason);
    }
  }
  return {
    timeReviews: [...timeReviews],
    unfinishedWork: [...unfinishedWork],
    settlementSettings: [...settlementSettings],
  };
};

export type SubmissionNotice = {
  month: string;
  assignee: string;
  kind: "ready" | "waiting";
} | null;

export const submissionNextStep = (input: {
  month: string;
  assignee: string;
  required: boolean;
  projectFetchError: string | null;
  blockingReasons: string[];
  submission: { hasChanges: boolean | null } | null;
}): SubmissionNotice => {
  if (input.projectFetchError) return null;
  const identity = { month: input.month, assignee: input.assignee };
  if (groupSubmissionTasks(input.blockingReasons).timeReviews.length)
    return { ...identity, kind: "waiting" };
  if (
    input.required &&
    !input.blockingReasons.length &&
    (!input.submission || input.submission.hasChanges)
  )
    return { ...identity, kind: "ready" };
  return null;
};

export const submissionStatus = (
  summary: SettlementSummary | undefined,
  submission: { hasChanges?: boolean | null } | undefined,
  approved: boolean,
): MonthlyLetterSubmissionStatus => {
  if (approved) return "approved";
  if (summary) {
    const tasks = groupSubmissionTasks(
      getWorkSubmissionBlockingReasons(summary),
    );
    if (tasks.settlementSettings.length || tasks.timeReviews.length)
      return "waiting";
    if (tasks.unfinishedWork.length) return "in_progress";
  }
  if (submission && !submission.hasChanges) return "submitted";
  if (!summary?.approvalRequired) return "not_required";
  return submission ? "resubmit" : "required";
};
