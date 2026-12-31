import { test, expect } from "@playwright/test";
import postgres from "postgres";
import { latestPublishedSurveyMonth } from "../../src/lib/monthlyLetter";
import { addMonths, currentJstMonth, todayJst } from "../../src/lib/month";

test.beforeEach(async ({ request }) => {
  expect((await request.post("/__e2e/reset")).ok()).toBe(true);
});
test.afterEach(async ({ request }) => {
  expect((await request.post("/__e2e/reset")).ok()).toBe(true);
});

test("未設定は開始できず、0円の合意と設定済み案件は同時に計測できる", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/__e2e/login?login=reward-worker");
  const row = (id: number) =>
    page
      .locator(".work-table")
      .getByRole("row")
      .filter({ hasText: "#" + id + " " });
  await expect(
    row(506).getByRole("button", { name: "計測を開始" }),
  ).toBeDisabled();
  const response = await page.request.post("/work?/start", {
    headers: { origin: baseURL!, accept: "text/html" },
    form: { repository: "techguide-jp/akademy_fes", issueNumber: "506" },
  });
  expect(response.status()).toBe(400);
  for (const id of [504, 505]) {
    const item = row(id);
    await expect(
      item.getByRole("button", { name: "計測を開始" }),
    ).toBeEnabled();
    expect(await item.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    await item.getByRole("button", { name: "計測を開始" }).click();
    await expect(item.getByText("計測中", { exact: true })).toBeVisible();
  }
  await page
    .locator(".session-row")
    .filter({ hasText: "#504 " })
    .getByRole("button", { name: "計測を停止" })
    .click();
  await expect(row(504).getByText("待機")).toBeVisible();
  await expect(row(505).getByText("計測中")).toBeVisible();
  await page.setViewportSize({ width: 320, height: 740 });
  await expect(page.locator(".work-log")).toBeVisible();
  for (const table of [".work-table", ".work-log"]) {
    await expect(
      page.locator(table).evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).resolves.toBe(true);
  }
});

test("登録者の月別希望から相談・完了を記録し、他社希望と自由記述を区別する", async ({
  page,
  baseURL,
}) => {
  await page.goto("/__e2e/login?login=new-member");
  await expect(
    page.getByRole("link", { name: "今月の希望を伝える" }),
  ).toBeVisible();
  const denied = await page.request.post("/admin/workers?/save", {
    headers: { origin: baseURL!, accept: "text/html" },
    form: { title: "不可" },
    maxRedirects: 0,
  });
  expect(denied.status()).toBe(303);
  const sql = postgres(process.env.DATABASE_URL!);
  try {
    const month = latestPublishedSurveyMonth();
    await sql`insert into worker_profiles(login,display_name) values ('new-member','テスト参加者') on conflict do nothing`;
    const responses = [
      {
        format: "multiple",
        label: "関心",
        hint: "",
        options: ["動作テスト", "実装"],
        answer: ["動作テスト"],
      },
      { label: "希望", hint: "", answer: "自由回答は一覧には出さない" },
      {
        kind: "partnerInterest",
        label: "フルタイム",
        answer: "not_interested",
      },
    ];
    await sql`insert into monthly_worker_survey_responses(worker_login,send_month,responses,survey_version) values ('new-member',${month},${sql.json(responses)},1)`;
  } finally {
    await sql.end();
  }
  await page.reload();
  await expect(
    page.getByRole("link", { name: "回答を確認・変更する" }),
  ).toBeVisible();
  await page.goto("/__e2e/login");
  await page.goto("/admin/workers");
  expect(await page.content()).not.toContain("自由回答は一覧には出さない");
  await expect(page.getByLabel("興味・選択した回答")).toBeEnabled();
  await page.getByLabel("興味・選択した回答").selectOption({ index: 1 });
  const row = page.getByRole("row").filter({ hasText: "new-member" });
  await expect(row).toContainText("現時点では希望しない");
  await row.getByRole("button", { name: "相談を記録" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByLabel("相談内容").fill("初回テスト");
  await page.getByRole("button", { name: "相談記録を保存" }).click();
  await expect(row.getByRole("button", { name: /初回テスト/ })).toBeVisible();
  await row.getByRole("button", { name: /初回テスト/ }).click();
  await page
    .getByRole("combobox", { name: "進み具合" })
    .selectOption("completed");
  await page.getByLabel("課題の識別名").fill("申込導線");
  await page.getByLabel("解決日").fill(todayJst());
  await page.getByRole("button", { name: "相談記録を保存" }).click();
  await expect(row.getByText("作業完了", { exact: true })).toBeVisible();
  await page.reload();
  await expect(row).toContainText("申込導線");
  await page.getByRole("link", { name: "前月", exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp("month=" + addMonths(latestPublishedSurveyMonth(), -1)),
  );
  await expect(row).toContainText("未相談");
  await expect(row).not.toContainText("初回テスト");
});

test("前月と今月にまたがる未精算ログは対象月分のみを表示する", async ({
  page,
}) => {
  const month = currentJstMonth();
  const previous = addMonths(month, -1);
  const sql = postgres(process.env.DATABASE_URL!);
  try {
    const start = new Date(
      new Date(month + "-01T00:00:00+09:00").getTime() - 1800000,
    );
    const end = new Date(start.getTime() + 3600000);
    await sql`INSERT INTO work_sessions (repository,issue_number,issue_title,assignee_login,created_by,started_at,ended_at) VALUES ('techguide-jp/akademy_fes',504,'月またぎ','reward-worker','reward-worker',${start},${end})`;
  } finally {
    await sql.end();
  }
  await page.goto("/__e2e/login?login=reward-worker");
  for (const target of [previous, month]) {
    await page.goto("/settlements/" + target + "/reward-worker");
    await expect(
      page
        .locator(".log-detail-block tbody tr")
        .filter({ hasText: "#504" })
        .last()
        .locator("td")
        .last(),
    ).toHaveText("30分");
  }
});
