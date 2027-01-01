import { it, expect, vi, beforeEach, afterEach } from "vitest";
import type { ReviewTask } from "$lib/server/db/schema";
import {
  issueOrder,
  checkOrder,
  finishOrder,
} from "$lib/server/reviews/github";
import { runWithLocalImpersonation } from "$lib/server/auth/localImpersonationContext";

const { write, release, mutation, change, rest } = vi.hoisted(() => ({
  write: vi.fn(),
  release: vi.fn(),
  mutation: vi.fn(),
  change: vi.fn(),
  rest: vi.fn(),
}));
vi.mock("$lib/server/env", () => ({
  env: { vercelEnvironment: "production", githubProjectToken: "fixture" },
}));
vi.mock("$lib/server/reviews/repository", () => ({
  updateTask: write,
  releaseUnissued: release,
}));
vi.mock("$lib/server/github/githubGraphqlClient", () => ({
  graphQL: mutation,
}));
vi.mock("$lib/server/github/projectClient", () => ({
  clearProjectIssuesCache: vi.fn(),
  setProjectItemStatus: change,
  fetchProjectFields: async () => ({
    projectId: "project",
    fields: [
      { name: "固定報酬額（円・税抜）", id: "price", dataType: "NUMBER" },
      ...[
        ["Status", "Todo"],
        ["報酬方式", "固定"],
      ].map(([name, value]) => ({
        name,
        id: name,
        __typename: "ProjectV2SingleSelectField",
        options: [{ id: value, name: value }],
      })),
    ],
  }),
}));
const task = {
  id: "fixture",
  version: 2,
  login: "member",
  terms: {
    title: "レビュー",
    repo: "sample",
    body: "使い心地",
    due: "2099-01-01",
    reward: 3000,
  },
  state: "preparing",
  application: { note: "非公開メモ" },
} as ReviewTask;
const issue = {
  number: 12,
  node_id: "node",
  state: "open",
  body: "<!-- techguide-order:fixture -->",
  assignees: [],
};
const assigned = { ...issue, assignees: [{ login: "member" }] };
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", rest);
  write.mockImplementation(async (t, patch) => ({
    ...t,
    ...patch,
    version: t.version + 1,
  }));
  mutation.mockResolvedValue({
    data: { addProjectV2ItemById: { item: { id: "item" } } },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});
it("非公開の依頼内容と固定金額を設定してから本人だけを割り当てる", async () => {
  rest
    .mockResolvedValueOnce(Response.json(issue))
    .mockResolvedValueOnce(Response.json(assigned));
  const result = await issueOrder(task);
  expect(result.state).toBe("offered");
  expect(rest.mock.calls[0][1].body).not.toContain("非公開メモ");
  expect(mutation.mock.calls[1][1]).toMatchObject({
    amount: 3000,
    itemId: "item",
  });
  expect(mutation.mock.calls[2][1]).toMatchObject({ optionId: "固定" });
  expect(JSON.parse(rest.mock.calls[1][1].body)).toEqual({
    assignees: ["member"],
  });
  rest
    .mockResolvedValueOnce(Response.json(assigned))
    .mockResolvedValueOnce(Response.json({ ...assigned, state: "closed" }));
  await finishOrder(result, false);
  expect(change).toHaveBeenCalledWith("item", "Done");
  expect(rest.mock.calls.at(-1)?.[1].method).toBe("PATCH");
});
it("再開時は元の番号を読み、異なる依頼のIssueには書き込まない", async () => {
  rest.mockResolvedValueOnce(Response.json({ ...issue, body: "別の依頼" }));
  await expect(issueOrder(task, 12)).rejects.toThrow("一致しません");
  expect(rest).toHaveBeenCalledTimes(1);
  expect(rest.mock.calls[0][1].method).toBe("GET");
  expect(mutation).not.toHaveBeenCalled();
});
it("作成前の権限拒否では枠を解放し、応答不明なら再作成せずに停止する", async () => {
  rest.mockResolvedValueOnce(new Response(null, { status: 403 }));
  await expect(issueOrder(task)).rejects.toThrow("確定していません");
  expect(release).toHaveBeenCalledOnce();
  rest.mockRejectedValueOnce(new Error("timeout"));
  await expect(issueOrder(task)).rejects.toThrow("連携を再開");
  expect(release).toHaveBeenCalledOnce();
  expect(write).toHaveBeenCalledWith(task, { state: "failed" });
});
it("擬似ログインと公開の確認がない書き込みを防ぐ", async () => {
  await expect(
    runWithLocalImpersonation(
      { adminLogin: "admin", targetLogin: "other" },
      () => checkOrder("sample", "member"),
    ),
  ).rejects.toThrow("擬似ログイン");
  expect(rest).not.toHaveBeenCalled();
  rest.mockResolvedValueOnce(Response.json({ private: false }));
  await expect(checkOrder("sample", "member")).rejects.toThrow("非公開");
  expect(rest).toHaveBeenCalledTimes(1);
});

it("公開は管理者が明示して実際の公開範囲が一致したときだけ許可する", async () => {
  const repo = {
    private: false,
    has_issues: true,
    archived: false,
    full_name: "techguide-jp/sample",
  };
  rest
    .mockResolvedValueOnce(Response.json(repo))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  await checkOrder("sample", "member", true);
  rest.mockResolvedValueOnce(Response.json({ ...repo, private: true }));
  await expect(checkOrder("sample", "member", true)).rejects.toThrow(
    "公開範囲",
  );
});
