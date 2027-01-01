import { and, eq } from "drizzle-orm";
import { redirect, error, type RequestEvent } from "@sveltejs/kit";
import { db } from "$lib/server/db/client";
import { reviewCampaigns as campaigns } from "$lib/server/db/schema";
import { requireUser, requireAdmin } from "$lib/server/auth/guards";
import { todayJst, type Campaign, completeText } from "$lib/reviews/model";
import { handleAction, idSchema, readData } from "./actions";
import { readApplication, readCampaign, ensure, repoName } from "./validation";
import {
  getCampaign,
  getTask,
  updateTask,
  applyForCampaign,
  listTasks,
  reservedSlots,
} from "./repository";
import { checkOrder, issueOrder } from "./github";
import { PROJECT_OWNER } from "$lib/server/github/projectTypes";

async function findCampaign(id: string) {
  if (!idSchema.safeParse(id).success) error(404, "募集が見つかりません。");
  return (await getCampaign(id)) ?? error(404, "募集が見つかりません。");
}
export const loadCampaign = async (event: RequestEvent, admin: boolean) => {
  const user = admin ? requireAdmin(event) : requireUser(event);
  event.setHeaders({ "cache-control": "private, no-store" });
  const id = event.params.campaign!;
  if (admin && id === "new")
    return { campaign: null, tasks: [], full: [] as string[] };
  const campaign = await findCampaign(id);
  if (!admin && campaign.state === "draft")
    error(404, "募集が見つかりません。");
  const [tasks, slots] = await Promise.all([
    listTasks({ campaignId: id, login: admin ? undefined : user.login }),
    reservedSlots(id),
  ]);
  const full = Object.keys(campaign.terms.slots).filter(
    (d) =>
      slots.filter((s) => s?.startsWith(d + ":")).length >=
      campaign.terms.slots[d],
  );
  return { campaign, tasks, full };
};

export const apply = (event: RequestEvent) =>
  handleAction(async () => {
    const user = requireUser(event);
    const c = await findCampaign(event.params.campaign!);
    ensure(
      c.state === "open" && c.terms.deadline >= todayJst(),
      "応募は締め切りました。",
    );
    const a = readApplication(
      readData(await event.request.formData()),
      c.terms,
    );
    const used = await reservedSlots(c.id);
    ensure(
      used.filter((s) => s?.startsWith(a.device + ":")).length <
        c.terms.slots[a.device],
      "この端末の募集は終了しました。",
    );
    await applyForCampaign(c.id, user.login, a);
    return "応募を受け付けました。";
  });
export const reviewText = (c: Campaign) =>
  [
    c.goal,
    "## 試してほしい場面",
    ...c.scenes.map((s, i) => `${i + 1}. ${s}`),
    "## 完了条件",
    completeText,
    "TechGuideにログインし、ホームからレビューを提出してください。",
  ].join("\n\n");
export const manageCampaign = (event: RequestEvent) =>
  handleAction(async () => {
    const user = requireAdmin(event),
      id = event.params.campaign!;
    const form = await event.request.formData(),
      action = form.get("intent");
    const c = id === "new" ? null : await findCampaign(id);
    if (action === "draft" || action === "publish" || action === "close") {
      const close = action === "close",
        publish = action === "publish";
      const state = close ? "closed" : publish ? "open" : "draft";
      ensure(close ? c?.state === "open" : !c || c.state === "draft");
      const terms = close ? c!.terms : readCampaign(readData(form), publish);
      if (!c) {
        const [created] = await db
          .insert(campaigns)
          .values({ state, terms, author: user.login })
          .returning();
        redirect(303, "/admin/reviews/" + created.id);
      }
      const [saved] = await db
        .update(campaigns)
        .set({ state, terms, version: c.version + 1, updatedAt: new Date() })
        .where(
          and(
            eq(campaigns.id, id),
            eq(campaigns.version, Number(form.get("version"))),
          ),
        )
        .returning();
      ensure(saved);
      return close
        ? "締め切りました。"
        : publish
          ? "公開しました。"
          : "下書きを保存しました。";
    }
    ensure(c && c.state !== "draft");
    const task = await getTask(idSchema.parse(form.get("task")));
    ensure(
      task &&
        task.campaignId === id &&
        task.version === Number(form.get("version")) &&
        task.state === "applied" &&
        !task.proposal,
    );
    if (action === "pass") {
      await updateTask(task, { state: "passed" });
      return "見送りを記録しました。";
    }
    ensure(
      action === "offer" && c.terms.due >= todayJst(),
      "提出期限を過ぎた募集には依頼できません。",
    );
    const repo = repoName.parse(form.get("repo"));
    const publicIssue = form.get("visibility") === "public";
    await checkOrder(repo, task.login, publicIssue);
    const device = task.application.device;
    const used = await reservedSlots(c.id);
    const slot = Array.from(
      { length: c.terms.slots[device] },
      (_, i) => device + ":" + i,
    ).find((s) => !used.includes(s));
    ensure(slot, "この端末の募集枠が埋まりました。");
    const reserved = await updateTask(task, {
      state: "preparing",
      slot,
      repository: PROJECT_OWNER + "/" + repo,
      issuedBy: user.login,
      terms: {
        repo,
        publicIssue,
        title: c.terms.title,
        body: reviewText(c.terms),
        reward: c.terms.reward,
        due: c.terms.due,
      },
    });
    await issueOrder(reserved);
    return "レビューを依頼しました。";
  });
