import { env } from "$lib/server/env";
import { isLocalImpersonationActive } from "$lib/server/auth/localImpersonationContext";
import { graphQL } from "$lib/server/github/githubGraphqlClient";
import {
  fetchProjectFields,
  setProjectItemStatus,
  clearProjectIssuesCache,
} from "$lib/server/github/projectClient";
import {
  PROJECT_OWNER,
  requiredProjectFields,
} from "$lib/server/github/projectTypes";
import { updateProjectItemFieldValueMutation } from "$lib/server/github/projectQueries";
import type { ReviewTask } from "$lib/server/db/schema";
import { ensure, ReviewError } from "./validation";
import { releaseUnissued, updateTask } from "./repository";

interface GithubIssue {
  number: number;
  node_id: string;
  body: string;
  state: string;
  assignees: { login: string }[];
  pull_request?: unknown;
}
const marker = (task: ReviewTask) => `<!-- techguide-order:${task.id} -->`;
export function allowWrite() {
  ensure(
    !isLocalImpersonationActive(),
    "擬似ログイン中は依頼を操作できません。",
  );
  ensure(
    env.e2eTestMode || env.vercelEnvironment === "production",
    "実際のGitHub連携は本番の管理画面から操作してください。",
  );
}

class RejectedCreate extends ReviewError {}
async function github<T>(
  repo: string,
  path = "",
  method = "GET",
  body?: unknown,
): Promise<T> {
  ensure(env.githubProjectToken && !env.e2eTestMode);
  const res = await fetch(
    `https://api.github.com/repos/${PROJECT_OWNER}/${repo}${path}`,
    {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: `Bearer ${env.githubProjectToken}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    },
  );
  if (
    method === "POST" &&
    path === "/issues" &&
    [400, 401, 403, 404, 410, 422].includes(res.status)
  )
    throw new RejectedCreate(
      `GitHubでIssueを作成できませんでした（${res.status}）。依頼は確定していません。権限と入力を確認した後、再読み込みしてください。`,
    );
  ensure(
    res.ok,
    `GitHubの権限、依頼先と担当者を確認してください（${res.status}）。`,
  );
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export async function checkOrder(
  repo: string,
  login: string,
  publicIssue = false,
) {
  allowWrite();
  if (env.e2eTestMode) return;
  const info = await github<{
    private: boolean;
    has_issues: boolean;
    archived: boolean;
    full_name: string;
  }>(repo);
  ensure(
    info.private === !publicIssue,
    "選択した公開範囲とGitHubが一致しません。公開・非公開を確認してください。",
  );
  ensure(
    info.has_issues &&
      !info.archived &&
      info.full_name === `${PROJECT_OWNER}/${repo}`,
    "Issueが有効なリポジトリ名を、大文字と小文字を区別して指定してください。",
  );
  await github(repo, "/assignees/" + encodeURIComponent(login));
  await paymentFields();
}
async function paymentFields() {
  const { projectId, fields } = await fetchProjectFields();
  function choice(name: string, value: string) {
    const field = fields.find((f) => f.name === name);
    const option =
      field?.__typename === "ProjectV2SingleSelectField" &&
      field.options.find((o) => o.name === value);
    ensure(field && option, "外注管理の選択肢を確認してください。");
    return { fieldId: field.id, optionId: option.id };
  }
  const amount = fields.find(
    (f) =>
      f.name === requiredProjectFields.fixedReward && f.dataType === "NUMBER",
  );
  ensure(amount, "外注管理の固定報酬額の設定を確認してください。");
  return {
    projectId,
    amount: amount.id,
    mode: choice(requiredProjectFields.rewardMode, "固定"),
    todo: choice(requiredProjectFields.status, "Todo"),
  };
}
async function setupItem(node: string, reward: number) {
  const { projectId, amount, mode, todo } = await paymentFields();
  const result = await graphQL<{
    data: { addProjectV2ItemById: { item: { id: string } } };
  }>(
    `mutation AssignReview($projectId: ID!, $node: ID!) {
 addProjectV2ItemById(input:{projectId:$projectId,contentId:$node}) {item{id}}}`,
    { projectId, node },
  );
  const itemId = result.data.addProjectV2ItemById.item.id;
  await graphQL(
    `mutation SetPrice($projectId:ID!, $itemId:ID!, $fieldId:ID!, $amount:Float!){
 updateProjectV2ItemFieldValue(input:{projectId:$projectId,itemId:$itemId,fieldId:$fieldId,value:{number:$amount}}){projectV2Item{id}}}`,
    { projectId, itemId, fieldId: amount, amount: reward },
  );
  for (const field of [mode, todo])
    await graphQL(updateProjectItemFieldValueMutation, {
      projectId,
      itemId,
      ...field,
    });
  return itemId;
}
function validateIdentity(issue: GithubIssue, task: ReviewTask) {
  ensure(
    !issue.pull_request &&
      issue.body?.includes(marker(task)) &&
      (!task.issueNode || issue.node_id === task.issueNode),
    "依頼とIssueが一致しません。",
  );
  ensure(
    issue.assignees.every(
      (a) => a.login.toLowerCase() === task.login.toLowerCase(),
    ),
    "別の担当者が設定されています。",
  );
}

// 作成応答を失った場合は再POSTしない。管理者が指定した既存番号と固有の印を照合する。
export async function issueOrder(reserved: ReviewTask, recoverNumber?: number) {
  let task = reserved;
  const terms = task.terms!;
  try {
    allowWrite();
    if (env.e2eTestMode) {
      const n = parseInt(task.id.slice(0, 7), 16) + 1000;
      return await updateTask(task, {
        state: "offered",
        issueNode: "test-" + task.id,
        issueNumber: n,
        projectItemId: "test-item-" + task.id,
      });
    }
    const number = task.issueNumber ?? recoverNumber;
    const issue = number
      ? await github<GithubIssue>(terms.repo, "/issues/" + number)
      : await github<GithubIssue>(terms.repo, "/issues", "POST", {
          title: terms.title,
          body: [terms.body, "提出期限　" + terms.due, marker(task)].join(
            "\n\n",
          ),
        });
    validateIdentity(issue, task);
    ensure(issue.state === "open", "Issueの状態を確認してください。");
    task = await updateTask(task, {
      issueNumber: issue.number,
      issueNode: issue.node_id,
    });
    const projectItemId = await setupItem(issue.node_id, terms.reward);
    const assigned = await github<GithubIssue>(
      terms.repo,
      `/issues/${issue.number}/assignees`,
      "POST",
      { assignees: [task.login] },
    );
    validateIdentity(assigned, task);
    ensure(
      assigned.assignees.length === 1,
      "担当者を割り当てられませんでした。",
    );
    return await updateTask(task, { state: "offered", projectItemId });
  } catch (e) {
    if (e instanceof RejectedCreate) {
      await releaseUnissued(task);
      throw e;
    }
    await updateTask(task, { state: "failed" });
    throw new ReviewError(
      (e instanceof ReviewError
        ? e.message
        : "GitHub連携を完了できませんでした。") +
        "再読み込み後、同じ依頼から連携を再開してください。",
    );
  } finally {
    clearProjectIssuesCache();
  }
}
export async function finishOrder(task: ReviewTask, decline: boolean) {
  allowWrite();
  if (env.e2eTestMode) return;
  const repo = task.terms!.repo,
    path = "/issues/" + task.issueNumber;
  const issue = await github<GithubIssue>(repo, path);
  validateIdentity(issue, task);
  ensure(issue.assignees.length === 1 && task.projectItemId);
  await setProjectItemStatus(task.projectItemId, decline ? "Reject" : "Done");
  if (issue.state !== "closed")
    await github(repo, path, "PATCH", {
      state: "closed",
      state_reason: decline ? "not_planned" : "completed",
    });
  clearProjectIssuesCache();
}
