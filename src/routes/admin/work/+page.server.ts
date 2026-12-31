import { requireAdmin } from "$lib/server/auth/guards";
import { loadAdminWorkDashboard } from "$lib/server/admin/adminWorkService";

import { listActiveCompletionReports } from "$lib/server/completions/completionRepository";
import { env } from "$lib/server/env";
export const load = async (event) => {
  requireAdmin(event);
  const [dashboard, reports] = await Promise.all([
    loadAdminWorkDashboard(),
    env.settlementRuleV2Enabled
      ? listActiveCompletionReports()
      : Promise.resolve([]),
  ]);
  return {
    ...dashboard,
    waiting: reports
      .filter((report) => !report.eligibilityConfirmedAt)
      .map(({ id, issueNumber, issueTitle, issueUrl, assigneeLogin }) => ({
        id,
        issueNumber,
        issueTitle,
        issueUrl,
        assigneeLogin,
      })),
  };
};
