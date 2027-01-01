import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { addMonths, formatMonthLabel } from "../../src/lib/month";
import {
  latestPublishedLetterMonth,
  monthlyLetterAdminHref,
  monthlyLetterHistoryHref as path,
} from "../../src/lib/monthlyLetter";

test.beforeEach(async ({ request }) => {
  expect((await request.post("/__e2e/reset")).ok()).toBe(true);
});
test.afterEach(async ({ request }) => {
  expect((await request.post("/__e2e/reset")).ok()).toBe(true);
});

test("送信履歴は管理者限定で、送信がなければ空の履歴を表示する", async ({
  page,
}) => {
  await page.goto(path);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(path);
  await page.goto("/__e2e/login?login=ordinary");
  const protectedPage = await page.request.get(path, { maxRedirects: 0 });
  expect(protectedPage.status()).toBe(303);
  expect(protectedPage.headers().location).toBe("/work");
  await page.goto("/__e2e/login");
  await page.goto(path);
  await expect(
    page.getByRole("heading", { name: "送信履歴はまだありません" }),
  ).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
});

test("編集内容を残し、受付済みの月と宛先に限って当時の本文と保存した設問を閲覧できる", async ({
  page,
  context,
}) => {
  const latest = latestPublishedLetterMonth();
  const old = addMonths(latest, -2);
  const gap = addMonths(latest, -1);
  const future = addMonths(latest, 1);
  const sql = postgres(process.env.DATABASE_URL!);
  const add = async (
    month: string,
    login: string,
    body: string,
    status = "accepted",
    prefix = "production",
    type = "monthly_submission_reminder",
  ) => {
    const id = randomUUID();
    const event = randomUUID();
    const target = addMonths(month, -1);
    await sql`insert into email_notification_events(id,event_key,type,month,assignee_login,occurred_at,payload) values (${event},${"event-" + id},${type},${target},${login},now(),'{}')`;
    const html = `<div><p>${body}</p><a href="https://example.org">移動</a><script>alert(1)</script></div>`;
    await sql`insert into email_deliveries (id,event_id,recipient_login,recipient_email,status,subject,text_body,html_body,idempotency_key,accepted_at)
       values (${id},${event},${login},'never-expose@example.org',${status},${"当時の件名 " + login},${"TEXT " + body},${html},${prefix + "/settlement-notification/" + id},${status === "accepted" ? new Date() : null})`;
    return id;
  };
  try {
    const first = await add(latest, "alice", "送信時の名前さんへのお手紙");
    const second = await add(latest, "bob", "申請案内付きの別の本文");
    const skipped = await add(latest, "skip", "未配信の文面", "skipped");
    const failed = await add(latest, "fail", "失敗した文面", "failed");
    const testId = await add(
      latest,
      "tester",
      "テスト文面",
      "accepted",
      "non-production",
    );
    const paid = await add(
      latest,
      "alice",
      "個別の支払通知",
      "accepted",
      "production",
      "settlement_paid",
    );
    const previous = await add(old, "past", "原稿保存前に送ったメール");
    await add(gap, "pending", "処理中の文面", "pending");
    await add(future, "future", "未来のメール");
    await sql`insert into monthly_worker_letters(send_month,body,updated_by) values (${latest},'{名前}さんへ。差し込み前です。','admin'), (${gap},'原稿のみの本文','admin')`;
    const questions = [
      {
        label: "当時の設問",
        format: "multiple",
        required: true,
        hint: "当時の補足",
        options: ["試す", "開発する"],
      },
      {
        kind: "partnerInterest",
        label: "固定設問の当時の表現",
        required: false,
      },
    ];
    await sql`insert into monthly_worker_surveys(send_month,questions,updated_by) values (${latest},${JSON.stringify(questions)}::text::jsonb,'admin')`;
    await page.goto("/__e2e/login");
    await page.goto(monthlyLetterAdminHref);
    const draft = page.getByRole("textbox", { name: "本文", exact: true });
    await draft.fill("書きかけの原稿");
    const newTab = context.waitForEvent("page");
    await page.getByRole("link", { name: /過去の送信分を見る/ }).click();
    const archive = await newTab;
    await expect(
      archive.getByRole("heading", {
        name: formatMonthLabel(latest) + "の配信結果",
      }),
    ).toBeVisible();
    await expect(draft).toHaveValue("書きかけの原稿");
    const months = archive.getByRole("navigation", { name: "お手紙の配信月" });
    await expect(months.getByRole("link")).toHaveText([
      formatMonthLabel(latest),
      formatMonthLabel(old),
    ]);
    const res = await archive.request.get(path);
    expect(res.headers()["cache-control"]).toContain("no-store");
    const html = await res.text();
    for (const info of [
      "never-expose@example.org",
      "申請案内付きの別の本文",
      "テスト文面",
      "個別の支払通知",
      "未配信の文面",
      "失敗した文面",
      "原稿保存前に送ったメール",
      "未来のメール",
      "原稿のみの本文",
      "alert(1)",
      "settlement-notification/",
    ])
      expect(html).not.toContain(info);
    await expect(archive.getByText("受付済み 2件")).toBeVisible();
    await expect(archive.getByText("スキップ 1件")).toBeVisible();
    await expect(archive.getByText("失敗 1件")).toBeVisible();
    await expect(
      archive.getByRole("link", { name: "回答を見る" }),
    ).toHaveAttribute("href", `/admin/workers?month=${latest}`);
    await expect(archive.getByText("当時の補足")).toBeVisible();
    await expect(archive.getByText("試す", { exact: true })).toBeVisible();
    await expect(archive.getByText(/単一選択（固定）/)).toBeVisible();
    const frame = archive.frameLocator("iframe");
    await expect(frame.getByText("送信時の名前さんへのお手紙")).toBeVisible();
    await expect(frame.locator("a[href],script")).toHaveCount(0);
    await expect(archive.locator("iframe")).toHaveAttribute("sandbox", "");
    await archive.getByRole("button", { name: "原稿" }).click();
    await expect(
      archive.getByText("{名前}さんへ。差し込み前です。"),
    ).toBeVisible();
    await archive.getByLabel("宛先").selectOption(second);
    await archive.getByRole("button", { name: "表示", exact: true }).click();
    await expect(frame.getByText("申請案内付きの別の本文")).toBeVisible();
    await archive.getByRole("button", { name: "テキスト" }).click();
    await expect(
      archive.getByText("TEXT 申請案内付きの別の本文"),
    ).toBeVisible();
    await archive.setViewportSize({ width: 320, height: 740 });
    expect(
      await archive.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await months.getByRole("link", { name: formatMonthLabel(old) }).click();
    await expect(
      archive.getByText("この月の設問は保存されていません。"),
    ).toBeVisible();
    await archive.getByRole("button", { name: "テキスト" }).click();
    await expect(
      archive.getByText("TEXT 原稿保存前に送ったメール"),
    ).toBeVisible();
    await expect(archive.locator("form[method=post i]")).toHaveCount(0);
    for (const id of [skipped, failed, testId, paid, previous, "bad-id"]) {
      expect(
        (
          await archive.request.get(`${path}/${latest}?delivery=${id}`)
        ).status(),
      ).toBe(404);
    }
    for (const month of [future, gap, "2027-13"])
      expect((await archive.request.get(`${path}/${month}`)).status()).toBe(
        404,
      );
    await page.goto("/__e2e/login?login=ordinary");
    const denied = await page.request.get(
      `${path}/${latest}?delivery=${first}`,
      { maxRedirects: 0 },
    );
    expect(denied.status()).toBe(303);
    expect(await denied.text()).not.toContain("送信時の名前");
  } finally {
    await sql.end();
  }
});
