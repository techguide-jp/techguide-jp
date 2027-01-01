import { z } from "zod";
import {
  devices,
  ratings,
  productFor,
  todayJst,
  total,
  type Campaign,
} from "$lib/reviews/model";
import { validJpeg } from "$lib/server/notifications/monthlyLetterImage";

export class ReviewError extends Error {}
export function ensure(
  condition: unknown,
  message = "画面の状態が変わりました。再読み込みしてご確認ください。",
): asserts condition {
  if (!condition) throw new ReviewError(message);
}
const text = (max = 2000) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((s) => !s.includes("\0"));
const required = (max = 2000) => text(max).refine(Boolean);
export const message = required(3000);
const amount = z.number().int().min(1).max(10000000);
const day = z.iso.date();
const campaignSchema = z.object({
  title: required(120),
  goal: text(),
  product: text(60).refine((name) => !!productFor(name)),
  scenes: z.array(text(200)).max(20),
  slots: z.record(z.enum(devices), z.number().int().min(0).max(30)),
  time: text(50),
  deadline: z.union([day, z.literal("")]),
  due: z.union([day, z.literal("")]),
  reward: z.number().int().nonnegative().max(10000000),
});
export function readCampaign(input: unknown, publish: boolean) {
  const c = campaignSchema.parse(input);
  c.scenes = c.scenes.filter(Boolean);
  if (publish) {
    ensure(
      c.goal && c.time && c.scenes.length && total(c) && c.reward,
      "目的、場面、時間、募集人数、固定報酬を入力してください。",
    );
    ensure(
      new Set(c.scenes).size === c.scenes.length,
      "試す場面は重複しないように入力してください。",
    );
    ensure(
      c.deadline >= todayJst() && c.due >= c.deadline,
      "応募締切は今日以降、提出期限は締切以降を選択してください。",
    );
  }
  return c;
}
export function readApplication(input: unknown, c: Campaign) {
  const a = z
    .object({
      device: z.enum(devices),
      model: required(100),
      browser: required(100),
      available: day,
      note: text(1000),
    })
    .parse(input);
  ensure(
    c.slots[a.device] > 0 && a.available >= todayJst() && a.available <= c.due,
    "対象端末と、提出期限までの対応可能日を確認してください。",
  );
  return a;
}
export const repoName = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_.-]{1,100}$/)
  .refine((n) => ![".", ".."].includes(n));
export const developmentOrder = z.object({
  repo: repoName,
  publicIssue: z.boolean().default(false),
  title: required(120),
  body: required(5000),
  reward: amount,
  due: day.refine((d) => d >= todayJst()),
});
const image = z.string().max(614400);
const idea = z.object({
  scene: text(200),
  text: text(500),
  reason: text(),
  image,
});
const reportSchema = z.object({
  impressions: z
    .array(
      z.object({ rating: text(12), reason: text(), expected: text(), image }),
    )
    .max(20),
  suggestions: z.array(idea).max(30),
  good: text(),
  bugs: z.array(idea.extend({ expected: text() })).max(15),
});
export function readReport(input: unknown, c: Campaign, submit: boolean) {
  const report = reportSchema.parse(input);
  const { impressions, suggestions, bugs, good } = report;
  const images = [...impressions, ...suggestions, ...bugs]
    .map((i) => i.image)
    .filter(Boolean);
  ensure(
    images.length <= 8 && images.join("").length <= 1550000,
    "添付は合計約1.1MB、8枚までです。画像を減らしてください。",
  );
  ensure(images.every(validJpeg), "添付画像の形式を確認してください。");
  ensure(
    impressions.length === c.scenes.length &&
      impressions.every((i) => !i.rating || ratings.includes(i.rating)),
    "場面ごとの使い心地を確認してください。",
  );
  ensure(
    [...suggestions, ...bugs].every(
      (s) => !s.scene || c.scenes.includes(s.scene),
    ),
    "対象の場面を確認してください。",
  );
  if (submit) {
    ensure(
      impressions.every(
        (i) => i.rating && (i.rating === ratings[0] || i.reason),
      ),
      "すべての場面で使い心地を選び、迷った場面には理由を書いてください。",
    );
    ensure(
      suggestions.every((s) => s.text) &&
        bugs.every((b) => b.text && b.reason && b.expected),
      "空の提案や不具合を入力するか削除してください。",
    );
    ensure(
      good ||
        suggestions.length ||
        bugs.length ||
        impressions.some((i) => i.reason || i.expected),
      "印象に残ったところをひとつ教えてください。良かった点だけでも大丈夫です。",
    );
  }
  return report;
}
