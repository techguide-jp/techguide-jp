import { error, type RequestEvent } from "@sveltejs/kit";
import { z } from "zod";
import { requireAdmin, requireUser } from "$lib/server/auth/guards";
import { env } from "$lib/server/env";
import { getActiveCompletionReport } from "$lib/server/completions/completionRepository";
import {
  performIssueWorkAction,
  findAccessibleWorkIssue,
} from "$lib/server/work/workIssueService";
import { listWorkSessionsForAssignee } from "$lib/server/work/workRepository";
import { clearProjectIssuesCache } from "$lib/server/github/projectClient";
import { PROJECT_OWNER } from "$lib/server/github/projectTypes";
import { decisions, waiting } from "$lib/reviews/model";
import type { ReviewTask } from "$lib/server/db/schema";
import {
  ensure,
  developmentOrder,
  readReport,
  message,
  ReviewError,
} from "./validation";
import {
  getCampaign,
  getTask,
  listTasks,
  updateTask,
  addTask,
} from "./repository";
import { handleAction, idSchema, readData } from "./actions";
import { allowWrite, checkOrder, issueOrder, finishOrder } from "./github";

const submitted = (t: ReviewTask) =>
  ["submitted", "approving", "completed"].includes(t.state);
async function authorize(event: RequestEvent, admin: boolean) {
  const user = admin ? requireAdmin(event) : requireUser(event);
  const id = event.params.task!;
  const task = idSchema.safeParse(id).success ? await getTask(id) : null;
  if (
    !task ||
    (!admin &&
      (task.login !== user.login ||
        ["failed", "preparing"].includes(task.state)))
  )
    error(404, "依頼が見つかりません。");
  const campaign = await getCampaign(task.campaignId);
  return { user, task, campaign };
}

export async function loadTask(event: RequestEvent, admin: boolean) {
  event.setHeaders({ "cache-control": "private, no-store" });
  const { task, campaign } = await authorize(event, admin);
  const {
    issuedBy,
    issueNode,
    slot,
    projectItemId,
    discussions,
    report,
    ...publicFields
  } = task;
  const sessions = task.issueNumber
    ? (await listWorkSessionsForAssignee(task.login)).filter(
        (s) =>
          s.repository === task.repository &&
          s.issueNumber === task.issueNumber,
      )
    : [];
  const related = await listTasks({
    login: task.login,
    campaignId: task.campaignId,
  });
  const orders = admin
    ? (await listTasks({ campaignId: task.campaignId })).filter(
        (r) => r.login === task.login,
      )
    : related;
  return {
    admin,
    campaign,
    task: {
      ...publicFields,
      thanks: admin || task.state === "completed" ? task.thanks : null,
      report: !admin || submitted(task) ? report : null,
      discussions: admin
        ? discussions
        : discussions.map((d) => ({ messages: d.messages, status: "" })),
    },
    hasSessions: sessions.length > 0,
    orders: orders.filter((r) => r.proposal > 0),
    open: sessions.find((s) => !s.endedAt)?.id,
    seconds: Math.floor(
      sessions.reduce(
        (sum, s) =>
          sum + (s.endedAt?.getTime() ?? Date.now()) - s.startedAt.getTime(),
        0,
      ) / 1000,
    ),
    audit: admin ? { issuedBy, issueNode, slot, projectItemId } : null,
  };
}

const refFor = (task: ReviewTask) => ({
  repository: task.repository!,
  issueNumber: task.issueNumber!,
});
async function verifyTerms(
  task: ReviewTask,
  user: Parameters<typeof findAccessibleWorkIssue>[1],
) {
  clearProjectIssuesCache();
  const access = await findAccessibleWorkIssue(refFor(task), user);
  ensure(
    access.ok &&
      access.issue.projectItemId === task.projectItemId &&
      access.issue.assignees.length === 1 &&
      access.issue.assignees[0] === task.login &&
      access.issue.rewardMode === "固定" &&
      access.issue.fixedRewardYen === task.terms?.reward,
    "GitHubの担当者・金額・Projectを確認してから再試行してください。",
  );
  return access.issue;
}
export const actOnTask = (event: RequestEvent, admin: boolean) =>
  handleAction(async () => {
    const { user, task: t, campaign } = await authorize(event, admin);
    const form = await event.request.formData(),
      action = form.get("intent");
    ensure(t.version === Number(form.get("version")));
    const ref = refFor(t),
      review = !t.proposal;
    if (
      admin &&
      action === "recover" &&
      (t.state === "failed" ||
        (t.state === "preparing" &&
          Date.now() - t.updatedAt.getTime() > 180000))
    ) {
      const number =
        t.issueNumber ??
        z.coerce.number().int().positive().parse(form.get("number"));
      await checkOrder(t.terms!.repo, t.login, t.terms?.publicIssue);
      await issueOrder(await updateTask(t, { state: "preparing" }), number);
      return "依頼を再開しました。";
    }
    if (!admin && action === "accept" && t.state === "offered") {
      const issue = await verifyTerms(t, user);
      ensure(issue.state === "OPEN" && issue.status !== "Done");
      await updateTask(t, { state: "accepted" });
      return "依頼を受けました。";
    }
    if (
      !admin &&
      action === "decline" &&
      ["offered", "declining"].includes(t.state)
    ) {
      allowWrite();
      const held = await updateTask(t, { state: "declining" });
      await finishOrder(held, true);
      await updateTask(held, { state: "declined", slot: null });
      clearProjectIssuesCache();
      return "辞退しました。";
    }
    ensure(review);
    if (!admin && t.state === "starting" && action === "resume") {
      ensure(
        Date.now() - t.updatedAt.getTime() > 180000,
        "開始処理中です。少し待って再読み込みしてください。",
      );
      await updateTask(t, { state: "accepted" });
      return "計測状況を再取得しました。";
    }
    if (
      !admin &&
      t.state === "accepted" &&
      (action === "start" || action === "stop")
    ) {
      if (action === "start") {
        const issue = await verifyTerms(t, user);
        ensure(
          issue.state === "OPEN" &&
            issue.status !== "Done" &&
            issue.status !== "Reject",
        );
        // 提出と再計測を同じ版で並行確定させない。処理中は提出をロックする。
        const held = await updateTask(t, { state: "starting" });
        try {
          const result = await performIssueWorkAction(ref, user, action, form);
          if (!result.ok)
            throw new ReviewError(result.message + " 再読み込みしてください。");
          return result.message;
        } finally {
          await updateTask(held, { state: "accepted" });
        }
      }
      const result = await performIssueWorkAction(ref, user, action, form);
      if (!result.ok) throw new ReviewError(result.message);
      return result.message;
    }
    if (
      !admin &&
      ((t.state === "accepted" &&
        (action === "draft" || action === "submit")) ||
        (t.state === "submitting" && action === "submit"))
    ) {
      const report =
        t.state === "submitting"
          ? t.report!
          : readReport(readData(form), campaign.terms, action === "submit");
      if (action === "draft") {
        await updateTask(t, { report });
        return "下書きを保存しました。";
      }
      const issue = await verifyTerms(t, user);
      ensure(issue.state === "OPEN" && issue.status !== "Done");
      const sessions = (await listWorkSessionsForAssignee(t.login)).filter(
        (s) =>
          s.repository === ref.repository && s.issueNumber === ref.issueNumber,
      );
      ensure(
        sessions.length && !sessions.some((s) => !s.endedAt),
        "稼働を計測し、停止してから提出してください。",
      );
      const held = await updateTask(t, { state: "submitting", report });
      if (env.settlementRuleV2Enabled) {
        const current = await getActiveCompletionReport({
          ...ref,
          assigneeLogin: t.login,
        });
        if (!current) {
          const result = await performIssueWorkAction(
            ref,
            user,
            "reportCompletion",
            form,
          );
          if (!result.ok) {
            await updateTask(held, { state: "accepted" });
            throw new ReviewError(
              result.message + " 再読み込みして再試行してください。",
            );
          }
        }
      }
      await updateTask(held, {
        state: "submitted",
        discussions: report.suggestions.map(() => ({
          status: decisions[0],
          messages: [],
        })),
      });
      return "レビューを提出しました。";
    }
    ensure(submitted(t));
    if (
      admin &&
      action === "approve" &&
      (t.state === "submitted" || t.state === "approving")
    ) {
      const thanks = t.thanks ?? message.parse(form.get("body"));
      await verifyTerms(t, user);
      if (env.settlementRuleV2Enabled) {
        const current = await getActiveCompletionReport({
          ...ref,
          assigneeLogin: t.login,
        });
        ensure(
          current && current.fixedRewardYen === t.terms?.reward,
          "対応する完了報告を確認してください。",
        );
      }
      allowWrite();
      const held = await updateTask(t, { state: "approving", thanks });
      await finishOrder(held, false);
      await updateTask(held, { state: "completed" });
      clearProjectIssuesCache();
      return "レビューを確認し、お礼を送りました。";
    }
    ensure(t.state !== "approving");
    const index =
      z.coerce.number().int().positive().parse(form.get("proposal")) - 1;
    const d = t.discussions[index];
    ensure(d, "提案が見つかりません。");
    if (admin && action === "develop") {
      ensure(d.status === "改善候補", "改善候補の提案を指定してください。");
      const terms = developmentOrder.parse(readData(form));
      await checkOrder(terms.repo, t.login, terms.publicIssue);
      // 読み込んだ提案の版を確定してから、提案番号を一意キーとして別の依頼を作る。
      await updateTask(t, {});
      const order = await addTask({
        campaignId: t.campaignId,
        login: t.login,
        application: t.application,
        issuedBy: user.login,
        proposal: index + 1,
        state: "preparing",
        terms,
        repository: PROJECT_OWNER + "/" + terms.repo,
      });
      await issueOrder(order);
      return "提案者に開発を依頼しました。";
    }
    if (admin && action === "decide") {
      d.status = z.enum(decisions).parse(form.get("decision"));
    } else {
      ensure(
        action === "reply" && (admin || waiting(d)),
        "この提案には未回答の質問がありません。",
      );
      d.messages.push({
        body: message.parse(form.get("body")),
        admin,
        at: new Date().toISOString(),
      });
    }
    await updateTask(t, { discussions: t.discussions });
    return action === "decide" ? "検討状況を更新しました。" : "送りました。";
  });
