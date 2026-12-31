import type { ProjectIssue } from "$lib/server/github/projectTypes";

// 上限なしと明示的な0円は有効。契約方式ごとに着手に必要な条件だけ確認する。
export const missingRewardTerms = (
  issue: Pick<ProjectIssue, "rewardMode" | "fixedRewardYen" | "hourlyRateYen">,
): string[] => {
  const terms: string[] = [];
  if (issue.rewardMode !== "固定" && issue.rewardMode !== "ハイブリッド")
    terms.push("報酬方式");
  if (issue.fixedRewardYen === null || issue.fixedRewardYen < 0)
    terms.push("固定報酬額");
  if (
    issue.rewardMode === "ハイブリッド" &&
    (issue.hourlyRateYen === null || issue.hourlyRateYen < 0)
  )
    terms.push("時間単価");
  return terms;
};
