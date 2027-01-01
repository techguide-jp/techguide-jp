import { expect, test, type Page } from "@playwright/test";
test.use({ actionTimeout: 5000 });
const btn = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const login = async (page: Page, user: string) => {
  await page.goto("/__e2e/login?login=" + user);
  await page.goto("/");
};
const confirm = async (page: Page, name: string) => {
  await btn(page, name).click();
  await page
    .getByRole("dialog")
    .last()
    .getByRole("button", { name, exact: true })
    .click();
};
async function capture(page: Page, name: string) {
  const dir = process.env.REVIEW_CAPTURES;
  const before = page.viewportSize()!;
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: width === 1440 ? 960 : 844 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
    if (dir)
      await page.screenshot({
        path: `${dir}/${name}-${width}.png`,
        fullPage: true,
      });
  }
  await page.setViewportSize(before);
}
test.beforeEach(async ({ request }) => {
  expect((await request.post("/__e2e/reset")).ok()).toBe(true);
});
test.afterEach(async ({ request }) => {
  expect((await request.post("/__e2e/reset")).ok()).toBe(true);
});
test("製品ごとの相談とリアクションは本人と管理者だけに表示される", async ({
  page,
  browser,
}) => {
  await login(page, "review-member");
  await expect(page.getByRole("heading", { name: "ホーム" })).toBeVisible();
  await expect(page.locator(".products button")).toHaveCount(8);
  await btn(page, "興味がある").click();
  await expect(
    page.getByRole("button", { name: /興味がある/, pressed: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /TicketCraft/ }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: /TicketCraft/ }).click();
  await page.getByRole("dialog").getByText("感想・改善を伝える").click();
  await page.getByLabel("メッセージ").fill("当日の受付で迷いました");
  await btn(page, "送る").click();
  await expect(page.getByText(/送りました。/)).toBeVisible();
  const admin = await browser.newPage();
  await login(admin, "tashua314");
  await admin.goto("/admin/reviews");
  await admin.waitForLoadState("networkidle");
  await admin.getByRole("button", { name: /相談・提案/ }).click();
  await admin.locator("summary").filter({ hasText: "review-member" }).click();
  await expect(admin.getByText("当日の受付で迷いました")).toBeVisible();
  await admin.getByLabel("返信", { exact: true }).fill("どの画面でしたか？");
  await btn(admin, "返信する").click();
  await expect(admin.getByText("どの画面でしたか？")).toBeVisible();
  await page.reload();
  await expect(page.getByText("返信あり")).toBeVisible();
  await login(page, "other");
  await expect(page.getByText("どの画面でしたか？")).toHaveCount(0);
  await admin.close();
});
test("複数の改善提案を一括提出し、個別に質問、確認、別報酬で開発を依頼できる", async ({
  page: admin,
  browser,
}) => {
  test.setTimeout(90000);
  const page = await browser.newPage();
  const errors: string[] = [];
  for (const p of [admin, page])
    p.on("pageerror", (e) => errors.push(e.message));
  await login(admin, "tashua314");
  await admin.goto("/admin/reviews/new");
  await admin.waitForLoadState("networkidle");
  await admin
    .getByRole("combobox", { name: "プロダクト" })
    .selectOption({ label: "TicketCraft" });
  const title = "TicketCraft 使い心地レビュー";
  await admin.getByLabel("募集タイトル").fill(title);
  await admin
    .getByLabel("今回、知りたいこと")
    .fill(
      "初めてイベントに参加するつもりで申し込み、会場での受付を試してください。",
    );
  await admin
    .getByLabel("場面1", { exact: true })
    .fill("当日、受付でチケットを見せる");
  await admin.getByLabel("iPhone（名）").fill("1");
  await admin.getByLabel("作業時間の目安").fill("45〜60分");
  await admin.getByLabel("応募締切").fill("2099-01-10");
  await admin.getByLabel("提出期限").fill("2099-01-20");
  await admin.getByLabel(/1人あたりの固定報酬/).fill("3000");
  await btn(admin, "下書き保存").click();
  await expect(admin).toHaveURL(/reviews\/[a-f0-9-]{36}$/);
  const campaign = new URL(admin.url()).pathname.replace("/admin", "");
  await login(page, "review-member");
  expect((await page.goto(campaign))?.status()).toBe(404);
  await admin.reload();
  await capture(admin, "create");
  await btn(admin, "公開内容を確認する →").click();
  await btn(admin, "募集を公開する").click();
  await expect(admin.getByRole("heading", { name: title })).toBeVisible();
  await page.goto("/");
  await capture(page, "home");
  await page.getByText("条件を見る →").click();
  await page.getByLabel("対象端末").selectOption({ label: "iPhone" });
  await page.getByLabel("機種").fill("iPhone 15");
  await page.getByLabel(/ブラウザ・利用環境/).fill("Safari");
  await page.getByLabel("対応可能日").fill("2099-01-12");
  await capture(page, "apply");
  await confirm(page, "応募する");
  await expect(page.getByText("応募済み")).toBeVisible();
  await admin.reload();
  await admin.getByLabel(/依頼先リポジトリ/).fill("testing-private");
  await confirm(admin, "Issueを作成して依頼");
  await expect(admin.getByText("受諾待ち")).toBeVisible();
  await admin.getByText("依頼を開く →").click();
  await expect(admin.getByRole("heading", { name: title })).toBeVisible();
  await expect(admin).toHaveURL(/reviews\/tasks\/[a-f0-9-]{36}$/);
  const task = new URL(admin.url()).pathname.replace("/admin", "");
  expect((await page.goto(task))?.status()).toBe(200);
  await page.waitForLoadState("networkidle");
  await confirm(page, "この依頼を受ける");
  await btn(page, "計測を開始").click();
  await expect(btn(page, "計測を停止")).toBeVisible();
  await btn(page, "スムーズ").click();
  const ideas = [
    "当日はホームから直接チケットを開きたい",
    "「詳細」を「チケットを見る」に変えてほしい",
    "受付場所を地図で確認したい",
  ];
  for (const text of ideas) {
    await btn(page, "＋ 提案を追加").click();
    await page
      .getByRole("dialog")
      .getByRole("combobox")
      .selectOption({ index: 1 });
    await page.getByLabel(/気づいたこと/).fill(text);
    await btn(page, "追加する").click();
  }
  await page
    .getByLabel(/使いやすかったところ/)
    .fill("申込ボタンの近くに合計金額が出ていて安心できました。");
  await btn(page, "下書き保存").click();
  await expect(page.getByText("下書きを保存しました。")).toBeVisible();
  await admin.reload();
  await expect(admin.getByText(ideas[0])).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(ideas[2])).toBeVisible();
  await expect(btn(page, "計測を停止")).toBeEnabled();
  await capture(page, "report");
  await btn(page, "計測を停止").click();
  await btn(page, "提出内容を確認する →").click();
  await btn(page, "レビューを提出する").click();
  await expect(page.getByText("提出した提案", { exact: false })).toBeVisible();
  const other = await browser.newPage();
  await login(other, "unrelated");
  expect((await other.goto(task))?.status()).toBe(404);
  await other.close();
  await admin.reload();
  const row = admin.locator(".info").filter({ hasText: ideas[0] });
  await row.getByRole("button", { name: "改善候補" }).click();
  await expect(row.getByText(/開発Issueを作成/)).toBeVisible();
  await admin
    .locator(".info")
    .filter({ hasText: ideas[2] })
    .getByRole("button", { name: "保留" })
    .click();
  await expect(admin.getByRole("button", { name: /保留.*1/ })).toBeVisible();
  await capture(admin, "review");
  await row.getByText("質問する").click();
  await row.locator("textarea").fill("どこで迷いましたか？");
  await row.getByText("質問を送る").click();
  await expect(row.getByText("回答待ち")).toBeVisible();
  await page.reload();
  await expect(page.getByText("改善候補")).toHaveCount(0);
  await expect(
    page
      .locator(".info")
      .filter({ hasText: ideas[1] })
      .getByText("どこで迷いましたか？"),
  ).toHaveCount(0);
  await page.getByLabel(/提案 01 への回答/).fill("ログイン直後の画面です。");
  await btn(page, "回答を送る").click();
  await expect(page.getByText("回答済み")).toBeVisible();
  await admin.reload();
  await expect(row.getByText("ログイン直後の画面です。")).toBeVisible();
  await admin
    .getByLabel("お礼のメッセージ")
    .fill("丁寧なレビューをありがとうございました。");
  await confirm(admin, "お礼と確認を送る");
  await expect(admin.getByText("確認済み", { exact: true })).toBeVisible();
  await row.getByText(/開発Issueを作成/).click();
  await admin.getByLabel(/リポジトリ名/).fill("testing-private");
  await admin.getByLabel("Issueタイトル").fill("当日のチケットをホームに表示");
  await admin
    .getByLabel("依頼内容・完了条件")
    .fill("開催日のチケットへの導線を追加してください。");
  await admin.getByLabel("提出期限").fill("2099-02-10");
  await admin.getByLabel(/固定報酬（円/).fill("12000");
  await capture(admin, "development");
  await confirm(admin, "開発を依頼する");
  await expect(row.getByText(/開発依頼を確認する/)).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("丁寧なレビューをありがとうございました。"),
  ).toBeVisible();
  await page.getByText(/開発依頼を確認する/).click();
  await expect(page.getByText("12,000円")).toBeVisible();
  await confirm(page, "この依頼を受ける");
  await page.getByText("開発の稼働・完了報告へ").click();
  await expect(page).toHaveURL(/\/work\/techguide-jp\/testing-private\/\d+$/);
  expect(errors).toEqual([]);
  await page.close();
});
