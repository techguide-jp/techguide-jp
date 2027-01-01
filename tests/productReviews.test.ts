import { describe, it, expect, vi } from "vitest";
import {
  blankReport,
  products,
  devices,
  type Campaign,
} from "$lib/reviews/model";
import {
  readCampaign,
  readReport,
  readApplication,
  developmentOrder,
} from "$lib/server/reviews/validation";
import { readArticles } from "$lib/server/reviews/articles";

vi.mock("$lib/server/env", () => ({ env: { e2eTestMode: true } }));
const c: Campaign = {
  title: "使い心地を教えてください",
  goal: "どの場面で迷ったか",
  product: products[0].name,
  scenes: ["申し込み", "受付"],
  slots: Object.fromEntries(devices.map((d, i) => [d, i === 0 ? 1 : 0])),
  reward: 3000,
  deadline: "2099-01-01",
  due: "2099-01-02",
  time: "30分",
};
const idea = {
  scene: "受付",
  text: "当日のチケットをすぐに見たい",
  reason: "",
  image: "",
};
const ready = () => {
  const r = blankReport(c);
  r.impressions.forEach((i) => (i.rating = "スムーズ"));
  return r;
};
describe("使い心地レビュー", () => {
  it("下書きは途中保存でき、公開時には単価・対象・場面・締切を確認する", () => {
    expect(readCampaign(c, true).reward).toBe(3000);
    for (const changes of [
      { reward: 0 },
      { scenes: [] },
      { scenes: ["受付", " 受付 "] },
      { due: "2020-01-01" },
      { goal: "" },
      { slots: { ...c.slots, iPhone: 0 } },
    ]) {
      expect(() => readCampaign({ ...c, ...changes }, false)).not.toThrow();
      expect(() => readCampaign({ ...c, ...changes }, true)).toThrow();
    }
  });
  it("募集対象外の端末、期限後の対応日は指定できない", () => {
    const input = {
      device: "iPhone",
      model: "15",
      browser: "Safari",
      available: c.due,
      note: "",
    };
    expect(readApplication(input, c).model).toBe("15");
    expect(() => readApplication({ ...input, device: "Android" }, c)).toThrow();
    expect(() =>
      readApplication({ ...input, available: "2099-02-03" }, c),
    ).toThrow();
  });
  it("良かった点だけで提出でき、提案は同一場面の複数件も順番を保つ", () => {
    const r = ready();
    expect(() => readReport(r, c, true)).toThrow();
    r.good = "迷わず予約できた";
    expect(readReport(r, c, true).suggestions).toEqual([]);
    const suggestions = [idea, { ...idea, text: "場所を地図で見たい" }];
    expect(readReport({ ...r, suggestions }, c, true).suggestions).toEqual(
      suggestions,
    );
  });
  it("場面の欠落、対象外の場面、画像の偽装と空の不具合を拒否する", () => {
    const r = ready();
    for (const change of [
      { impressions: [] },
      { suggestions: [{ ...idea, scene: "不明" }] },
      { bugs: [{ ...idea, expected: "" }] },
      { suggestions: [{ ...idea, image: "PHN2Zz4=" }] },
    ])
      expect(() =>
        readReport({ ...r, good: "よかった", ...change }, c, true),
      ).toThrow();
  });
  it("迷った場面の理由は提出時に必要", () => {
    const r = ready();
    r.impressions[0].rating = "迷った";
    expect(readReport(r, c, false)).toEqual(r);
    expect(() => readReport(r, c, true)).toThrow();
    r.impressions[0].reason = "戻り方が分からなかった";
    expect(readReport(r, c, true)).toEqual(r);
  });
  it("開発依頼の金額は別に指定し、組織外へのパスは許可しない", () => {
    const data = {
      title: "チケットの導線",
      repo: "test-product",
      body: "確認できるようにする",
      due: c.due,
      reward: 12000,
    };
    expect(developmentOrder.parse(data).reward).toBe(12000);
    for (const change of [
      { repo: "../other" },
      { repo: "evil.example/path" },
      { repo: ".." },
      { reward: 0 },
      { reward: 3.5 },
    ])
      expect(developmentOrder.safeParse({ ...data, ...change }).success).toBe(
        false,
      );
  });
  it("RSSはValueGate Blogの正規の記事だけに絞り、開発・AI記事を優先する", () => {
    const item = (name: string, path: string) =>
      `<item><title>${name}</title><link>https://blog.valuegate.tech${path}</link></item>`;
    const xml = [
      item("相談", "/articles/other"),
      item("開発 &amp; AI", "/articles/product"),
      item("開発", "/articles/product"),
      item("AI", "@example.org/articles/evil"),
      item("AI", "/articles/../../evil"),
    ].join("");
    expect(readArticles(xml)).toEqual([
      {
        title: "開発 & AI",
        url: "https://blog.valuegate.tech/articles/product",
      },
    ]);
  });
});
