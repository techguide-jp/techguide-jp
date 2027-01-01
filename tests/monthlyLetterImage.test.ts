import jpeg from "jpeg-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  maxLetterImageBytes,
  maxLetterImageSide,
  previewLetterImage,
} from "$lib/monthlyLetterImage";
import { readLetterImage } from "$lib/server/notifications/monthlyLetterImage";
import { sanitizeEmailPreviewHtml } from "$lib/server/notifications/previewSafety";
import {
  dispatchPreparedNotification,
  prepareSettlementNotification,
  retryEmailDelivery,
} from "$lib/server/notifications/notificationService";
import { env } from "$lib/server/env";
import type { SettlementNotificationInput } from "$lib/server/notifications/notificationTypes";

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  getLetter: vi.fn(),
  getDelivery: vi.fn(),
  claim: vi.fn(),
  mark: vi.fn(),
}));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: mocks.send };
  },
}));
vi.mock("$lib/server/env", () => ({
  env: {
    appOrigin: "https://example.com",
    vercelEnvironment: "production",
    get emailDeliveryMode() {
      return "resend";
    },
    resendApiKey: "mock",
    emailFrom: "test@example.org",
  },
}));
vi.mock("$lib/server/notifications/contactRepository", () => ({
  listNotificationContacts: async () => [
    { githubLogin: "reader", email: "reader@example.org" },
  ],
  normalizeNotificationLogin: (login: string) => login,
}));
vi.mock("$lib/server/workers/workerProfileRepository", () => ({
  getWorkerProfile: async () => null,
}));
vi.mock("$lib/server/notifications/monthlyLetterRepository", () => ({
  getMonthlyWorkerLetter: mocks.getLetter,
}));
vi.mock("$lib/server/notifications/deliveryRepository", () => ({
  claimEmailDelivery: mocks.claim,
  getEmailDelivery: mocks.getDelivery,
  markDeliveryResult: mocks.mark,
}));

const jpegData = (width = 4) =>
  jpeg
    .encode({ width, height: 2, data: Buffer.alloc(width * 2 * 4, 225) })
    .data.toString("base64");
const image = { data: jpegData(), alt: '新年の会場 <入口> "集合"' };
const form = (data: string) => {
  const f = new FormData();
  f.set("imageAction", "replace");
  f.set("imageAlt", image.alt);
  f.set("imageData", data);
  return f;
};

describe("月別画像の保存", () => {
  it("画像の更新・説明だけの変更・旧フォーム・削除を区別する", () => {
    expect(readLetterImage(form(image.data), null)).toEqual({ image });
    const fields = new FormData();
    expect(readLetterImage(fields, image)).toEqual({ image });
    fields.set("imageAlt", " 説明 ");
    expect(readLetterImage(fields, image)).toEqual({
      image: { ...image, alt: "説明" },
    });
    fields.set("imageAction", "remove");
    expect(readLetterImage(fields, image)).toEqual({ image: null });
  });
  it("複数枚、容量超過、寸法超過、壊れた画像・不許可の形式を拒否する", () => {
    const multi = form(image.data);
    multi.append("imageData", image.data);
    const longAlt = form(image.data);
    longAlt.set("imageAlt", "あ".repeat(151));
    for (const f of [
      multi,
      longAlt,
      form(""),
      form("data:image/svg+xml;base64,PHN2Zz4="),
      form("/9j/2Q=="),
      form(jpegData(maxLetterImageSide + 1)),
      form("a".repeat((maxLetterImageBytes * 4) / 3 + 4)),
    ]) {
      expect(readLetterImage(f, image)).toHaveProperty("error");
    }
  });
});

const input = {
  type: "monthly_submission_reminder" as const,
  month: "2026-12",
  operationId: "1",
  assigneeLogin: "reader",
  workerDisplayName: "読者",
  occurredAt: new Date("2027-01-01T00:00:00Z"),
  taxExcludedYen: 0,
  taxIncludedYen: 0,
  monthlyLetterBody: "年始の本文",
  monthlyLetterImage: { ...image, version: 3 },
};

describe("月次メールのインライン画像", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.send.mockResolvedValue({ data: { id: "test" } });
    mocks.getLetter.mockResolvedValue({ image, version: 3 });
  });
  const dispatch = async (value: SettlementNotificationInput) => {
    const prepared = await prepareSettlementNotification(value);
    if (prepared.mode !== "resend") throw Error();
    const delivery = prepared.write.deliveries[0];
    mocks.claim.mockResolvedValue({ ...delivery, status: "sending" });
    await dispatchPreparedNotification(prepared);
    return delivery;
  };
  it("同じ配信月・版の1枚だけを添付し、本文やDBの配送記録にはデータを複製しない", async () => {
    const delivery = await dispatch(input);
    expect(mocks.getLetter).not.toHaveBeenCalled();
    expect(mocks.send).toHaveBeenCalledTimes(1);
    expect(mocks.send).toHaveBeenCalledWith(
      expect.objectContaining({
        attachments: [
          {
            filename: "letter-2027-01.jpg",
            contentType: "image/jpeg",
            content: image.data,
            contentId: "monthly-letter-2027-01-v3",
          },
        ],
        html: delivery.htmlBody,
      }),
      { idempotencyKey: delivery.idempotencyKey },
    );
    expect(delivery.htmlBody).toMatch(
      /<img src="cid:monthly-letter-2027-01-v3" alt="新年の会場 &lt;入口&gt; &quot;集合&quot;".*年始の本文/s,
    );
    expect(delivery.textBody).toContain("［画像］" + image.alt);
    expect(JSON.stringify(delivery)).not.toContain(image.data);
    expect(mocks.mark).toHaveBeenCalledWith(
      expect.objectContaining({ status: "accepted" }),
    );
    const html = previewLetterImage(delivery.htmlBody, "2027-01", 3, image);
    expect(sanitizeEmailPreviewHtml(html)).toContain(
      "data:image/jpeg;base64," + image.data,
    );
    expect(
      previewLetterImage(delivery.htmlBody, "2027-01", 4, image),
    ).not.toContain(image.data);
    expect(
      sanitizeEmailPreviewHtml(
        '<img src="data:image/svg+xml;base64,AAAA"><a href="data:image/jpeg;base64,AAAA">リンク</a>',
      ),
    ).not.toContain("data:");
  });
  it("画像がないお手紙は従来どおり配信する", async () => {
    await dispatch({ ...input, monthlyLetterImage: undefined });
    expect(mocks.getLetter).not.toHaveBeenCalled();
    expect(mocks.send.mock.calls[0][0]).not.toHaveProperty("attachments");
    expect(mocks.send.mock.calls[0][0].html).not.toContain("<img");
  });
  const retry = async (accepted: boolean) => {
    const prepared = await prepareSettlementNotification(input);
    if (prepared.mode !== "resend") throw Error();
    const delivery = prepared.write.deliveries[0];
    mocks.getDelivery
      .mockResolvedValueOnce({ ...delivery, status: "failed" })
      .mockResolvedValueOnce(
        accepted
          ? { status: "accepted" }
          : { status: "failed", errorCode: "letter_image_unavailable" },
      );
    mocks.claim.mockResolvedValue({ ...delivery, status: "sending" });
    return retryEmailDelivery(delivery.id);
  };
  it("再試行は確定版の画像だけを取得して同じ添付内容を再現する", async () => {
    expect(await retry(true)).toEqual({ ok: true });
    expect(mocks.getLetter).toHaveBeenCalledWith("2027-01");
    expect(mocks.send.mock.calls[0][0].attachments).toEqual([
      expect.objectContaining({
        contentId: "monthly-letter-2027-01-v3",
        content: image.data,
      }),
    ]);
  });
  it("画像を取得できない場合や版が異なる場合は送信しない", async () => {
    mocks.getLetter
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ image, version: 4 })
      .mockRejectedValueOnce(new Error());
    for (let i = 0; i < 3; i++)
      expect(await retry(false)).toMatchObject({ ok: false });
    expect(mocks.send).not.toHaveBeenCalled();
    expect(mocks.mark).toHaveBeenCalledTimes(3);
    expect(mocks.mark).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "failed",
        errorCode: "letter_image_unavailable",
      }),
    );
  });
  it("ローカルプレビューは外部URLを使わずに画像を表示する", async () => {
    const previewEnv = vi
      .spyOn(env, "emailDeliveryMode", "get")
      .mockReturnValue("preview");
    try {
      const preview = await prepareSettlementNotification(input);
      if (preview.mode !== "preview") throw Error();
      expect(preview.entries[0].html).toContain(
        "data:image/jpeg;base64," + image.data,
      );
      expect(mocks.send).not.toHaveBeenCalled();
    } finally {
      previewEnv.mockRestore();
    }
  });
});
