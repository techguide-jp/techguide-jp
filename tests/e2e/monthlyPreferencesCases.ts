import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { currentJstMonth } from "../../src/lib/month";
import { latestPublishedSurveyMonth } from "../../src/lib/monthlyLetter";
import {
  defaultWorkerSurveyQuestions,
  workerSurveyTitle,
} from "../../src/lib/workerPreferences";
import { feedbackQuestions } from "../../src/lib/monthlyFeedback";
import { assignCompletedIssueMonth } from "./completionMonthCases";

const withDb = async (
  run: (sql: ReturnType<typeof postgres>) => Promise<void>,
) => {
  if (!process.env.DATABASE_URL) throw new Error("テストDBが必要です");
  const sql = postgres(process.env.DATABASE_URL);
  try {
    await run(sql);
  } finally {
    await sql.end();
  }
};
const detail = () => `/settlements/${currentJstMonth()}/tashua314`;
const modal = (page: Page) =>
  page.getByRole("dialog", {
    name: workerSurveyTitle(latestPublishedSurveyMonth()),
    exact: true,
  });
const surveyLink = (page: Page) =>
  page.getByRole("link", {
    name: workerSurveyTitle(latestPublishedSurveyMonth()) + "に回答する",
    exact: true,
  });
const questions = defaultWorkerSurveyQuestions.map((question, index) => ({
  ...question,
  hint:
    index === 0 ? "[回答の手引き](https://example.com/survey)" : question.hint,
}));
const prepare = async (page: Page) => {
  await page.goto("/__e2e/login");
  await assignCompletedIssueMonth(page, currentJstMonth());
  await withDb(async (sql) => {
    await sql`INSERT INTO worker_profiles (login, display_name, availability_note, self_assignment_note, partner_interest, partner_conditions) VALUES ('tashua314', '作業者', '平日夜に週5時間', '設計から取り組みたい', 'interested', 'リモート中心') ON CONFLICT (login) DO UPDATE SET availability_note = excluded.availability_note, self_assignment_note = excluded.self_assignment_note, partner_interest = excluded.partner_interest, partner_conditions = excluded.partner_conditions`;
    await sql`INSERT INTO monthly_worker_surveys (send_month, questions, updated_by) VALUES (${latestPublishedSurveyMonth()}, ${sql.json(questions)}, 'tashua314')`;
  });
  await page.goto(detail());
  await page.waitForLoadState("networkidle");
};
const recordSurveyAnswer = async (answer: string) => {
  await withDb(async (sql) => {
    const responses = questions.map((question, index) => ({
      ...question,
      answer: index === 0 ? answer : "",
    }));
    await sql`INSERT INTO monthly_worker_survey_responses (worker_login, send_month, responses, survey_version) VALUES ('tashua314', ${latestPublishedSurveyMonth()}, ${sql.json(responses)}, 1)`;
    await sql`UPDATE worker_profiles SET preferences_version = preferences_version + 1 WHERE login = 'tashua314'`;
  });
};
const submit = async (page: Page) => {
  await page
    .getByRole("link", { name: "月次確定申請をする", exact: true })
    .click();
  await page
    .getByRole("button", { name: "この内容で月次確定申請", exact: true })
    .click();
  await expect(
    page.getByText(`${currentJstMonth()} の稼働を確定して申請しました。`),
  ).toBeVisible();
};

export const registerMonthlyPreferencesTests = (): void => {
  test.describe("申請後の希望確認モーダル", () => {
    test("未回答の本人は申請後に最新の参画希望を引き継いで回答できる", async ({
      page,
    }, testInfo) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await prepare(page);
      await expect(
        page.getByRole("heading", { name: "現在の希望", exact: true }),
      ).toHaveCount(0);
      await expect(
        page.getByLabel(defaultWorkerSurveyQuestions[0].label),
      ).toHaveCount(0);
      await expect(modal(page)).toHaveCount(0);
      await expect(surveyLink(page)).toHaveCount(0);
      // 詳細表示後に更新されたプロフィールも、申請完了時の再取得で引き継ぐ。
      await withDb(async (sql) => {
        await sql`UPDATE worker_profiles SET partner_interest = 'conditional', preferences_version = preferences_version + 1 WHERE login = 'tashua314'`;
      });
      await submit(page);
      const dialog = modal(page);
      await expect(
        dialog.getByLabel(defaultWorkerSurveyQuestions[0].label),
      ).toHaveValue("");
      await expect(
        dialog.getByLabel(defaultWorkerSurveyQuestions[1].label),
      ).toHaveValue("");
      await expect(
        dialog.getByRole("radio", {
          name: "条件次第で検討したい",
          exact: true,
        }),
      ).toBeChecked();
      await expect(
        dialog.getByLabel(defaultWorkerSurveyQuestions[2].label),
      ).toHaveValue("");
      await expect(dialog.getByRole("heading")).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(
        dialog.getByRole("link", { name: "回答の手引き" }),
      ).toBeFocused();
      for (let i = 0; i < 12; i++) {
        await page.keyboard.press("Tab");
        expect(
          await dialog.evaluate((element) =>
            element.contains(document.activeElement),
          ),
        ).toBe(true);
      }
      for (let i = 0; i < 12; i++) {
        await page.keyboard.press("Shift+Tab");
        expect(
          await dialog.evaluate((element) =>
            element.contains(document.activeElement),
          ),
        ).toBe(true);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      const box = await dialog.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(390);
      expect(box!.height).toBeLessThanOrEqual(844);
      await page.screenshot({
        path: testInfo.outputPath("monthly-preferences-mobile.png"),
      });
      await dialog
        .getByLabel(defaultWorkerSurveyQuestions[0].label)
        .fill("小さな約束を守る");
      await dialog
        .getByRole("radio", { name: "現時点では希望しない", exact: true })
        .check();
      await dialog
        .getByRole("button", { name: "回答を保存", exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByText("現在の希望を保存しました。", { exact: true }),
      ).toBeVisible();
      await expect(surveyLink(page)).toHaveCount(0);
      await page.goto("/workers/tashua314");
      await expect(
        page.getByLabel(defaultWorkerSurveyQuestions[0].label),
      ).toHaveValue("小さな約束を守る");
      await expect(
        page.getByLabel(defaultWorkerSurveyQuestions[1].label),
      ).toHaveValue("");
      await withDb(async (sql) => {
        const [profile] =
          await sql`SELECT responses->0->>'answer' AS values_note, availability_note, self_assignment_note, partner_conditions, partner_interest, preferences_version FROM worker_profiles JOIN monthly_worker_survey_responses ON worker_login = login WHERE login = 'tashua314' AND send_month = ${latestPublishedSurveyMonth()}`;
        expect(profile).toMatchObject({
          values_note: "小さな約束を守る",
          availability_note: "平日夜に週5時間",
          self_assignment_note: "設計から取り組みたい",
          partner_conditions: "リモート中心",
          partner_interest: "not_interested",
          preferences_version: 2,
        });
        expect(
          await sql`SELECT * FROM monthly_work_submissions WHERE assignee_login = 'tashua314'`,
        ).toHaveLength(1);
      });
      expect(errors).toEqual([]);
    });

    test("先に回答済みの方には申請直後も精算画面もアンケートを案内しない", async ({
      page,
    }) => {
      await prepare(page);
      await recordSurveyAnswer("プロフィールで回答済み");
      await submit(page);
      await expect(modal(page)).toHaveCount(0);
      await expect(surveyLink(page)).toHaveCount(0);
      await page.reload();
      await expect(surveyLink(page)).toHaveCount(0);
    });

    test("閉じても申請は完了し、再読込後も未回答なら回答ボタンを使える", async ({
      page,
    }) => {
      await prepare(page);
      await submit(page);
      await modal(page).getByRole("heading").click();
      await expect(modal(page)).toBeVisible();
      await page.mouse.click(4, 4);
      await expect(modal(page)).toHaveCount(0);
      await expect(surveyLink(page)).toBeFocused();
      await page.reload();
      await expect(modal(page)).toHaveCount(0);
      await expect(surveyLink(page)).toBeVisible();
      await expect(
        page.getByText("月次確定申請済み・管理者の精算承認待ち", {
          exact: false,
        }),
      ).toBeVisible();
      await withDb(async (sql) => {
        await sql`INSERT INTO work_sessions (repository, issue_number, issue_title, assignee_login, created_by, started_at, ended_at) VALUES ('techguide-jp/akademy_fes', 502, 'E2E', 'tashua314', 'tashua314', ${currentJstMonth() + "-01T03:00:00Z"}, ${currentJstMonth() + "-01T04:00:00Z"})`;
      });
      await page.reload();
      await page.waitForLoadState("networkidle");
      await page
        .getByRole("link", { name: "変更内容で再申請", exact: true })
        .click();
      await page
        .getByRole("button", { name: "この内容で再申請", exact: true })
        .click();
      await expect(modal(page)).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(modal(page)).toHaveCount(0);
      await withDb(async (sql) => {
        const [profile] =
          await sql`SELECT preferences_version FROM worker_profiles WHERE login = 'tashua314'`;
        expect(profile.preferences_version).toBe(0);
        expect(
          await sql`SELECT 1 FROM monthly_worker_survey_responses WHERE worker_login = 'tashua314' AND send_month = ${latestPublishedSurveyMonth()}`,
        ).toHaveLength(0);
      });
      await surveyLink(page).click();
      await expect(page).toHaveURL(
        `/workers/tashua314?surveyMonth=${latestPublishedSurveyMonth()}#preferences-heading`,
      );
      await expect(
        page.getByLabel(defaultWorkerSurveyQuestions[0].label),
      ).toHaveValue("");
    });

    test("保存競合でもモーダルと入力を保持し、完了済みの申請を巻き戻さない", async ({
      page,
    }) => {
      await prepare(page);
      await submit(page);
      await recordSurveyAnswer("別画面の最新値");
      const dialog = modal(page);
      await dialog
        .getByLabel(defaultWorkerSurveyQuestions[0].label)
        .fill("消してはいけない入力");
      await dialog
        .getByRole("button", { name: "回答を保存", exact: true })
        .click();
      await expect(dialog.getByRole("alert")).toContainText(
        "別の画面で希望が更新されています",
      );
      await expect(
        dialog.getByLabel(defaultWorkerSurveyQuestions[0].label),
      ).toHaveValue("消してはいけない入力");
      await expect(
        dialog.getByRole("button", { name: "回答を保存", exact: true }),
      ).toBeEnabled();
      await withDb(async (sql) => {
        expect(
          await sql`SELECT * FROM monthly_work_submissions WHERE assignee_login = 'tashua314'`,
        ).toHaveLength(1);
        const [profile] =
          await sql`SELECT responses->0->>'answer' AS values_note FROM monthly_worker_survey_responses WHERE worker_login = 'tashua314' AND send_month = ${latestPublishedSurveyMonth()}`;
        expect(profile.values_note).toBe("別画面の最新値");
      });
    });

    test("月次申請の失敗時は申請モーダルに入力を保持し、希望確認へ進まない", async ({
      page,
    }) => {
      await prepare(page);
      await page
        .getByRole("link", { name: "月次確定申請をする", exact: true })
        .click();
      const comment = page.getByLabel(feedbackQuestions.operatorComment);
      await comment.evaluate((element) => element.removeAttribute("maxlength"));
      await comment.fill("あ".repeat(2001));
      await page
        .getByRole("button", {
          name: "この内容で月次確定申請",
          exact: true,
        })
        .click();
      await expect(page.getByRole("alert")).toContainText("2,000文字以内");
      await expect(comment).toHaveValue("あ".repeat(2001));
      await expect(
        page.getByRole("dialog", { name: "月次確定申請", exact: true }),
      ).toBeVisible();
      await expect(modal(page)).toHaveCount(0);
      await expect(surveyLink(page)).toHaveCount(0);
      await withDb(async (sql) => {
        expect(await sql`SELECT * FROM monthly_work_submissions`).toHaveLength(
          0,
        );
      });
    });

    test("JavaScriptなしでも申請後にプロフィールの希望を確認して保存できる", async ({
      page,
      browser,
      baseURL,
    }) => {
      await prepare(page);
      const context = await browser.newContext({
        javaScriptEnabled: false,
        baseURL,
      });
      try {
        const fallback = await context.newPage();
        await fallback.goto("/__e2e/login");
        await fallback.goto(detail());
        await submit(fallback);
        await expect(
          modal(fallback).getByLabel(defaultWorkerSurveyQuestions[0].label),
        ).toHaveValue("");
        await modal(fallback)
          .getByLabel(defaultWorkerSurveyQuestions[0].label)
          .fill("JSなしで保存");
        await modal(fallback)
          .getByRole("button", { name: "回答を保存", exact: true })
          .click();
        await expect(modal(fallback)).toHaveCount(0);
        await expect(
          fallback.getByText("現在の希望を保存しました。", { exact: true }),
        ).toBeVisible();
        await fallback.goto("/workers/tashua314");
        await expect(
          fallback.getByLabel(defaultWorkerSurveyQuestions[0].label),
        ).toHaveValue("JSなしで保存");
      } finally {
        await context.close();
      }
    });
  });
};
