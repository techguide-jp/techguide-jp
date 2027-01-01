import { isNotNull } from "drizzle-orm";
import { db } from "$lib/server/db/client";
import { reviewTasks as tasks } from "$lib/server/db/schema";
import type { ProjectIssue } from "$lib/server/github/projectTypes";
import { env } from "$lib/server/env";

export async function reviewFixtures(): Promise<ProjectIssue[]> {
  if (!env.e2eTestMode) return [];
  const rows = await db
    .select()
    .from(tasks)
    .where(isNotNull(tasks.projectItemId));
  return rows.map((row) => {
    const done = row.state === "completed",
      closed = done || row.state === "declined";
    return {
      projectItemId: row.projectItemId!,
      repository: row.repository!,
      number: row.issueNumber!,
      title: row.terms!.title,
      state: closed ? "CLOSED" : "OPEN",
      url: `https://github.com/${row.repository}/issues/${row.issueNumber}`,
      createdAt: row.createdAt.toISOString(),
      closedAt: closed ? row.updatedAt.toISOString() : null,
      assignees: [row.login],
      status: done ? "Done" : closed ? "Reject" : "Todo",
      rewardMode: "固定",
      fixedRewardYen: row.terms!.reward,
      hourlyRateYen: null,
      extraCapYen: null,
    };
  });
}
