import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { type RequestEvent, redirect } from "@sveltejs/kit";
import { db } from "$lib/server/db/client";
import { homeThreads as threads } from "$lib/server/db/schema";
import { requireUser, requireAdmin } from "$lib/server/auth/guards";
import { loadLetterArchive } from "$lib/server/notifications/letterArchiveService";
import { getWorkerSurveyProfile } from "$lib/server/workers/workerPreferencesRepository";
import { latestPublishedSurveyMonth } from "$lib/monthlyLetter";
import { listCampaigns, listTasks } from "./repository";
import { loadArticles } from "./articles";
import { ensure, message } from "./validation";
import { handleAction, idSchema } from "./actions";

export const listThreads = async (login?: string) =>
  db
    .select()
    .from(threads)
    .where(login ? eq(threads.login, login) : undefined)
    .orderBy(desc(threads.updatedAt));
export const loadHome = async (event: RequestEvent) => {
  if (!event.locals.user) redirect(303, "/login");
  const { login } = requireUser(event);
  event.setHeaders({ "cache-control": "private, no-store" });
  const month = latestPublishedSurveyMonth();
  const [campaigns, tasks, entries, archive, survey, articles] =
    await Promise.all([
      listCampaigns(),
      listTasks({ login }),
      listThreads(login),
      loadLetterArchive(login),
      getWorkerSurveyProfile(login, month),
      loadArticles(),
    ]);
  const letter = archive?.letter;
  return {
    campaigns,
    tasks,
    entries,
    articles,
    month,
    answered: !!survey?.response,
    letter: letter
      ? {
          month: letter.month,
          excerpt: letter.body
            .replace(/[#*>_\n]+/g, " ")
            .trim()
            .slice(0, 66),
        }
      : null,
  };
};
const title = z.string().trim().min(1).max(250);
export const threadAction = (event: RequestEvent, admin: boolean) =>
  handleAction(async () => {
    const user = admin ? requireAdmin(event) : requireUser(event);
    const form = await event.request.formData();
    const intent = form.get("intent");
    const login = user.login;
    if (!admin && (intent === "react" || intent === "ask")) {
      const topic = title.parse(form.get("topic"));
      if (intent === "react") {
        const reaction = z
          .enum(["興味がある", "いいね", "参考になった", "気になる"])
          .parse(form.get("reaction"));
        if (form.get("remove") === "yes") {
          await db
            .delete(threads)
            .where(
              and(
                eq(threads.login, login),
                eq(threads.topic, topic),
                eq(threads.reaction, reaction),
              ),
            );
          return "取り消しました。";
        }
        await db
          .insert(threads)
          .values({ login, topic, subject: reaction, reaction, messages: [] })
          .onConflictDoNothing();
        return "記録しました。";
      }
      const subject = title.parse(form.get("subject")),
        body = message.parse(form.get("body"));
      await db.insert(threads).values({
        login,
        topic,
        subject,
        messages: [{ admin: false, body, at: new Date().toISOString() }],
        unreadBy: "admin",
      });
      return "相談・提案を送りました。";
    }
    const id = idSchema.parse(form.get("id"));
    const [row] = await db
      .select()
      .from(threads)
      .where(
        and(eq(threads.id, id), admin ? undefined : eq(threads.login, login)),
      );
    ensure(row && !row.reaction && row.version === Number(form.get("version")));
    const read = intent === "read";
    if (read) ensure(row.unreadBy === (admin ? "admin" : "member"));
    else {
      ensure(intent === "reply");
      row.messages.push({
        admin,
        body: message.parse(form.get("body")),
        at: new Date().toISOString(),
      });
    }
    const [updated] = await db
      .update(threads)
      .set({
        messages: row.messages,
        unreadBy: read ? null : admin ? "member" : "admin",
        updatedAt: read ? row.updatedAt : new Date(),
        version: row.version + 1,
      })
      .where(and(eq(threads.id, id), eq(threads.version, row.version)))
      .returning();
    ensure(updated);
    return read ? "確認しました。" : "返信しました。";
  });
