import { describe, it, expect } from "vitest";
import { surveyChoices } from "$lib/collaboration";
import { missingRewardTerms } from "$lib/rewardReadiness";
import { jstMonthRangeUtc, minutesOverlappingRange } from "$lib/monthMinutes";
import { submissionStatus } from "$lib/submissionReadiness";
import type { SettlementSummary } from "$lib/server/settlements/settlementTypes";
import { buildSettlementNotification } from "$lib/notifications/templates";
import { parseCollaboration } from "$lib/server/workers/collaborationService";
import { latestPublishedSurveyMonth } from "$lib/monthlyLetter";

describe("精算と参加の案内", () => {
  const summary: SettlementSummary = {
    month: "2026-12",
    assigneeLogin: "worker",
    fixedRewardYen: 0,
    timedRewardYen: 3000,
    taxExcludedYen: 3000,
    taxYen: 300,
    taxIncludedYen: 3300,
    lines: [],
    pendingRequests: [],
    unsettledProjectIssues: [],
    unsettledIssueSessions: [],
    approvalRequired: true,
    blockingReasons: [],
  };
  it("設定不足・確認待ち・終了待ち・再申請を区別する", () => {
    for (const reason of [
      "時間単価が未入力です。",
      "未処理の修正申請: org/repo#1",
    ]) {
      const waiting = { ...summary, blockingReasons: [reason] };
      expect(submissionStatus(waiting, undefined, false)).toBe("waiting");
      expect(submissionStatus(waiting, { hasChanges: true }, false)).toBe(
        "waiting",
      );
    }
    expect(
      submissionStatus(
        { ...summary, blockingReasons: ["未終了ログ: org/repo#1"] },
        undefined,
        false,
      ),
    ).toBe("in_progress");
    expect(submissionStatus(summary, { hasChanges: true }, false)).toBe(
      "resubmit",
    );
    expect(submissionStatus(summary, undefined, false)).toBe("required");
    expect(submissionStatus(summary, { hasChanges: true }, true)).toBe(
      "approved",
    );
  });
  it("申請できない期間には催促を送らない", () => {
    for (const status of ["waiting", "resubmit"] as const) {
      const notification = buildSettlementNotification(
        {
          type: "monthly_submission_reminder",
          month: "2026-12",
          operationId: "test",
          workerDisplayName: "作業者",
          assigneeLogin: "worker",
          occurredAt: new Date("2027-01-01"),
          monthlySubmissionStatus: status,
          taxExcludedYen: 0,
          taxIncludedYen: 0,
        },
        "https://example.com",
      );
      expect(notification.subject).toContain("2027年1月のお手紙");
      expect(notification.text).not.toContain("3日を目安");
      if (status === "waiting") {
        expect(notification.text).toContain("運営での確認");
        expect(notification.text).not.toContain("/settlements/");
      } else {
        expect(notification.text).toContain("再申請");
        expect(notification.text).toContain("/settlements/2026-12/worker");
      }
    }
  });
  it("月境界を年またぎ・月初0時・月内日またぎで計算する", () => {
    const mins = (start: string, end: string) =>
      minutesOverlappingRange(
        new Date(start + "+09:00"),
        new Date(end + "+09:00"),
        jstMonthRangeUtc("2027-01"),
      );
    expect(mins("2026-12-31T23:30", "2027-01-01T00:00")).toBe(0);
    expect(mins("2026-12-31T23:30", "2027-01-01T00:30")).toBe(30);
    expect(mins("2027-01-01T23:30", "2027-01-02T00:30")).toBe(60);
    expect(mins("2027-01-31T23:30", "2027-02-01T00:30")).toBe(30);
  });
  it("明示した0円と未設定を区別する", () => {
    expect(
      missingRewardTerms({
        fixedRewardYen: 0,
        hourlyRateYen: 0,
        rewardMode: "ハイブリッド",
      }),
    ).toEqual([]);
    expect(
      missingRewardTerms({
        fixedRewardYen: 0,
        hourlyRateYen: null,
        rewardMode: "ハイブリッド",
      }),
    ).toEqual(["時間単価"]);
    expect(
      missingRewardTerms({
        fixedRewardYen: 0,
        hourlyRateYen: null,
        rewardMode: "固定",
      }),
    ).toEqual([]);
  });
  it("自由記述と他社案件の意向を一般の回答候補に含めない", () => {
    const response = surveyChoices([
      { label: "希望", hint: "", answer: "自由記述" },
      {
        format: "multiple",
        label: "参加",
        hint: "",
        options: ["開発", "テスト"],
        answer: ["開発", "テスト"],
      },
      {
        kind: "partnerInterest",
        label: "他社",
        required: true,
        answer: "not_interested",
      },
    ]);
    expect(response.choices.map((c) => c.option)).toEqual(["開発", "テスト"]);
    expect(response.partner).toBe("not_interested");
    expect(JSON.stringify(response)).not.toContain("自由記述");
  });
  it("作業完了と解決を区別し、解決日と識別名の片方だけの保存を防ぐ", () => {
    const form = new FormData();
    for (const [k, v] of Object.entries({
      workerLogin: "worker",
      id: "11111111-1111-4111-8111-111111111111",
      sendMonth: latestPublishedSurveyMonth(),
      stage: "completed",
      title: "確認",
      version: "0",
      followUpOn: "",
      coordinationMinutes: "0",
      resolvedOn: "",
      resolutionKey: "",
    }))
      form.set(k, v);
    expect(parseCollaboration(form)).toMatchObject({
      resolvedOn: null,
      resolutionKey: null,
      coordinationMinutes: 0,
    });
    form.set("resolutionKey", "申込の不具合");
    expect(typeof parseCollaboration(form)).toBe("string");
    form.set("resolvedOn", "2999-12-31");
    expect(typeof parseCollaboration(form)).toBe("string");
    form.set("resolvedOn", "2026-01-01");
    expect(parseCollaboration(form)).toMatchObject({
      resolvedOn: "2026-01-01",
    });
    form.set("stage", "contacted");
    expect(typeof parseCollaboration(form)).toBe("string");
  });
});
