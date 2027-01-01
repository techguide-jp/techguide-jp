import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadLetterArchive } from "$lib/server/notifications/letterArchiveService";
import {
  getLetterForReader,
  listPublishedLetterMonths,
} from "$lib/server/notifications/monthlyLetterRepository";
import { loadSettlementMonth } from "$lib/server/settlements/settlementService";

vi.mock("$lib/server/notifications/monthlyLetterRepository", () => ({
  getLetterForReader: vi.fn(),
  listPublishedLetterMonths: vi.fn(),
}));
vi.mock("$lib/server/settlements/settlementService", () => ({
  loadSettlementMonth: vi.fn(),
}));

const before = new Date("2026-12-31T17:59:59.999Z");
const published = new Date("2026-12-31T18:00:00Z");
const reader = {
  displayName: "テスト読者",
  image: null,
  body: "{名前}さん（{GitHubユーザー名}）へ。{対象月}を振り返る{配信月}のお手紙です。",
  answered: false,
};
describe("ログインした本人のお手紙", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(listPublishedLetterMonths).mockImplementation(async (through) =>
      ["2027-01", "2026-12"].filter((month) => month <= through),
    );
    vi.mocked(getLetterForReader).mockResolvedValue(reader);
  });

  it("日本時間の元日午前3時直前は前月分を開き、確定時刻に切り替わる", async () => {
    expect(await loadLetterArchive("reader", undefined, before)).toMatchObject({
      currentMonth: "2027-01",
      months: ["2026-12"],
      letter: { month: "2026-12" },
    });
    expect(await loadLetterArchive("reader", undefined, published)).toEqual({
      currentMonth: "2027-01",
      months: ["2027-01", "2026-12"],
      letter: {
        month: "2027-01",
        answered: false,
        image: null,
        body: "テスト読者さん（reader）へ。2026年12月を振り返る2027年1月のお手紙です。",
      },
    });
    expect(getLetterForReader).toHaveBeenLastCalledWith("2027-01", "reader");
    expect(loadSettlementMonth).not.toHaveBeenCalled();
  });

  it.each(["2027-01", "2027-02", "2026-13", "2026-1", "10", "", "2026-10"])(
    "未公開・不正・欠番の %s は本文を取得しない",
    async (month) => {
      expect(await loadLetterArchive("reader", month, before)).toBeNull();
      expect(getLetterForReader).not.toHaveBeenCalled();
    },
  );

  it("公開済みの手紙がなければ空の一覧を返し、既定文で補わない", async () => {
    vi.mocked(listPublishedLetterMonths).mockResolvedValue([]);
    expect(await loadLetterArchive("reader", undefined, published)).toEqual({
      currentMonth: "2027-01",
      months: [],
      letter: null,
    });
    expect(await loadLetterArchive("reader", "2027-01", published)).toBeNull();
    expect(getLetterForReader).not.toHaveBeenCalled();
  });

  it("申請状況が必要なときだけ閲覧者の対象月を読み取り専用で確認する", async () => {
    vi.mocked(getLetterForReader).mockResolvedValue({
      ...reader,
      body: "{申請状況}",
      answered: true,
    });
    vi.mocked(loadSettlementMonth).mockResolvedValue({
      submissions: [{ assigneeLogin: "reader" }],
      summaries: [],
      snapshots: [{ assigneeLogin: "another" }],
    } as unknown as Awaited<ReturnType<typeof loadSettlementMonth>>);
    const data = await loadLetterArchive("reader", "2026-12", published);
    expect(data?.letter).toEqual({
      month: "2026-12",
      body: "申請済み",
      image: null,
      answered: true,
    });
    expect(loadSettlementMonth).toHaveBeenCalledWith("2026-11", {
      readOnly: true,
    });
  });

  it("精算の取得に失敗しても未確認であることを示して本文を返す", async () => {
    vi.mocked(getLetterForReader).mockResolvedValue({
      ...reader,
      body: "状況は{申請状況}。",
    });
    vi.mocked(loadSettlementMonth).mockRejectedValue(new Error("取得失敗"));
    const data = await loadLetterArchive("reader", "2026-12", published);
    expect(data?.letter?.body).toBe("状況は確認できません。");
  });
});
