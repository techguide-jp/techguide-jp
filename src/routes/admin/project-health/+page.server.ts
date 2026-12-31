import { missingRewardTerms } from "$lib/rewardReadiness";
import { fail } from "@sveltejs/kit";
import { requireAdmin } from "$lib/server/auth/guards";
import { listRecentAuditLogs } from "$lib/server/audit/auditRepository";
import { fetchProjectIssuesForPage } from "$lib/server/github/projectClient";
import { listPendingProjectStatusSyncs } from "$lib/server/github/statusSyncRepository";
import { retryProjectStatusSync } from "$lib/server/github/statusSyncService";
import {
  cleanupExpiredSessions,
  loadOperationalHealth,
} from "$lib/server/ops/operationalHealth";

export const load = async (event) => {
  const user = requireAdmin(event);
  const [projectResult, statusSyncs, operationalHealth, auditLogs] =
    await Promise.all([
      fetchProjectIssuesForPage(),
      listPendingProjectStatusSyncs(),
      loadOperationalHealth(),
      listRecentAuditLogs(),
    ]);
  const { health, issues, projectFetchError } = projectResult;

  return {
    user,
    health,
    issues,
    statusSyncs,
    operationalHealth,
    auditLogs,
    projectFetchError,
    issueWarnings: issues
      .map((issue) => {
        const warnings: string[] = [];
        if (issue.assignees.length !== 1)
          warnings.push("assigneeが単一ではありません");
        warnings.push(
          ...missingRewardTerms(issue).map(
            (term) => term + "が未入力または不正です",
          ),
        );
        return { issue, warnings };
      })
      .filter((entry) => entry.warnings.length > 0),
  };
};

export const actions = {
  retryStatusSync: async (event) => {
    const user = requireAdmin(event);
    const formData = await event.request.formData();
    const syncId = String(formData.get("syncId") ?? "");
    const result = await retryProjectStatusSync(syncId, user.login, true);
    if (!result.ok) return fail(400, { message: result.message });
    return { message: result.message };
  },
  cleanupExpiredSessions: async (event) => {
    const user = requireAdmin(event);
    const { deletedCount } = await cleanupExpiredSessions(user.login);
    return { message: `${deletedCount}件の期限切れセッションを削除しました。` };
  },
};
