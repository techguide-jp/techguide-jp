import { submissionStatus } from "$lib/submissionReadiness";
import type { loadSettlementMonth } from "./settlementService";
import { normalizeNotificationLogin } from "$lib/server/notifications/contactRepository";
export const guidanceFor = (
  settlement: Awaited<ReturnType<typeof loadSettlementMonth>>,
) => {
  const submissions = new Map(
    settlement.submissions.map((entry) => [
      normalizeNotificationLogin(entry.assigneeLogin),
      entry,
    ]),
  );
  const approvedLogins = new Set(
    settlement.snapshots.map(({ assigneeLogin }) =>
      normalizeNotificationLogin(assigneeLogin),
    ),
  );
  const summariesByLogin = new Map(
    settlement.summaries.map((summary) => [
      normalizeNotificationLogin(summary.assigneeLogin),
      summary,
    ]),
  );

  return (workerLogin: string) => {
    const login = normalizeNotificationLogin(workerLogin);
    const summary = summariesByLogin.get(login);
    return {
      summary,
      monthlySubmissionStatus: submissionStatus(
        summary,
        submissions.get(login),
        approvedLogins.has(login),
      ),
    };
  };
};
