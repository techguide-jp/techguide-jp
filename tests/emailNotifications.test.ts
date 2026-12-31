import { describe, expect, it } from "vitest";
import { buildSettlementNotification } from "$lib/notifications/templates";
import { sanitizeEmailPreviewHtml } from "$lib/server/notifications/previewSafety";
import {
  buildNotificationEventKey,
  classifyResendError,
} from "$lib/server/notifications/notificationService";
import {
  isEmailDeliveryEnvironmentReady,
  isEmailDeliveryRetryableInRuntime,
  isProductionEmailRuntime,
  resolveEmailRecipient,
} from "$lib/server/notifications/emailRuntime";
import { normalizeNotificationLogin } from "$lib/server/notifications/contactRepository";
import { buildNotificationOperationId } from "$lib/server/notifications/notificationOperation";

const operationId = "11111111-1111-4111-8111-111111111111";

describe("email notification templates", () => {
  it("未記入のお知らせに配信当日の本文の保存期限を表示する", () => {
    const message = buildSettlementNotification(
      {
        type: "monthly_letter_missing",
        month: "2027-01",
        operationId,
        assigneeLogin: "admin",
        workerDisplayName: "管理者",
        occurredAt: new Date("2026-12-28T00:00:00Z"),
        taxExcludedYen: 0,
        taxIncludedYen: 0,
      },
      "https://example.com/",
    );
    for (const body of [message.text, message.html]) {
      expect(body).toContain("2027年1月1日午前3時（日本時間）までに本文を保存");
    }
  });

  it.each([
    ["required", "月次確定申請がまだ提出されていません"],
    ["submitted", "月次確定申請は提出済みです"],
    ["approved", "月次精算は承認済みです"],
    ["not_required", "月次確定申請の対象となる精算がありません"],
  ] as const)(
    "月次のお手紙に申請状態 %s とアンケートを含める",
    (status, guidance) => {
      const message = buildSettlementNotification(
        {
          type: "monthly_submission_reminder",
          month: "2026-08",
          operationId,
          assigneeLogin: "worker",
          workerDisplayName: "<作業者>\nテスト",
          occurredAt: new Date("2026-09-01T00:00:00Z"),
          taxExcludedYen: 0,
          taxIncludedYen: 0,
          monthlySubmissionStatus: status,
          monthlyLetterBody:
            status === "required"
              ? "本文 <b>\n2行目 {配信月} {名前}さん {申請状況} {未定義}"
              : " ",
          monthlyLetterTemplates: {
            requiredSubject: "{名前}さんへ {対象月}の精算申請のご案内",
            standardSubject: "{対象月}のお手紙 @{GitHubユーザー名}",
            defaultBody:
              "{対象月}もありがとうございました。 @{GitHubユーザー名}",
          },
        },
        "https://example.com/",
      );
      expect(message.subject).toBe(
        status === "required"
          ? "<作業者> テストさんへ 2026年8月の精算申請のご案内"
          : "2026年8月のお手紙 @worker",
      );
      for (const body of [message.text, message.html]) {
        expect(body).toContain(guidance);
        expect(body).toContain("https://example.com/work/preferences/2026-09");
        if (status === "required") {
          expect(body).not.toContain("2026年8月もありがとうございました。");
          expect(body).toContain(
            "https://example.com/settlements/2026-08/worker",
          );
        } else {
          expect(body).toContain("2026年8月もありがとうございました。 @worker");
          expect(body).not.toContain("月次精算を確認・申請する");
        }
      }
      if (status === "required") {
        expect(message.html).toMatch(
          /<a href="https:\/\/example\.com\/settlements\/2026-08\/worker" style="[^"]*display:inline-block;[^"]*background:#0052cc;[^"]*">月次精算を確認・申請する<\/a>/,
        );
        expect(message.html).toMatch(
          /<a href="https:\/\/example\.com\/work\/preferences\/2026-09" style="[^"]*border:1px solid #0052cc;[^"]*">今月のアンケートに回答する<\/a>/,
        );
        expect(message.text).toContain(
          "2行目 2026年9月 <作業者> テストさん 未申請（精算対象あり） {未定義}",
        );
        expect(message.html).toContain(
          "本文 &lt;b&gt;<br>2行目 2026年9月 &lt;作業者&gt; テストさん",
        );
      }
    },
  );

  it("月次メールの本文とデフォルト文にMarkdownを反映する", () => {
    const body = [
      "## 来月のお知らせ",
      "",
      "こんにちは、**{名前}さん**。",
      "",
      "- **イベントを開催します**",
      "  [最近の動画](https://example.com/watch?id=1&source=mail)をご覧ください。",
      "- 詳細は `guide` をご確認ください。",
      "",
      "3. 最初の手順",
      "4. 次の手順",
      "",
      "---",
      "",
      "<b>そのまま表示</b> [別の資料](ftp://example.com/file)",
    ].join("\r\n");
    const input = {
      type: "monthly_submission_reminder",
      month: "2026-08",
      operationId,
      assigneeLogin: "worker",
      workerDisplayName: "作業者",
      occurredAt: new Date("2026-09-01T00:00:00Z"),
      taxExcludedYen: 0,
      taxIncludedYen: 0,
    } as const;
    for (const monthlyLetterBody of [body, ""]) {
      const message = buildSettlementNotification(
        {
          ...input,
          monthlyLetterBody,
          monthlyLetterTemplates: {
            requiredSubject: "お手紙",
            standardSubject: "お手紙",
            defaultBody: body,
          },
        },
        "https://example.com",
      );
      expect(message.html).toContain(
        '<h3 style="margin:0 0 12px;font-size:17px;">来月のお知らせ</h3>',
      );
      expect(message.html).toContain(
        "こんにちは、<strong>作業者さん</strong>。",
      );
      expect(message.html).toContain(
        "<li><strong>イベントを開催します</strong><br>",
      );
      expect(message.html).toContain(
        'href="https://example.com/watch?id=1&amp;source=mail"',
      );
      expect(message.html).toContain("最近の動画</a>をご覧ください。");
      expect(message.html).toContain("<code>guide</code>");
      expect(message.html).toContain('<ol start="3"');
      expect(message.html).toMatch(/<\/ol><hr [^>]+><p [^>]+>&lt;b&gt;/);
      expect(message.html).toContain("&lt;b&gt;そのまま表示&lt;/b&gt;");
      expect(message.html).not.toContain('href="ftp:');
      expect(message.text).toContain(
        "- イベントを開催します\n  最近の動画 (https://example.com/watch?id=1&source=mail)をご覧ください。",
      );
      expect(message.text).toContain("3. 最初の手順\n4. 次の手順");
      expect(message.text).toContain("\n\n---\n\n<b>そのまま表示</b>");
    }
  });

  it("申請メールに対象月・対象者・日時・安全な詳細リンクを含める", () => {
    const message = buildSettlementNotification(
      {
        type: "settlement_submitted",
        operationId,
        month: "2026-08",
        assigneeLogin: "worker",
        workerDisplayName: "<Worker>",
        occurredAt: new Date("2026-08-21T01:02:03Z"),
        taxExcludedYen: 100_000,
        taxIncludedYen: 110_000,
      },
      "https://example.com",
    );
    expect(message.subject).toBe(
      "【要確認】<Worker>さんが2026年8月分の月次確定申請を提出しました",
    );
    expect(message.text).toContain("TechGuide管理者のみなさま");
    expect(message.text).toContain("支払金額（税込）: 110,000円");
    expect(message.text).toContain("申請日時: 2026年8月21日 10:02");
    expect(message.text).toContain("申請内容を確認・承認する");
    expect(message.text).toContain("@worker");
    expect(message.html).toContain("&lt;Worker&gt;");
    expect(message.html).toContain("background:#0052cc");
    expect(message.html).toContain(
      "https://example.com/settlements/2026-08/worker",
    );
  });

  it("承認メールに予定日と通知書導線を含める", () => {
    const message = buildSettlementNotification(
      {
        type: "settlement_approved",
        operationId,
        month: "2026-08",
        assigneeLogin: "worker",
        workerDisplayName: "Worker",
        occurredAt: new Date("2026-08-21T01:02:03Z"),
        taxExcludedYen: 100_000,
        taxIncludedYen: 110_000,
        scheduledDate: "2026-09-14",
        hasPaymentNotice: true,
      },
      "https://example.com/",
      true,
    );
    expect(message.subject).toBe(
      "【TechGuide】2026年8月分の月次精算が承認されました",
    );
    expect(message.text).toContain("Workerさん");
    expect(message.text).toContain(
      "今月もTechGuideの業務にお力添えいただき、ありがとうございます。",
    );
    expect(message.text).toContain("支払金額（税込）: 110,000円");
    expect(message.text).toContain("支払い予定日: 2026年9月14日");
    expect(message.text).toContain("/notice");
    expect(message.text).not.toContain("返信できません");
    expect(message.text).toContain("このメールへの返信でお問い合わせください");
  });

  it("支払い完了メールに支払額・支払日・確認導線を含める", () => {
    const message = buildSettlementNotification(
      {
        type: "settlement_paid",
        operationId,
        month: "2026-08",
        assigneeLogin: "worker",
        workerDisplayName: "Worker",
        occurredAt: new Date("2026-09-14T01:02:03Z"),
        taxExcludedYen: 100_000,
        taxIncludedYen: 110_000,
        paidOn: "2026-09-14",
      },
      "https://example.com",
    );

    expect(message.subject).toBe(
      "【TechGuide】2026年8月分のお支払いが完了しました",
    );
    expect(message.text).toContain("支払金額（税込）: 110,000円");
    expect(message.text).toContain("支払日: 2026年9月14日");
    expect(message.text).toContain("支払い内容を確認する");
    expect(message.text).toContain(
      "今月もTechGuideの業務にお力添えいただき、ありがとうございました。",
    );
    expect(message.text).toContain(
      "TechGuideの稼働精算システムから自動送信されています",
    );
  });

  it("再申請・再承認を件名で区別する", () => {
    const base = {
      operationId,
      month: "2026-08",
      assigneeLogin: "worker",
      workerDisplayName: "Worker",
      occurredAt: new Date("2026-08-21T01:02:03Z"),
      taxExcludedYen: 100_000,
      taxIncludedYen: 110_000,
      isRepeat: true,
    };

    expect(
      buildSettlementNotification(
        { ...base, type: "settlement_submitted" },
        "https://example.com",
      ).subject,
    ).toContain("（再申請）");
    expect(
      buildSettlementNotification(
        { ...base, type: "settlement_approved" },
        "https://example.com",
      ).subject,
    ).toContain("（再承認）");
  });
});

describe("email preview safety", () => {
  it("script・フォーム・イベント属性・危険なURLを無効化する", () => {
    const safe = sanitizeEmailPreviewHtml(
      '<script>alert(1)</script><form action="/x"><button>送信</button></form><a href="javascript:alert(1)" onclick="alert(1)">bad</a><a href="https://example.com">safe</a>',
    );
    expect(safe).not.toContain("<script");
    expect(safe).not.toContain("<form");
    expect(safe).not.toContain("onclick");
    expect(safe).not.toContain("javascript:");
    expect(safe).toContain('target="_blank"');
    expect(safe).toContain('rel="noopener noreferrer"');
  });
});

describe("Resend error classification", () => {
  it.each([
    "application_error",
    "internal_server_error",
    "concurrent_idempotent_requests",
    "invalid_idempotent_request",
  ])("%s は送信結果不明として扱う", (name) => {
    expect(classifyResendError(name)).toBe("unknown");
  });

  it("入力拒否は未送信が確定した失敗として扱う", () => {
    expect(classifyResendError("validation_error")).toBe("failed");
  });
});

describe("email notification idempotency", () => {
  it("同じ業務状態から安定した操作IDを生成する", () => {
    const first = buildNotificationOperationId("settlement-paid", "version-1");
    const replay = buildNotificationOperationId("settlement-paid", "version-1");
    const nextVersion = buildNotificationOperationId(
      "settlement-paid",
      "version-2",
    );

    expect(replay).toBe(first);
    expect(nextVersion).not.toBe(first);
  });

  it("GitHub loginは大文字小文字を区別せず正規化する", () => {
    expect(normalizeNotificationLogin(" Hiro3737 ")).toBe("hiro3737");
  });

  it("同じ操作IDのHTTP再送は発生日時が変わっても同じイベントキーになる", () => {
    const base = {
      type: "settlement_paid" as const,
      operationId,
      month: "2026-08",
      assigneeLogin: "Hiro3737",
      workerDisplayName: "Hiro",
      taxExcludedYen: 100_000,
      taxIncludedYen: 110_000,
      paidOn: "2026-09-14",
    };
    const first = buildNotificationEventKey({
      ...base,
      occurredAt: new Date("2026-08-21T01:02:03Z"),
    });
    const replay = buildNotificationEventKey({
      ...base,
      assigneeLogin: "hiro3737",
      occurredAt: new Date("2026-08-21T01:03:04Z"),
    });
    const nextOperation = buildNotificationEventKey({
      ...base,
      operationId: "22222222-2222-4222-8222-222222222222",
      occurredAt: new Date("2026-08-21T01:03:04Z"),
    });

    expect(replay).toBe(first);
    expect(nextOperation).not.toBe(first);
  });
});

describe("email notification runtime safety", () => {
  it("Vercel Previewを実宛先へ送信可能な環境として扱わない", () => {
    expect(
      isProductionEmailRuntime("https://feature.example.com", "preview"),
    ).toBe(false);
    expect(isProductionEmailRuntime("https://example.com", "production")).toBe(
      true,
    );
  });

  it("非本番では同期済みメールより宛先上書きを優先する", () => {
    expect(
      resolveEmailRecipient("worker@example.com", "test@example.com", false),
    ).toBe("test@example.com");
    expect(
      resolveEmailRecipient("worker@example.com", undefined, false),
    ).toBeNull();
    expect(
      resolveEmailRecipient("worker@example.com", "test@example.com", true),
    ).toBe("worker@example.com");
  });

  it("再送対象を現在の環境と非本番の上書き先に限定する", () => {
    const productionDelivery = {
      recipientEmail: "worker@example.com",
      idempotencyKey: "production/settlement-notification/delivery-1",
    };
    const previewDelivery = {
      recipientEmail: "test@example.com",
      idempotencyKey: "non-production/settlement-notification/delivery-2",
    };

    expect(
      isEmailDeliveryRetryableInRuntime(
        productionDelivery,
        false,
        "test@example.com",
      ),
    ).toBe(false);
    expect(
      isEmailDeliveryRetryableInRuntime(
        previewDelivery,
        false,
        "test@example.com",
      ),
    ).toBe(true);
    expect(
      isEmailDeliveryRetryableInRuntime(
        previewDelivery,
        false,
        "changed@example.com",
      ),
    ).toBe(false);
    expect(isEmailDeliveryRetryableInRuntime(previewDelivery, true)).toBe(
      false,
    );
    expect(isEmailDeliveryRetryableInRuntime(productionDelivery, true)).toBe(
      true,
    );
  });

  it("メール運用状態を実行環境ごとの必須設定で判定する", () => {
    const resendSettings = {
      mode: "resend" as const,
      hasResendApiKey: true,
      hasEmailFrom: true,
      hasAppOrigin: true,
    };

    expect(
      isEmailDeliveryEnvironmentReady({
        mode: "preview",
        productionRuntime: true,
        hasResendApiKey: true,
        hasEmailFrom: true,
        hasAppOrigin: true,
        hasRecipientOverride: false,
      }),
    ).toBe(false);
    expect(
      isEmailDeliveryEnvironmentReady({
        mode: "preview",
        productionRuntime: false,
        hasResendApiKey: false,
        hasEmailFrom: false,
        hasAppOrigin: false,
        hasRecipientOverride: false,
      }),
    ).toBe(true);
    expect(
      isEmailDeliveryEnvironmentReady({
        ...resendSettings,
        productionRuntime: false,
        hasRecipientOverride: false,
      }),
    ).toBe(false);
    expect(
      isEmailDeliveryEnvironmentReady({
        ...resendSettings,
        productionRuntime: false,
        hasRecipientOverride: true,
      }),
    ).toBe(true);
    expect(
      isEmailDeliveryEnvironmentReady({
        ...resendSettings,
        productionRuntime: true,
        hasRecipientOverride: false,
      }),
    ).toBe(true);
  });
});
