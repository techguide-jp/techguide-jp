import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { addMonths, formatMonthLabel } from "../../src/lib/month";
import { latestPublishedLetterMonth } from "../../src/lib/monthlyLetter";

test.beforeEach(async ({ request }) => {
  expect((await request.post("/__e2e/reset")).ok()).toBe(true);
});
test.afterEach(async ({ request }) => {
  expect((await request.post("/__e2e/reset")).ok()).toBe(true);
});

test("未ログインなら元の月へ戻れるログイン画面へ案内し、未保存なら空の一覧にする", async ({
  page,
}) => {
  await page.goto("/letters/2026-12");
  await expect(page).toHaveURL(/\/login\?returnTo=%2Fletters%2F2026-12$/);
  await page.goto("/__e2e/login?login=reader");
  await page.getByRole("link", { name: "お手紙", exact: true }).click();
  await expect(
    page.getByText("公開されたお手紙はまだありません。"),
  ).toBeVisible();
  await page.getByRole("link", { name: "稼働に戻る" }).click();
  await expect(page).toHaveURL(/\/work$/);
});

test("初回ログインでメール未登録でも過去号と今月の手紙を読めて、本人の同じ月のアンケートと行き来できる", async ({
  page,
}) => {
  const latest = latestPublishedLetterMonth();
  const gap = addMonths(latest, -1);
  const past = addMonths(latest, -2);
  const draft = addMonths(latest, 1);
  const sql = postgres(process.env.DATABASE_URL!);
  try {
    const body =
      "{名前}さんへ\n\n## 近況\n\n- **新しい企画**\n- [参考](https://example.com)\n\n<img src=x>\n[不可](javascript:alert(1))";
    await sql`insert into monthly_worker_letters(send_month,body,updated_by) values
      (${latest},${body},'editor-private'),
      (${gap},'  ','editor-private'),
      (${past},'以前のご案内です。{名前}さん','editor-private'),
      (${draft},'配信前の下書き','editor-private')`;
    await sql`insert into worker_profiles(login,display_name) values ('someone','他人の名前')`;
    await sql`insert into monthly_worker_survey_responses(worker_login,send_month,responses,survey_version) values ('someone',${latest},'[]',1)`;

    await page.goto("/__e2e/login?login=new-reader");
    await expect(
      page.getByRole("link", {
        name: `${formatMonthLabel(latest)}のお手紙を読む`,
      }),
    ).toHaveAttribute("href", `/letters/${latest}`);
    const response = await page.goto("/letters");
    expect(response?.headers()["cache-control"]).toContain("no-store");
    const html = await response!.text();
    for (const text of [
      "editor-private",
      "以前のご案内",
      "他人の名前",
      "配信前の下書き",
    ])
      expect(html).not.toContain(text);
    const article = page.getByRole("article");
    await expect(article.getByText("new-readerさんへ")).toBeVisible();
    await expect(article.getByRole("heading", { name: "近況" })).toBeVisible();
    await expect(article.locator("li strong")).toHaveText("新しい企画");
    await expect(article.getByRole("link", { name: "参考" })).toHaveAttribute(
      "href",
      "https://example.com/",
    );
    await expect(article.locator("img, a[href^='javascript:']")).toHaveCount(0);
    await expect(
      article.getByRole("link", { name: /アンケートに回答する/ }),
    ).toHaveAttribute("href", `/work/preferences/${latest}`);
    const archive = page.getByRole("navigation", { name: "お手紙の配信月" });
    await expect(archive.getByRole("link")).toHaveCount(2);
    await expect(archive.locator('[aria-current="page"]')).toContainText(
      formatMonthLabel(latest),
    );

    await sql`insert into monthly_worker_survey_responses(worker_login,send_month,responses,survey_version) values ('new-reader',${past},'[]',1)`;
    await page.setViewportSize({ width: 320, height: 740 });
    const toggle = page.locator("details summary");
    await toggle.focus();
    await page.keyboard.press("Enter");
    await archive.getByRole("link", { name: formatMonthLabel(past) }).click();
    await expect(page).toHaveURL(new RegExp(`/letters/${past}$`));
    await expect(archive).toHaveCount(0);
    await expect(
      article.getByText("以前のご案内です。new-readerさん"),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await article.getByRole("link", { name: /回答を確認・変更する/ }).click();
    await expect(page).toHaveURL(
      new RegExp(
        `/workers/new-reader\\?surveyMonth=${past}#preferences-heading$`,
      ),
    );
    await page
      .getByRole("link", { name: `${formatMonthLabel(past)}のお手紙を読む` })
      .click();
    await article
      .getByRole("link", { name: formatMonthLabel(latest), exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/letters/${latest}$`));
    for (const invalid of [draft, gap, "invalid"]) {
      const res = await page.goto(`/letters/${invalid}`);
      expect(res?.status()).toBe(404);
      await expect(
        page.getByText("この月のお手紙は公開されていません。"),
      ).toBeVisible();
      expect(await res!.text()).not.toContain("配信前の下書き");
    }
    await page.getByRole("link", { name: "お手紙一覧に戻る" }).click();
    await expect(article.getByText("new-readerさんへ")).toBeVisible();
  } finally {
    await sql.end();
  }
});
