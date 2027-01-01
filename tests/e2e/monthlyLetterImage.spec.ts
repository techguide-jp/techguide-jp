import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { addMonths } from "../../src/lib/month";
import {
  monthlyLetterAdminHref as path,
  monthlyLetterEditPeriod,
  monthlyLetterHistoryHref,
  latestPublishedLetterMonth,
} from "../../src/lib/monthlyLetter";
import { maxLetterImageSide } from "../../src/lib/monthlyLetterImage";
import { buildSettlementNotification } from "../../src/lib/notifications/templates";

test.beforeEach(async ({ request, page }) => {
  expect((await request.post("/__e2e/reset")).ok()).toBe(true);
  await page.goto("/__e2e/login");
  await page.goto(path);
  await expect(page.getByRole("button", { name: "画像を選ぶ" })).toBeVisible();
});
test.afterEach(async ({ request }) => {
  expect((await request.post("/__e2e/reset")).ok()).toBe(true);
});

const fixture = async (page: Page, type = "png") => {
  const data = await page.evaluate((type) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1800;
    canvas.height = 900;
    const context = canvas.getContext("2d")!;
    context.fillStyle = type === "png" ? "teal" : "orange";
    context.fillRect(0, 0, 1800, 900);
    return canvas.toDataURL("image/" + type).split(",")[1];
  }, type);
  return {
    name: "sample." + type,
    mimeType: "image/" + type,
    buffer: Buffer.from(data, "base64"),
  };
};

const save = async (page: Page, version: number) => {
  await page.getByRole("button", { name: "お手紙を保存" }).click();
  await expect(
    page.locator('form[action="?/save"] input[name="version"]'),
  ).toHaveValue(String(version));
  await expect(page.getByText("お手紙を保存しました。")).toBeVisible();
};

test("画像を選んでプレビューし、本文と一緒に保存して差し替え・取り消し・削除ができる", async ({
  page,
  context,
}) => {
  const file = page.locator('input[type="file"]');
  const alt = page.getByLabel(/画像の説明/);
  const preview = page.frameLocator("iframe").locator("img");
  const textbox = page.getByRole("textbox", { name: "本文", exact: true });
  const choose = page.getByRole("button", { name: "画像を選ぶ" });
  const photo = await fixture(page);
  await choose.focus();
  const picker = page.waitForEvent("filechooser");
  await choose.press("Enter");
  await (await picker).setFiles(photo);
  await expect(alt).toBeVisible();
  await expect(
    page.getByRole("button", { name: "お手紙を保存" }),
  ).toBeDisabled();
  await textbox.fill("本文を入力します。");
  await alt.fill("今年の初日の出");
  await expect(preview).toHaveAttribute("alt", "今年の初日の出");
  await expect(preview).toHaveJSProperty("naturalWidth", maxLetterImageSide);
  const src = await preview.getAttribute("src");
  expect(src).toMatch(/^data:image\/jpeg;base64,/);
  await save(page, 1);
  await page.reload();
  await expect(alt).toHaveValue("今年の初日の出");
  await expect(preview).toHaveAttribute("src", src!);
  await file.setInputFiles({
    name: "invalid.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("invalid"),
  });
  await expect(
    page.getByText("画像を読み込めませんでした。別の画像を選んでください。"),
  ).toBeVisible();
  await expect(alt).toHaveValue("今年の初日の出");
  const stale = await context.newPage();
  await stale.goto(path);
  await expect(stale.getByRole("button", { name: "差し替える" })).toBeVisible();
  await file.setInputFiles(await fixture(page, "webp"));
  await expect(alt).toHaveValue("");
  await alt.fill("初詣の様子");
  await save(page, 2);
  await expect(preview).not.toHaveAttribute("src", src!);
  await stale.getByRole("button", { name: "画像を外す" }).click();
  await stale.getByRole("button", { name: "お手紙を保存" }).click();
  await expect(stale.getByText(/別の画面で本文が更新されました/)).toBeVisible();
  await stale.close();
  await page.reload();
  await expect(alt).toHaveValue("初詣の様子");
  await alt.fill("初詣");
  await save(page, 3);
  await page.getByRole("button", { name: "画像を外す" }).click();
  await expect(preview).toHaveCount(0);
  await page.getByRole("button", { name: "元に戻す" }).click();
  await expect(alt).toHaveValue("初詣");
  await page.getByRole("button", { name: "画像を外す" }).click();
  await save(page, 4);
  await page.reload();
  await expect(choose).toBeVisible();
  await expect(preview).toHaveCount(0);
  await expect(textbox).toHaveValue("本文を入力します。");
});

test("画像付きの配信履歴と公開済みのお手紙だけに同じ画像を表示する", async ({
  page,
  baseURL,
}) => {
  const { sendMonth } = monthlyLetterEditPeriod();
  const published = latestPublishedLetterMonth();
  const month = addMonths(published, -1);
  const sql = postgres(process.env.DATABASE_URL!);
  try {
    await page.setViewportSize({ width: 320, height: 780 });
    await page
      .locator('input[type="file"]')
      .setInputFiles(await fixture(page, "jpeg"));
    await page.getByLabel(/画像の説明/).fill("会場の様子");
    await page
      .getByRole("textbox", { name: "本文", exact: true })
      .fill("皆さん、こんにちは。");
    await save(page, 1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    const [row] =
      await sql`select image,body,version from monthly_worker_letters where send_month=${sendMonth}`;
    await sql`insert into monthly_worker_letters(send_month,body,updated_by,image) select ${published},body,updated_by,image from monthly_worker_letters where send_month=${sendMonth}`;
    const id = randomUUID(),
      event = randomUUID();
    const message = buildSettlementNotification(
      {
        type: "monthly_submission_reminder",
        month,
        operationId: id,
        assigneeLogin: "reader",
        workerDisplayName: "読者",
        occurredAt: new Date(),
        taxExcludedYen: 0,
        taxIncludedYen: 0,
        monthlyLetterBody: row.body,
        monthlyLetterImage: { ...row.image, version: row.version },
      },
      baseURL!,
    );
    await sql`insert into email_notification_events(id,event_key,type,month,assignee_login,occurred_at,payload) values (${event},${id},'monthly_submission_reminder',${month},'reader',now(),'{}')`;
    await sql`insert into email_deliveries (id,event_id,recipient_login,status,subject,text_body,html_body,idempotency_key,accepted_at)
    values (${id},${event},'reader','accepted',${message.subject},${message.text},${message.html},${"production/settlement-notification/" + id},now())`;
    await page.goto(monthlyLetterHistoryHref);
    const history = page.frameLocator("iframe").getByAltText("会場の様子");
    await expect(history).toHaveJSProperty("naturalWidth", maxLetterImageSide);
    await page.goto("/__e2e/login?login=first-reader");
    const hidden = await page.request.get("/letters/" + sendMonth);
    expect(hidden.status()).toBe(404);
    expect(await hidden.text()).not.toContain(row.image.data);
    await page.goto("/letters/" + published);
    const cover = page.locator("article").getByAltText("会場の様子");
    await expect(cover).toHaveJSProperty("naturalWidth", maxLetterImageSide);
    await expect(cover).toHaveAttribute(
      "src",
      "data:image/jpeg;base64," + row.image.data,
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    const denied = await page.request.post(path + "?/save", {
      form: { sendMonth, body: "外す", version: 1, imageAction: "remove" },
      headers: { origin: baseURL!, accept: "text/html" },
      maxRedirects: 0,
    });
    expect(denied.status()).toBe(303);
    expect(denied.headers().location).toBe("/work");
  } finally {
    await sql.end();
  }
});
