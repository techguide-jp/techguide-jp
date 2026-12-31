import { beforeEach, describe, expect, it, vi } from "vitest";
import { addMonths } from "$lib/month";
import { latestPublishedSurveyMonth } from "$lib/monthlyLetter";
import {
  loadPreferencesForViewer,
  updateOwnPreferences,
} from "$lib/server/workers/workerPreferencesService";
import {
  getMonthlyWorkerSurvey,
  getWorkerSurveyProfile,
  saveWorkerPreferences,
} from "$lib/server/workers/workerPreferencesRepository";
import {
  defaultWorkerPartnerQuestion,
  defaultWorkerSurveyQuestions,
  readPreferencesInput,
  surveyMultipleAnswerField,
  workerSurveyTitle,
  type WorkerPreferencesInput,
  type WorkerSurveyQuestion,
} from "$lib/workerPreferences";

vi.mock("$lib/server/workers/workerPreferencesRepository", () => ({
  getMonthlyWorkerSurvey: vi.fn(),
  getWorkerSurveyProfile: vi.fn(),
  saveWorkerPreferences: vi.fn(),
}));
const month = latestPublishedSurveyMonth();
const viewer = { login: "worker", isAdmin: false };
const input: WorkerPreferencesInput = {
  month,
  surveyVersion: 0,
  answers: ["小さな約束を守る", "イベントを企画したこと", "写真"],
  partnerInterest: "conditional",
  version: 0,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getMonthlyWorkerSurvey).mockResolvedValue(null);
  vi.mocked(getWorkerSurveyProfile).mockResolvedValue(null);
  vi.mocked(saveWorkerPreferences).mockResolvedValue(true);
});

describe("月次アンケート", () => {
  it("配信月1日の午前3時に設問を公開し、回答の保存を受け付ける", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const january = { ...input, month: "2027-01" };
      vi.setSystemTime(new Date("2027-01-01T02:59:59.999+09:00"));
      expect(workerSurveyTitle(latestPublishedSurveyMonth())).toBe(
        "2026年12月のアンケート",
      );
      expect(
        await loadPreferencesForViewer("worker", viewer, january.month),
      ).toBeNull();
      expect(
        await updateOwnPreferences("worker", "worker", january),
      ).toMatchObject({ ok: false });
      expect(getMonthlyWorkerSurvey).not.toHaveBeenCalled();
      expect(saveWorkerPreferences).not.toHaveBeenCalled();

      vi.setSystemTime(new Date("2027-01-01T03:00:00+09:00"));
      expect(workerSurveyTitle(latestPublishedSurveyMonth())).toBe(
        "今月のアンケート",
      );
      expect(
        await loadPreferencesForViewer("worker", viewer, january.month),
      ).toMatchObject({ month: january.month });
      expect(await updateOwnPreferences("worker", "worker", january)).toEqual({
        ok: true,
      });
      expect(saveWorkerPreferences).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("未設定の月は初期の3問を表示し、未回答の参画意向は空欄にする", async () => {
    expect(await loadPreferencesForViewer("worker", viewer, month)).toEqual({
      month,
      surveyVersion: 0,
      questions: defaultWorkerSurveyQuestions,
      partnerQuestion: defaultWorkerPartnerQuestion,
      answers: ["", "", ""],
      partnerInterest: "",
      version: 0,
      updatedAt: null,
    });
  });

  it("回答済みの月は、保存時点の設問と回答を表示する", async () => {
    const previous = addMonths(month, -1);
    vi.mocked(getWorkerSurveyProfile).mockResolvedValue({
      partnerInterest: "conditional",
      version: 2,
      response: {
        workerLogin: "worker",
        sendMonth: previous,
        responses: [
          { label: "前月の質問", hint: "", answer: "前月の回答" },
          {
            label: "前月の複数選択",
            hint: "",
            format: "multiple",
            options: ["読書", "散歩", "料理"],
            answer: ["読書", "散歩"],
          },
        ],
        surveyVersion: 1,
        updatedAt: new Date(),
      },
    });
    expect(
      await loadPreferencesForViewer("worker", viewer, previous),
    ).toMatchObject({
      month: previous,
      questions: [
        { label: "前月の質問", hint: "" },
        {
          label: "前月の複数選択",
          hint: "",
          format: "multiple",
          options: ["読書", "散歩", "料理"],
        },
      ],
      surveyVersion: 1,
      answers: ["前月の回答", ["読書", "散歩"]],
      partnerQuestion: defaultWorkerPartnerQuestion,
      partnerInterest: "conditional",
    });
  });

  it("未公開の月と第三者には回答を表示せず、管理者による代理更新も拒否する", async () => {
    expect(
      await loadPreferencesForViewer("worker", viewer, addMonths(month, 1)),
    ).toBeNull();
    expect(
      await loadPreferencesForViewer(
        "worker",
        { login: "other", isAdmin: false },
        month,
      ),
    ).toBeNull();
    expect(getWorkerSurveyProfile).not.toHaveBeenCalled();
    expect((await updateOwnPreferences("worker", "admin", input)).ok).toBe(
      false,
    );
    expect(saveWorkerPreferences).not.toHaveBeenCalled();
  });

  it.each(["", "unknown"])("参画希望 %s を拒否する", async (interest) => {
    expect(
      (
        await updateOwnPreferences("worker", "worker", {
          ...input,
          partnerInterest:
            interest as WorkerPreferencesInput["partnerInterest"],
        })
      ).ok,
    ).toBe(false);
    expect(saveWorkerPreferences).not.toHaveBeenCalled();
  });

  it("参画を希望しない場合も、配信月と設問を回答と一緒に保存する", async () => {
    const { answers, ...entry } = input;
    expect(
      (
        await updateOwnPreferences("worker", "worker", {
          ...input,
          partnerInterest: "not_interested",
        })
      ).ok,
    ).toBe(true);
    expect(saveWorkerPreferences).toHaveBeenCalledWith(
      "worker",
      { ...entry, partnerInterest: "not_interested" },
      [
        ...defaultWorkerSurveyQuestions.map((question, index) => ({
          ...question,
          answer: answers[index],
        })),
        { ...defaultWorkerPartnerQuestion, answer: "not_interested" },
      ],
    );
  });

  it("新設問の入力欄がない旧フォームを空欄の回答として扱わない", () => {
    const form = new FormData();
    form.set("preferencesVersion", "0");
    form.set("partnerInterest", "conditional");
    form.set("availabilityNote", "旧設問の回答");
    expect(readPreferencesInput(form)).toBeNull();
    form.set("surveyMonth", month);
    form.set("surveyVersion", "0");
    form.append("answer", "");
    form.append("answer", "");
    form.append("answer", "");
    expect(readPreferencesInput(form)).toEqual({
      ...input,
      answers: ["", "", ""],
    });
  });

  it("複数選択が未回答でも前後の回答の位置がずれない", () => {
    const form = new FormData();
    form.set("surveyMonth", month);
    form.set("preferencesVersion", "0");
    form.set("surveyVersion", "0");
    form.set("partnerInterest", "conditional");
    form.append("answer", "朝");
    form.append("answer", "");
    form.append(surveyMultipleAnswerField(1), "");
    form.append("answer", "自由記述の回答");
    expect(readPreferencesInput(form)?.answers).toEqual([
      "朝",
      [],
      "自由記述の回答",
    ]);
    form.append(surveyMultipleAnswerField(1), "読書");
    form.append(surveyMultipleAnswerField(1), "散歩");
    expect(readPreferencesInput(form)?.answers).toEqual([
      "朝",
      ["読書", "散歩"],
      "自由記述の回答",
    ]);
  });

  it("設問にない選択肢・選択肢の重複・形式違いを拒否する", async () => {
    const questions: WorkerSurveyQuestion[] = [
      { label: "時間帯", hint: "", format: "single", options: ["朝", "夜"] },
      {
        label: "趣味",
        hint: "",
        format: "multiple",
        options: ["読書", "散歩"],
      },
    ];
    vi.mocked(getMonthlyWorkerSurvey).mockResolvedValue({
      sendMonth: month,
      questions,
      version: 1,
      updatedBy: "admin",
      updatedAt: new Date(),
    });
    expect(
      (await loadPreferencesForViewer("worker", viewer, month))?.answers,
    ).toEqual(["", []]);
    const choiceInput = { ...input, surveyVersion: 1 };
    for (const answers of [
      ["昼", ["読書"]],
      ["朝", ["映画"]],
      ["朝", ["読書", "読書"]],
      [["朝"], ["読書"]],
      ["朝", "読書"],
    ]) {
      expect(
        (
          await updateOwnPreferences("worker", "worker", {
            ...choiceInput,
            answers,
          })
        ).ok,
      ).toBe(false);
    }
    expect(saveWorkerPreferences).not.toHaveBeenCalled();
    const answers = ["朝", ["読書", "散歩"]];
    expect(
      (
        await updateOwnPreferences("worker", "worker", {
          ...choiceInput,
          answers,
        })
      ).ok,
    ).toBe(true);
    expect(vi.mocked(saveWorkerPreferences).mock.calls[0][2]).toEqual([
      { ...questions[0], answer: "朝" },
      { ...questions[1], answer: ["読書", "散歩"] },
      { ...defaultWorkerPartnerQuestion, answer: "conditional" },
    ]);
  });

  it("各形式の必須回答を検証し、任意の参画希望を未回答のまま保存する", async () => {
    const partnerQuestion = {
      ...defaultWorkerPartnerQuestion,
      label: "提携企業からの案件紹介に関心はありますか？",
      required: false,
    };
    vi.mocked(getMonthlyWorkerSurvey).mockResolvedValue({
      sendMonth: month,
      version: 1,
      updatedBy: "admin",
      updatedAt: new Date(),
      questions: [
        { label: "大切にしていること", hint: "", required: true },
        {
          label: "時間帯",
          hint: "",
          format: "single",
          options: ["朝", "夜"],
          required: true,
        },
        {
          label: "趣味",
          hint: "",
          format: "multiple",
          options: ["読書", "散歩"],
          required: true,
        },
        partnerQuestion,
      ],
    });
    const entry = {
      ...input,
      surveyVersion: 1,
      partnerInterest: "" as const,
      answers: ["約束を守る", "朝", ["読書"]],
    };
    const labels = ["大切にしていること", "時間帯", "趣味"];
    for (const [index, empty] of [" \u3000 ", "", []].entries()) {
      const answers = [...entry.answers];
      answers[index] = empty;
      expect(
        await updateOwnPreferences("worker", "worker", { ...entry, answers }),
      ).toEqual({
        ok: false,
        message: `「${labels[index]}」は必須です。回答してください。`,
      });
    }
    expect(saveWorkerPreferences).not.toHaveBeenCalled();
    expect(await updateOwnPreferences("worker", "worker", entry)).toEqual({
      ok: true,
    });
    const responses = vi.mocked(saveWorkerPreferences).mock.calls[0][2];
    expect(responses.at(-1)).toEqual({ ...partnerQuestion, answer: "" });

    vi.mocked(getWorkerSurveyProfile).mockResolvedValue({
      partnerInterest: "interested",
      version: 2,
      response: {
        workerLogin: "worker",
        sendMonth: month,
        responses,
        surveyVersion: 1,
        updatedAt: new Date(),
      },
    });
    vi.mocked(getMonthlyWorkerSurvey).mockResolvedValue(null);
    expect(
      await loadPreferencesForViewer("worker", viewer, month),
    ).toMatchObject({
      questions: [{ required: true }, { required: true }, { required: true }],
      answers: entry.answers,
      partnerQuestion,
      partnerInterest: "",
    });
  });

  it("上限超過・設問の版違い・同時更新を成功扱いにしない", async () => {
    for (const candidate of [
      { ...input, answers: ["あ".repeat(2001)] },
      { ...input, answers: ["設問数の違う回答"] },
      { ...input, surveyVersion: 1 },
    ]) {
      expect(
        (await updateOwnPreferences("worker", "worker", candidate)).ok,
      ).toBe(false);
    }
    expect(saveWorkerPreferences).not.toHaveBeenCalled();
    vi.mocked(saveWorkerPreferences).mockResolvedValue(false);
    expect((await updateOwnPreferences("worker", "worker", input)).ok).toBe(
      false,
    );
  });
});
