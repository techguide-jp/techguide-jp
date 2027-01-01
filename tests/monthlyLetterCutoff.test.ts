import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { latestPublishedSurveyMonth } from "$lib/monthlyLetter";
import { isPublishedWorkerSurveyMonth } from "$lib/workerPreferences";
import {
  getMonthlyWorkerLetter,
  saveMonthlyWorkerLetter,
} from "$lib/server/notifications/monthlyLetterRepository";
import {
  getMonthlyWorkerSurvey,
  saveMonthlyWorkerSurvey,
} from "$lib/server/workers/workerPreferencesRepository";
import {
  actions,
  load,
} from "../src/routes/admin/email-previews/monthly-letter/+page.server";

vi.mock("$lib/server/env", () => ({
  env: { appOrigin: "https://example.com" },
}));
vi.mock("$lib/server/auth/guards", () => ({
  requireAdmin: () => ({ login: "admin" }),
}));
vi.mock("$lib/server/notifications/monthlyLetterRepository", () => ({
  getMonthlyWorkerLetter: vi.fn(),
  getMonthlyLetterTemplates: vi.fn(),
  saveMonthlyWorkerLetter: vi.fn().mockResolvedValue(true),
}));
vi.mock("$lib/server/workers/workerPreferencesRepository", () => ({
  getMonthlyWorkerSurvey: vi.fn(),
  saveMonthlyWorkerSurvey: vi.fn().mockResolvedValue(true),
}));

const post = (fields: Record<string, string>) =>
  ({
    request: new Request(
      "https://example.com/admin/email-previews/monthly-letter",
      {
        method: "POST",
        body: new URLSearchParams(fields),
      },
    ),
  }) as never;

const surveyPost = (surveyMonth: string) =>
  post({
    surveyMonth,
    surveyVersion: "0",
    question: "今年やってみたいことは？",
    questionHint: "",
    questionFormat: "text",
    questionOptions: "",
    questionRequired: "false",
    partnerQuestionLabel: "提携案件を希望しますか？",
    partnerQuestionRequired: "true",
  });

vi.mock("$lib/server/notifications/letterCounts", () => ({
  getAudienceEstimate: vi.fn(async () => ({
    total: 0,
    synced: 0,
    required: 0,
    checkedAt: new Date(),
  })),
}));

describe("月次のお手紙と設問の保存期限（日本時間）", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["Date"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["2026-12-31T23:59:59.999", "2027-01", "2026-12"],
    ["2027-01-01T00:00:00.000", "2027-01", "2026-12"],
    ["2027-01-01T02:59:59.999", "2027-01", "2026-12"],
    ["2027-01-01T03:00:00.000", "2027-02", "2027-01"],
    ["2028-03-01T02:59:59.999", "2028-03", "2028-02"],
    ["2028-03-01T03:00:00.000", "2028-04", "2028-03"],
  ])(
    "%s に本文と設問を同じ配信月で読み込み、編集中の月には回答できない",
    async (time, sendMonth, settlementMonth) => {
      vi.setSystemTime(new Date(`${time}+09:00`));
      expect(await load({} as never)).toMatchObject({
        sendMonth,
        settlementMonth,
        surveyMonth: sendMonth,
      });
      expect(getMonthlyWorkerLetter).toHaveBeenCalledWith(sendMonth);
      expect(getMonthlyWorkerSurvey).toHaveBeenCalledWith(sendMonth);
      expect(latestPublishedSurveyMonth()).toBe(settlementMonth);
      expect(isPublishedWorkerSurveyMonth(settlementMonth)).toBe(true);
      expect(isPublishedWorkerSurveyMonth(sendMonth)).toBe(false);
    },
  );

  it("午前3時直前まで当月の本文と設問を保存できる", async () => {
    vi.setSystemTime(new Date("2027-01-01T02:59:59.999+09:00"));
    const input = { sendMonth: "2027-01", version: "1", body: "1月のお手紙" };
    expect(await actions.save(post(input))).toEqual({
      message: "お手紙を保存しました。",
    });
    expect(saveMonthlyWorkerLetter).toHaveBeenCalledWith({
      ...input,
      image: null,
      version: 1,
      updatedBy: "admin",
    });
    expect(await actions.saveSurvey(surveyPost("2027-01"))).toEqual({
      surveyMessage: "2027年1月配信分の設問を保存しました。",
    });
    expect(saveMonthlyWorkerSurvey).toHaveBeenCalledWith(
      expect.objectContaining({ sendMonth: "2027-01" }),
    );
  });

  it("午前3時以降は古い設問の保存を拒否して入力を保持し、翌月の設問は保存できる", async () => {
    vi.setSystemTime(new Date("2027-01-01T03:00:00+09:00"));
    expect(await actions.saveSurvey(surveyPost("2027-01"))).toMatchObject({
      status: 409,
      data: {
        surveyExpired: true,
        surveyInput: {
          sendMonth: "2027-01",
          questions: [{ label: "今年やってみたいことは？" }],
        },
      },
    });
    expect(saveMonthlyWorkerSurvey).not.toHaveBeenCalled();
    await actions.saveSurvey(surveyPost("2027-02"));
    expect(saveMonthlyWorkerSurvey).toHaveBeenCalledWith(
      expect.objectContaining({ sendMonth: "2027-02" }),
    );
  });

  it("午前3時に古い画面からの保存を拒否して本文を保持し、翌月分の保存を受け付ける", async () => {
    vi.setSystemTime(new Date("2027-01-01T03:00:00+09:00"));
    const input = { sendMonth: "2027-01", body: "1月のお手紙" };
    expect(await actions.save(post({ ...input, version: "1" }))).toMatchObject({
      status: 409,
      data: { ...input, letterExpired: true },
    });
    expect(saveMonthlyWorkerLetter).not.toHaveBeenCalled();
    await actions.save(
      post({ sendMonth: "2027-02", version: "0", body: "2月のお手紙" }),
    );
    expect(saveMonthlyWorkerLetter).toHaveBeenCalledWith({
      sendMonth: "2027-02",
      version: 0,
      image: null,
      body: "2月のお手紙",
      updatedBy: "admin",
    });
  });
});
