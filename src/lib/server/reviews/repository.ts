import {
  and,
  desc,
  eq,
  getTableColumns,
  ne,
  notInArray,
  sql,
} from "drizzle-orm";
import { db } from "$lib/server/db/client";
import {
  reviewCampaigns as campaigns,
  reviewTasks as tasks,
  type ReviewTask,
} from "$lib/server/db/schema";
import { todayJst, waiting } from "$lib/reviews/model";
import { ensure } from "./validation";

export const getCampaign = async (id: string) =>
  (await db.select().from(campaigns).where(eq(campaigns.id, id)))[0];
export const getTask = async (id: string) =>
  (await db.select().from(tasks).where(eq(tasks.id, id)))[0];
export const getIssueTask = async (repository: string, number: number) =>
  (
    await db
      .select({
        id: tasks.id,
        proposal: tasks.proposal,
        state: tasks.state,
        login: tasks.login,
      })
      .from(tasks)
      .where(
        and(eq(tasks.repository, repository), eq(tasks.issueNumber, number)),
      )
  )[0];
export const listCampaigns = async (admin = false) =>
  db
    .select()
    .from(campaigns)
    .where(
      admin
        ? undefined
        : and(
            eq(campaigns.state, "open"),
            sql`${campaigns.terms}->>'deadline' >= ${todayJst()}`,
          ),
    )
    .orderBy(desc(campaigns.createdAt));
export const listTasks = async (filter: {
  login?: string;
  campaignId?: string;
}) => {
  const {
    id,
    login,
    proposal,
    campaignId,
    state,
    terms,
    application,
    version,
    slot,
    repository,
    issueNumber,
    createdAt,
  } = getTableColumns(tasks);
  const rows = await db
    .select({
      id,
      login,
      proposal,
      campaignId,
      state,
      terms,
      application,
      version,
      slot,
      repository,
      issueNumber,
      createdAt,
      discussions: tasks.discussions,
      title: sql<string>`${campaigns.terms}->>'title'`,
    })
    .from(tasks)
    .innerJoin(campaigns, eq(campaignId, campaigns.id))
    .where(
      and(
        filter.login
          ? and(
              eq(login, filter.login),
              notInArray(state, ["preparing", "failed"]),
            )
          : undefined,
        filter.campaignId ? eq(campaignId, filter.campaignId) : undefined,
      ),
    )
    .orderBy(desc(tasks.updatedAt));
  return rows.map(({ discussions, ...row }) => ({
    ...row,
    questions: discussions.filter(waiting).length,
    answers: discussions.filter((d) => d.messages.at(-1)?.admin === false)
      .length,
  }));
};
export const reservedSlots = async (campaignId: string) =>
  (
    await db
      .select({ slot: tasks.slot })
      .from(tasks)
      .where(and(eq(tasks.campaignId, campaignId), ne(tasks.slot, "")))
  ).map((r) => r.slot);
export const updateTask = async (
  task: ReviewTask,
  changes: Partial<ReviewTask>,
) => {
  const [updated] = await db
    .update(tasks)
    .set({ ...changes, updatedAt: new Date(), version: task.version + 1 })
    .where(and(eq(tasks.id, task.id), eq(tasks.version, task.version)))
    .returning();
  ensure(updated);
  return updated;
};
export const addTask = async (input: typeof tasks.$inferInsert) => {
  const [row] = await db
    .insert(tasks)
    .values(input)
    .onConflictDoNothing()
    .returning();
  ensure(row, "この応募・依頼は登録済みです。再読み込みしてご確認ください。");
  return row;
};
// 公開状態を再確認し、締切操作と応募の前後をDBで確定する。
export async function applyForCampaign(
  id: string,
  login: string,
  application: ReviewTask["application"],
) {
  const result = await db.execute(sql`WITH available AS (
 SELECT id FROM review_campaigns WHERE id=${id} AND state='open' AND terms->>'deadline'>=${todayJst()} FOR UPDATE
 ) INSERT INTO review_tasks (campaign_id, login, application)
 SELECT id, ${login}, ${JSON.stringify(application)}::jsonb FROM available ON CONFLICT DO NOTHING RETURNING id`);
  ensure(
    ("rows" in result ? result.rows : result).length,
    "応募済みか、募集が締め切られました。",
  );
}

// 入力を後続の稼働・完了サービスと同じ規則で解釈し、レビューと未受諾依頼の操作を専用画面へ集約する。
export async function needsReviewPage(form: FormData) {
  const entries = Object.fromEntries(form);
  const number = Number(entries.issueNumber);
  if (!Number.isSafeInteger(number) || number < 1 || number > 2147483647)
    return true;
  const task = await getIssueTask(String(entries.repository), number);
  return task && (!task.proposal || task.state !== "accepted");
}

// GitHubが作成前に入力・権限を拒否した場合だけ募集枠を戻す。応答不明の状態で再作成しない。
export async function releaseUnissued(task: ReviewTask) {
  ensure(task.state === "preparing" && !task.issueNumber);
  if (!task.proposal) {
    await updateTask(task, {
      state: "applied",
      slot: null,
      terms: null,
      issuedBy: null,
      repository: null,
    });
    return;
  }
  await db
    .delete(tasks)
    .where(
      and(
        eq(tasks.id, task.id),
        eq(tasks.version, task.version),
        eq(tasks.state, "preparing"),
      ),
    );
}
