import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { addMonths, formatMonthLabel } from "../../src/lib/month";
import {
  latestPublishedSurveyMonth,
  monthlyLetterEditPeriod,
} from "../../src/lib/monthlyLetter";
import {
  defaultWorkerSurveyQuestions,
  partnerInterestQuestion,
  workerSurveyEntryHref,
} from "../../src/lib/workerPreferences";

const letterPath = "/admin/email-previews/monthly-letter";

test.beforeEach(async ({ request }) => {
  expect((await request.post("/__e2e/reset")).ok()).toBe(true);
});
test.afterEach(async ({ request }) => {
  expect((await request.post("/__e2e/reset")).ok()).toBe(true);
});

test("次回のお手紙を管理者が保存でき、他の画面からの上書きと作業者の保存を拒否する", async ({
  page,
  context,
  baseURL,
}) => {
  const { sendMonth, surveyMonth } = monthlyLetterEditPeriod();
  const letterBody =
    "## 今月のお手紙\n\n---\n\n- **来月の予定**\n  [最近の動画](https://example.com/video)をご覧ください。\n- いつもありがとうございます。";
  await page.goto("/__e2e/login");
  await page.getByRole("link", { name: "管理モード" }).click();
  await page.getByRole("link", { name: "メール通知", exact: true }).click();
  await page.getByRole("link", { name: "次回配信のお手紙を書く" }).click();
  await expect(
    page.getByText(`${formatMonthLabel(sendMonth)}1日 9時台（日本時間）に配信`),
  ).toBeVisible();
  await expect(
    page.getByText(`保存期限 ${formatMonthLabel(sendMonth)}1日 午前3時`),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");

  const preview = page.frameLocator(
    'iframe[title="月次メールの本文プレビュー"]',
  );
  const status = page.getByLabel("申請状況", { exact: true });
  const settlementButton = preview.getByText("月次精算を確認・申請する", {
    exact: true,
  });
  const surveyButton = preview.getByText("今月のアンケートに回答する", {
    exact: true,
  });
  await expect(
    preview.getByText("TechGuideの業務にお力添え", { exact: false }),
  ).toBeVisible();
  for (const [value, text] of [
    ["required", "月次確定申請がまだ提出されていません"],
    ["submitted", "月次確定申請は提出済みです"],
    ["approved", "月次精算は承認済みです"],
    ["not_required", "月次確定申請の対象となる精算がありません"],
  ]) {
    await status.selectOption(value);
    await expect(preview.getByText(text, { exact: false })).toBeVisible();
    await expect(settlementButton).toHaveCount(value === "required" ? 1 : 0);
    if (value === "required") {
      await expect(settlementButton).toHaveCSS(
        "background-color",
        "rgb(0, 82, 204)",
      );
      await expect(surveyButton).toHaveCSS(
        "border-top-color",
        "rgb(0, 82, 204)",
      );
    }
  }
  await page.getByRole("link", { name: "希望アンケートの設問を見る" }).click();
  const survey = page.getByRole("region", { name: "希望アンケートの設問" });
  await expect(survey).toContainText(
    `ここで編集できるのは${formatMonthLabel(surveyMonth)}配信分です。`,
  );
  await expect(survey).toContainText(
    "設問は配信月の1日午前3時（日本時間）に確定します。",
  );
  for (const question of [
    ...defaultWorkerSurveyQuestions.map(({ label }) => label),
    partnerInterestQuestion,
  ]) {
    await expect(survey.getByText(question, { exact: false })).toBeVisible();
  }

  const other = await context.newPage();
  await other.goto(letterPath);
  await page.getByRole("textbox", { name: "本文" }).fill(letterBody);
  await expect(
    preview.getByRole("heading", { name: "今月のお手紙", exact: true }),
  ).toBeVisible();
  await expect(preview.locator("li strong")).toHaveText("来月の予定");
  await expect(preview.getByRole("separator")).toHaveCount(2);
  const videoLink = preview.getByText("最近の動画", { exact: true });
  await expect(videoLink).toHaveAttribute("aria-disabled", "true");
  await expect(videoLink).not.toHaveAttribute("href");
  await page.getByRole("button", { name: "お手紙を保存" }).click();
  await expect(page.getByRole("status")).toHaveText("お手紙を保存しました。");
  await other.getByRole("textbox", { name: "本文" }).fill("古い画面の入力");
  await other.getByRole("button", { name: "お手紙を保存" }).click();
  await expect(other.getByRole("status")).toContainText(
    "別の画面で本文が更新されました",
  );
  await expect(other.getByRole("textbox", { name: "本文" })).toHaveValue(
    "古い画面の入力",
  );
  await other.close();
  await page.reload();
  await expect(page.getByRole("textbox", { name: "本文" })).toHaveValue(
    letterBody,
  );
  await expect(preview.locator("li strong")).toHaveText("来月の予定");

  await page.goto("/__e2e/login?login=worker");
  const denied = await page.request.post(`${letterPath}?/save`, {
    form: { sendMonth, version: 1, body: "権限外の入力" },
    headers: { origin: baseURL!, accept: "text/html" },
    maxRedirects: 0,
  });
  expect(denied.status()).toBe(303);
  expect(denied.headers().location).toBe("/work");
  await page.goto("/work/preferences");
  await expect(page).toHaveURL("/workers/worker#preferences-heading");
  await expect(page.getByRole("heading", { name: "現在の希望" })).toBeVisible();
  await expect(
    page.getByRole("group", {
      name: /他社の業務委託案件は、フルタイムでの稼働が条件です。/,
    }),
  ).toBeVisible();
});

test("配信月別のアンケートを編集し、過去と当月の回答を分けて保存できる", async ({
  page,
  context,
  baseURL,
}) => {
  const month = latestPublishedSurveyMonth();
  const previous = addMonths(month, -1);
  const next = addMonths(month, 1);
  const question = "最近、大切にしている習慣はありますか？";
  const questionLink = "https://example.com/guide_(2026)";
  const hintLink = "https://example.com/examples";
  const partnerQuestion = "提携案件の案内を受け取りたいですか？";
  await page.goto("/__e2e/login");
  await page.goto(letterPath);
  await page.waitForLoadState("networkidle");
  const stale = await context.newPage();
  await stale.goto(letterPath);
  await stale.waitForLoadState("networkidle");

  const survey = page.getByRole("region", { name: "希望アンケートの設問" });
  await survey.getByText("設問を編集", { exact: true }).click();
  await survey.getByRole("button", { name: "設問を追加" }).click();
  const fourth = survey.getByRole("group", { name: "設問 4", exact: true });
  await fourth
    .getByLabel("質問文")
    .fill(`${question} [参考ページ](${questionLink})`);
  await fourth
    .getByLabel("補足（任意）")
    .fill(`差し支えない範囲で教えてください。 [回答例](${hintLink})`);
  await fourth.getByLabel("必須・任意").selectOption("true");
  await survey.getByRole("button", { name: "設問 1 を外す" }).click();
  const partnerEditor = survey.getByRole("group", {
    name: "提携案件への参画希望",
  });
  await expect(partnerEditor.getByLabel("質問文")).toHaveValue(
    partnerInterestQuestion,
  );
  const partnerFormat = partnerEditor.getByLabel("回答形式");
  await expect(partnerFormat).toBeVisible();
  await expect(partnerFormat).toHaveText("単一選択（固定）");
  await expect(partnerFormat).toBeDisabled();
  await partnerEditor.getByLabel("質問文").fill(partnerQuestion);
  await partnerEditor.getByLabel("必須・任意").selectOption("false");
  await survey.getByRole("button", { name: "設問を保存" }).click();
  await expect(survey.getByRole("status")).toHaveText(
    `${formatMonthLabel(next)}配信分の設問を保存しました。`,
  );
  await page.reload();
  await expect(survey.getByText(question, { exact: false })).toBeVisible();
  await expect(survey.getByText("自由記述・必須")).toBeVisible();
  await expect(
    survey.getByText(partnerQuestion, { exact: false }),
  ).toBeVisible();
  await expect(survey.getByText("単一選択・任意")).toBeVisible();
  await expect(
    survey.getByRole("link", { name: "参考ページ" }),
  ).toHaveAttribute("href", questionLink);
  await expect(survey.getByRole("link", { name: "回答例" })).toHaveAttribute(
    "href",
    hintLink,
  );
  await expect(
    survey.getByText(defaultWorkerSurveyQuestions[0].label, { exact: false }),
  ).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await survey.getByText("設問を編集", { exact: true }).click();
  await expect(partnerEditor.getByLabel("質問文")).toHaveValue(partnerQuestion);
  await expect(partnerEditor.getByLabel("必須・任意")).toHaveValue("false");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);

  await stale.getByText("設問を編集", { exact: true }).click();
  await stale.getByRole("button", { name: "設問を保存" }).click();
  await expect(stale.getByRole("status")).toContainText(
    "別の画面で設問が更新されました",
  );
  await stale.close();

  const pastWrite = await page.request.post(`${letterPath}?/saveSurvey`, {
    headers: { origin: baseURL!, accept: "text/html" },
    form: {
      surveyMonth: previous,
      surveyVersion: "0",
      question,
      questionHint: "",
    },
  });
  expect(pastWrite.status()).toBe(409);
  if (!process.env.DATABASE_URL) throw new Error("テストDBが必要です");
  const sql = postgres(process.env.DATABASE_URL);
  try {
    await sql`INSERT INTO monthly_worker_surveys (send_month, questions, updated_by) VALUES (${previous}, ${sql.json([{ label: "前月だけの設問", hint: "" }])}, 'tashua314')`;
    await sql`INSERT INTO monthly_worker_surveys (send_month, questions, updated_by)
      SELECT ${month}, questions, updated_by FROM monthly_worker_surveys WHERE send_month = ${next}`;
  } finally {
    await sql.end();
  }

  await page.goto("/__e2e/login?login=worker");
  expect((await page.goto(workerSurveyEntryHref(next)))?.status()).toBe(404);
  await page.goto(workerSurveyEntryHref(previous));
  await expect(page).toHaveURL(
    `/workers/worker?surveyMonth=${previous}#preferences-heading`,
  );
  await page.getByLabel("前月だけの設問").fill("前月だけの回答");
  await page.getByRole("radio", { name: "現時点では希望しない" }).check();
  await page.getByRole("button", { name: "希望を保存" }).click();
  await expect(page.getByRole("status")).toContainText(
    "現在の希望を保存しました。",
  );
  await expect(page.getByLabel("前月だけの設問")).toHaveValue("前月だけの回答");

  const history = page.getByRole("navigation", { name: "アンケートの配信月" });
  await history.getByRole("link", { name: formatMonthLabel(month) }).click();
  const currentAnswer = page.getByRole("textbox", {
    name: `${question} 参考ページ 必須`,
  });
  const partnerAnswer = page.getByRole("group", {
    name: `${partnerQuestion} 任意`,
  });
  const reference = page.getByRole("link", { name: "参考ページ", exact: true });
  await expect(reference).toHaveAttribute("href", questionLink);
  expect(
    await reference.evaluate((element) => element.closest("label") === null),
  ).toBe(true);
  await expect(
    page.getByRole("link", { name: "回答例", exact: true }),
  ).toHaveAttribute("href", hintLink);
  await expect(currentAnswer).toHaveValue("");
  await expect(currentAnswer).toHaveAttribute("required");
  const noPartnerAnswer = partnerAnswer.getByRole("radio", { name: "未回答" });
  await partnerAnswer
    .getByRole("radio", { name: "希望する", exact: true })
    .check();
  await noPartnerAnswer.check();
  await currentAnswer.fill("   ");
  await page.getByRole("button", { name: "希望を保存" }).click();
  await expect(page.getByRole("status")).toContainText(
    `「${question} 参考ページ」は必須です。`,
  );
  await currentAnswer.fill("当月の回答");
  await page.getByRole("button", { name: "希望を保存" }).click();
  await expect(page.getByRole("status")).toContainText(
    "現在の希望を保存しました。",
  );
  await history.getByRole("link", { name: formatMonthLabel(previous) }).click();
  await expect(page.getByLabel("前月だけの設問")).toHaveValue("前月だけの回答");
  await expect(
    page
      .getByRole("group", { name: `${partnerInterestQuestion} 必須` })
      .getByRole("radio", { name: "現時点では希望しない" }),
  ).toBeChecked();
  await history.getByRole("link", { name: formatMonthLabel(month) }).click();
  await expect(currentAnswer).toHaveValue("当月の回答");
  await expect(noPartnerAnswer).toBeChecked();
});

test("設問ごとに回答形式を設定し、単一選択と複数選択を保存・解除できる", async ({
  page,
}) => {
  const month = latestPublishedSurveyMonth();
  const next = addMonths(month, 1);
  await page.goto("/__e2e/login");
  await page.goto(letterPath);
  await page.waitForLoadState("networkidle");
  const survey = page.getByRole("region", { name: "希望アンケートの設問" });
  await survey.getByText("設問を編集", { exact: true }).click();
  const first = survey.getByRole("group", { name: "設問 1", exact: true });
  const second = survey.getByRole("group", { name: "設問 2", exact: true });
  const third = survey.getByRole("group", { name: "設問 3", exact: true });
  await expect(first.getByLabel("回答形式")).toHaveValue("text");
  await second.getByLabel("回答形式").selectOption("single");
  await second.getByLabel("選択肢（1行に1つ）").fill("イベント\n勉強会");
  await third.getByLabel("回答形式").selectOption("multiple");
  const choices = third.getByLabel("選択肢（1行に1つ）");
  await choices.fill("読書\n読書");
  await survey.getByRole("button", { name: "設問を保存" }).click();
  await expect(survey.getByRole("status")).toContainText("重複しない内容");
  await expect(choices).toHaveValue("読書\n読書");
  await choices.fill("読書\n散歩\n料理");
  await survey.getByRole("button", { name: "設問を保存" }).click();
  await expect(survey.getByRole("status")).toHaveText(
    `${formatMonthLabel(next)}配信分の設問を保存しました。`,
  );
  await page.reload();
  await expect(
    survey.getByText("単一選択・任意", { exact: true }),
  ).toBeVisible();
  await expect(
    survey.getByText("複数選択・任意", { exact: true }),
  ).toBeVisible();

  if (!process.env.DATABASE_URL) throw new Error("テストDBが必要です");
  const sql = postgres(process.env.DATABASE_URL);
  try {
    await sql`INSERT INTO monthly_worker_surveys (send_month, questions, updated_by)
      SELECT ${month}, questions, updated_by FROM monthly_worker_surveys WHERE send_month = ${next}`;
  } finally {
    await sql.end();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/__e2e/login?login=worker");
  await page.goto(workerSurveyEntryHref(month));
  await page.waitForLoadState("networkidle");
  const textAnswer = page.getByRole("textbox", {
    name: defaultWorkerSurveyQuestions[0].label,
  });
  const singleAnswer = page.getByRole("combobox", {
    name: defaultWorkerSurveyQuestions[1].label,
  });
  const multipleAnswer = page.getByRole("group", {
    name: defaultWorkerSurveyQuestions[2].label,
  });
  const reading = multipleAnswer.getByRole("checkbox", { name: "読書" });
  const walking = multipleAnswer.getByRole("checkbox", { name: "散歩" });
  const readingLabel = multipleAnswer.getByText("読書", { exact: true });
  const [controlBox, textBox, rowBox] = await Promise.all([
    reading.boundingBox(),
    readingLabel.boundingBox(),
    reading.locator("..").boundingBox(),
  ]);
  expect(
    textBox!.x - (controlBox!.x + controlBox!.width),
  ).toBeGreaterThanOrEqual(8);
  expect(rowBox!.height).toBeGreaterThanOrEqual(48);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await textAnswer.fill("約束を守ること");
  await singleAnswer.selectOption("勉強会");
  await readingLabel.click();
  await expect(reading).toBeChecked();
  await reading.press("Tab");
  await expect(walking).toBeFocused();
  await expect(walking.locator("..")).toHaveCSS("outline-style", "solid");
  await walking.press("Space");
  await expect(walking).toBeChecked();
  await page.getByRole("radio", { name: "現時点では希望しない" }).check();
  await page.getByRole("button", { name: "希望を保存" }).click();
  await expect(page.getByRole("status")).toContainText(
    "現在の希望を保存しました。",
  );
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(textAnswer).toHaveValue("約束を守ること");
  await expect(singleAnswer).toHaveValue("勉強会");
  await expect(reading).toBeChecked();
  await expect(walking).toBeChecked();
  await singleAnswer.selectOption("");
  await reading.uncheck();
  await walking.uncheck();
  await page.getByRole("button", { name: "希望を保存" }).click();
  await expect(page.getByRole("status")).toContainText(
    "現在の希望を保存しました。",
  );
  await page.reload();
  await expect(textAnswer).toHaveValue("約束を守ること");
  await expect(singleAnswer).toHaveValue("");
  await expect(reading).not.toBeChecked();
  await expect(walking).not.toBeChecked();
});

test("月次メールの変数を選んで挿入し、プレビューと保存後の再表示を確認できる", async ({
  page,
  context,
  baseURL,
}) => {
  const month = formatMonthLabel(monthlyLetterEditPeriod().settlementMonth);
  await page.goto("/__e2e/login");
  await page.goto(letterPath);
  const preview = page.frameLocator(
    'iframe[title="月次メールの本文プレビュー"]',
  );
  const status = page.getByLabel("申請状況", { exact: true });
  const requiredLabel = "件名（未申請者向け）";
  const requiredSubject = page.getByLabel(requiredLabel, { exact: true });
  const standardSubject = page.getByLabel(
    "件名（提出済み・承認済み・精算対象なし）",
    { exact: true },
  );
  const defaultBody = page.getByLabel("デフォルト文", { exact: true });
  const letter = page.getByLabel("本文", { exact: true });
  const save = page.getByRole("button", { name: "共通設定を保存" });
  await page.waitForLoadState("networkidle");

  const other = await context.newPage();
  await other.goto(letterPath);
  await other.waitForLoadState("networkidle");

  const insertVariable = async (label: string, variable: string) => {
    await page
      .getByRole("combobox", { name: `${label}に挿入する変数` })
      .selectOption(variable);
    await page.getByRole("button", { name: `${label}に変数を挿入` }).click();
  };
  await requiredSubject.fill("あ".repeat(200));
  await insertVariable(requiredLabel, "名前");
  await expect(page.getByRole("status")).toHaveText(
    "変数を含めて200文字以内に収めてください。",
  );
  await requiredSubject.fill("さんへ {対象月}の月次申請をお願いします");
  await requiredSubject.evaluate((field: HTMLInputElement) =>
    field.setSelectionRange(0, 0),
  );
  await insertVariable(requiredLabel, "名前");
  await expect(requiredSubject).toBeFocused();
  await standardSubject.fill("{対象月}のお知らせ");
  await defaultBody.fill("{対象月}のご協力に感謝します。");
  await expect(
    page.getByText(`サンプル作業者さんへ ${month}の月次申請をお願いします`),
  ).toBeVisible();
  await expect(
    preview.getByText(`${month}のご協力に感謝します。`),
  ).toBeVisible();
  await status.selectOption("submitted");
  await expect(page.getByText(`${month}のお知らせ`)).toBeVisible();

  await letter.fill("宛名さんへ 翌月分だけの下書き");
  await letter.evaluate((field: HTMLTextAreaElement) =>
    field.setSelectionRange(0, 2),
  );
  await insertVariable("本文", "名前");
  await save.click();
  await expect(page.getByRole("status")).toHaveText(
    "月次メールの共通設定を保存しました。",
  );
  await expect(letter).toHaveValue("{名前}さんへ 翌月分だけの下書き");
  await expect(
    preview.getByText("サンプル作業者さんへ 翌月分だけの下書き"),
  ).toBeVisible();
  await expect(preview.getByText(`${month}のご協力に感謝します。`)).toHaveCount(
    0,
  );

  await other
    .getByLabel("デフォルト文", { exact: true })
    .fill("古い画面の共通設定");
  await other.getByRole("button", { name: "共通設定を保存" }).click();
  await expect(other.getByRole("status")).toContainText(
    "別の画面で共通設定が更新されました",
  );
  await expect(other.getByLabel("デフォルト文", { exact: true })).toHaveValue(
    "古い画面の共通設定",
  );
  await other.close();

  await page.reload();
  await expect(requiredSubject).toHaveValue(
    "{名前}さんへ {対象月}の月次申請をお願いします",
  );
  await expect(standardSubject).toHaveValue("{対象月}のお知らせ");
  await expect(defaultBody).toHaveValue("{対象月}のご協力に感謝します。");
  await expect(letter).toHaveValue("");
  await expect(
    preview.getByText(`${month}のご協力に感謝します。`),
  ).toBeVisible();

  const invalid = await page.request.post(`${letterPath}?/saveTemplates`, {
    form: {
      templatesVersion: "1",
      requiredSubject: "件名\n改行",
      standardSubject: "お知らせ",
      defaultBody: "本文",
    },
    headers: { origin: baseURL!, accept: "text/html" },
  });
  expect(invalid.status()).toBe(400);

  await page.goto("/__e2e/login?login=worker");
  const denied = await page.request.post(`${letterPath}?/saveTemplates`, {
    form: {
      templatesVersion: "1",
      requiredSubject: "権限外の入力",
      standardSubject: "お知らせ",
      defaultBody: "本文",
    },
    headers: { origin: baseURL!, accept: "text/html" },
    maxRedirects: 0,
  });
  expect(denied.status()).toBe(303);
  expect(denied.headers().location).toBe("/work");
});
