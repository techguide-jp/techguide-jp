<script lang="ts">
  import { adminViewHref } from "$lib/adminViewHref";
  import TimedRewardDetail from "$lib/components/TimedRewardDetail.svelte";
  import type { SubmitFunction } from "$app/forms";
  import type { ActionData, PageProps } from "./$types";
  import MonthlyPreferencesModal from "$lib/components/MonthlyPreferencesModal.svelte";
  import MonthlyFeedbackPanel from "$lib/components/MonthlyFeedbackPanel.svelte";
  import MonthlySubmissionPanel from "$lib/components/MonthlySubmissionPanel.svelte";
  import SubmissionNextStep from "$lib/components/SubmissionNextStep.svelte";
  import { submissionNextStep } from "$lib/submissionReadiness";
  import SettlementPaymentPanel from "$lib/components/SettlementPaymentPanel.svelte";
  import SettlementWorkLogTable from "$lib/components/SettlementWorkLogTable.svelte";
  import UnsettledSettlementPanel from "$lib/components/UnsettledSettlementPanel.svelte";
  import {
    formatDateTime,
    formatIssueName,
    formatProjectName,
    formatYen,
  } from "$lib/format";
  import { workerPayoutAccountHref } from "$lib/workerProfileRoute";
  import {
    workerSurveyEntryHref,
    workerSurveyTitle,
  } from "$lib/workerPreferences";
  import {
    settlementAmountLabel,
    settlementSourceLabel,
  } from "$lib/settlementDisplay";
  import { addMonths, currentJstMonth, formatMonthLabel } from "$lib/month";

  let { data, form }: PageProps = $props();
  let pendingAction = $state<string | null>(null);
  let dismissedPreferencesPrompt = $state<string | null>(null);
  let surveyLink = $state<HTMLElement>();

  const enhanceAction =
    (name: string): SubmitFunction =>
    () => {
      pendingAction = name;
      return async ({ update }) => {
        try {
          await update({ reset: false });
        } finally {
          pendingAction = null;
        }
      };
    };

  const summary = $derived(data.summary);
  const approvedTaxExcludedYen = $derived(data.approvedTaxExcludedYen);
  const formResult = $derived(
    form as (ActionData & { scope?: string }) | undefined,
  );
  const paymentMessage = $derived(
    formResult?.scope === "payment" ? formResult.message : undefined,
  );
  const paymentInput = $derived(
    formResult?.scope === "payment" && "paymentInput" in formResult
      ? formResult.paymentInput
      : undefined,
  );
  const feedbackInput = $derived(
    (formResult?.scope === "submission" || formResult?.scope === "feedback") &&
      "feedbackInput" in formResult &&
      formResult.feedbackInput
      ? formResult.feedbackInput
      : {
          operatorComment: data.feedback?.operatorComment ?? "",
          privateReflection: data.feedback?.privateReflection ?? "",
          version: data.feedback?.version ?? 0,
        },
  );
  const submission = $derived(data.submission);
  const canSubmitWork = $derived(
    !data.isAdminView && data.user?.login === data.assignee,
  );
  const feedback = $derived(
    data.isAdminView && data.feedback
      ? { ...data.feedback, privateReflection: undefined }
      : data.feedback,
  );
  const viewHref = (href: string) =>
    data.isAdminView ? adminViewHref(href) : href;
  const payoutAccountHref = $derived(
    viewHref(workerPayoutAccountHref(data.assignee)),
  );
  const actionMessage = $derived(
    (formResult?.scope === "submission" && !("feedbackInput" in formResult)) ||
      (formResult?.scope === "preferences" &&
        !("preferencesInput" in formResult))
      ? formResult.message
      : undefined,
  );
  const unansweredSurvey = $derived(
    canSubmitWork &&
      (submission || data.snapshot) &&
      data.preferences?.updatedAt === null
      ? data.preferences
      : null,
  );
  const preferencesPromptKey = $derived(
    JSON.stringify([
      data.month,
      data.assignee,
      submission?.submittedAt ?? null,
      data.preferences?.month,
      data.preferences?.surveyVersion ?? null,
    ]),
  );
  // 自動表示は申請直後の未回答者に絞り、同じ申請で閉じた回答欄の状態を保持する。
  const showPreferencesPrompt = $derived(
    canSubmitWork &&
      preferencesPromptKey !== dismissedPreferencesPrompt &&
      ((unansweredSurvey &&
        formResult &&
        "showPreferencesPrompt" in formResult &&
        formResult.showPreferencesPrompt) ||
        (formResult?.scope === "preferences" &&
          "preferencesInput" in formResult)),
  );
  const diff = $derived(
    data.projectFetchError || approvedTaxExcludedYen === null || !summary
      ? null
      : summary.taxExcludedYen - approvedTaxExcludedYen,
  );
  const currentMonth = $derived(currentJstMonth());
  const previousMonth = $derived(addMonths(data.month, -1));
  const nextMonth = $derived(addMonths(data.month, 1));
  const canGoNext = $derived(data.month < currentMonth);
</script>

<section class="page-heading">
  <div>
    <p class="eyebrow">settlement detail</p>
    <h1>{data.assignee} / {formatMonthLabel(data.month)}</h1>
  </div>
  <nav class="month-nav" aria-label="月移動">
    <a href={viewHref(`/settlements/${previousMonth}/${data.assignee}`)}>前月</a
    >
    <a href={viewHref(`/settlements/${currentMonth}/${data.assignee}`)}>今月</a>
    {#if canGoNext}
      <a href={viewHref(`/settlements/${nextMonth}/${data.assignee}`)}>翌月</a>
    {:else}
      <span>翌月</span>
    {/if}
  </nav>
</section>

{#if canSubmitWork}
  <SubmissionNextStep
    notice={submissionNextStep({
      month: data.month,
      assignee: data.assignee,
      required: Boolean(summary?.approvalRequired),
      projectFetchError: data.projectFetchError,
      blockingReasons: data.submissionBlockingReasons,
      submission,
    })}
  />
{/if}

{#if unansweredSurvey}
  {@const surveyTitle = workerSurveyTitle(unansweredSurvey.month)}
  <section class="panel" aria-labelledby="monthly-survey-next-step">
    <h2 id="monthly-survey-next-step">{surveyTitle}が未回答です</h2>
    <a
      class="button primary"
      href={workerSurveyEntryHref(unansweredSurvey.month)}
      bind:this={surveyLink}>{surveyTitle}に回答する</a
    >
  </section>
{/if}

{#if !data.payoutAccountStatus.registered}
  <section class="panel alert">
    <h2>振込先情報が未登録です</h2>
    {#if data.isAdminView}
      <p>支払い前に、対象者へ振込先情報の登録を依頼してください。</p>
    {:else}
      <p>
        支払い前に振込先の登録が必要です。<a href={payoutAccountHref}
          >振込先情報</a
        >から登録してください。
      </p>
    {/if}
  </section>
{/if}

<section class="panel">
  <h2>振込先</h2>
  <dl class="profile-details profile-details-clean">
    <div>
      <dt>状態</dt>
      <dd>
        {#if data.payoutAccountStatus.registered}
          <span class="ok">登録済み</span>
        {:else}
          <span class="bad">未登録</span>
        {/if}
      </dd>
    </div>
    <div>
      <dt>最終更新</dt>
      <dd>
        {#if data.payoutAccountStatus.updatedAt}
          {formatDateTime(data.payoutAccountStatus.updatedAt)}
        {:else}
          -
        {/if}
      </dd>
    </div>
    <div>
      <dt>確認</dt>
      <dd>
        <a href={payoutAccountHref}>
          {data.isAdminView ? "振込先を確認" : "振込先を確認・登録"}
        </a>
      </dd>
    </div>
  </dl>
</section>

{#if data.payment && data.snapshot}
  <SettlementPaymentPanel
    {paymentInput}
    payment={data.payment}
    amount={data.approvedTaxIncludedYen == null
      ? null
      : formatYen(data.approvedTaxIncludedYen)}
    paymentEditable={data.paymentEditable}
    isAdmin={data.isAdminView}
    message={paymentMessage}
    {pendingAction}
    {enhanceAction}
  />
{/if}

{#if data.snapshot}
  <section class="panel">
    <h2>支払い通知書</h2>
    <p>
      承認済みの月次精算内容を確認できます。表示後に印刷やPDF保存もできます。
    </p>
    <p>
      <a
        class="button primary"
        href={viewHref(`/settlements/${data.month}/${data.assignee}/notice`)}
      >
        支払い通知書を確認する
      </a>
    </p>
  </section>
{/if}

{#if showPreferencesPrompt && data.preferences}
  <MonthlyPreferencesModal
    preferences={data.preferences}
    result={form}
    close={() => {
      dismissedPreferencesPrompt = preferencesPromptKey;
      surveyLink?.focus();
    }}
  />
{/if}
{#if submission || data.feedback}
  {#key `${data.month}:${data.assignee}`}
    <MonthlyFeedbackPanel
      month={data.month}
      assignee={data.assignee}
      initiallyOpen={data.requestedForm === "feedback"}
      {feedback}
      canEdit={canSubmitWork && Boolean(submission) && !data.snapshot}
      result={form}
    />
  {/key}
{/if}

{#if !summary}
  {#if data.projectFetchError}
    <section class="panel alert">
      <h2>GitHub Projectを取得できません</h2>
      <p>{data.projectFetchError}</p>
      <p class="muted">
        Issue由来の報酬情報が取得できないため、月次確定申請はできません。
      </p>
    </section>
  {/if}
  <section class="panel">
    {data.projectFetchError
      ? "金額を確認できません。GitHubの取得が復旧してから再読み込みしてください。"
      : "対象データがありません。"}
  </section>
{:else}
  {#if actionMessage}
    <p class="notice" role="status">{actionMessage}</p>
  {/if}

  {#if data.projectFetchError}
    <section class="panel alert">
      <h2>GitHub Projectを取得できません</h2>
      <p>{data.projectFetchError}</p>
      <p class="muted">
        Issue由来の報酬情報が取得できないため、月次確定申請はできません。
      </p>
    </section>
  {/if}

  <section class="summary-grid">
    <div>
      <span>固定報酬</span>
      <strong>{settlementAmountLabel(summary, "fixedRewardYen")}</strong>
    </div>
    <div>
      <span>時間精算</span>
      <strong>{settlementAmountLabel(summary, "timedRewardYen")}</strong>
    </div>
    <div>
      <span>税込合計</span>
      <strong>{settlementAmountLabel(summary, "taxIncludedYen")}</strong>
    </div>
    <div>
      <span>確定差分</span>
      <strong>{diff === null ? "-" : formatYen(diff)}</strong>
    </div>
  </section>

  {#if settlementSourceLabel(summary)}
    <p class="notice" role="status">{settlementSourceLabel(summary)}</p>
  {/if}

  {#if data.settlementRuleV2Enabled}
    <section class="panel">
      <h2>成果の帰属月と支払い区分</h2>
      <p class="muted">
        固定報酬は有効な完了報告の月、報告なしで完了確認したIssueは管理者の指定月に計上します。時間報酬は実際の稼働月に計上します。
      </p>
      {#if summary.completionReports?.length}
        <table class="adaptive-table completion-table">
          <thead>
            <tr>
              <th>Issue</th>
              <th>報告・登録日時</th>
              <th>成果の帰属月</th>
              <th>固定報酬</th>
              <th>状態</th>
            </tr>
          </thead>
          <tbody>
            {#each summary.completionReports as report (report.id)}
              <tr>
                <td data-label="案件">
                  <a href={report.issueUrl} target="_blank" rel="noreferrer">
                    {formatIssueName(report.issueNumber, report.issueTitle)}
                  </a>
                </td>
                <td data-label="報告・登録日時">
                  {formatDateTime(report.reportedAt)}
                  {#if report.source === "admin_confirmation"}
                    <small class="block text-slate-600"
                      >管理者が精算月を指定</small
                    >
                  {/if}
                </td>
                <td data-label="成果の帰属月"
                  >{formatMonthLabel(report.settlementMonth)}</td
                >
                <td data-label="固定報酬">{formatYen(report.fixedRewardYen)}</td
                >
                <td data-label="状態">
                  {report.eligibilityConfirmedAt
                    ? "Issue完了確認済み"
                    : "Issue完了待ち"}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <p class="muted">この月に帰属する完了報告はありません。</p>
      {/if}
    </section>

    <section class="panel">
      <h2>追加支払い</h2>
      {#if data.supplementalPayments.length === 0}
        <p class="muted">この月に帰属する追加支払いはありません。</p>
      {:else}
        <table class="adaptive-table assignee-supplemental">
          <thead>
            <tr>
              <th>Issue</th>
              <th>税込</th>
              <th>支払い予定日</th>
              <th>支払日</th>
              <th>状態</th>
              <th>通知書</th>
            </tr>
          </thead>
          <tbody>
            {#each data.supplementalPayments as entry (entry.payment.id)}
              <tr>
                <td data-label="案件">
                  <a
                    href={entry.report.issueUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {formatIssueName(
                      entry.report.issueNumber,
                      entry.report.issueTitle,
                    )}
                  </a>
                </td>
                <td data-label="税込"
                  >{formatYen(entry.payment.taxIncludedYen)}</td
                >
                <td data-label="支払い予定日"
                  >{entry.payment.scheduledDate ?? "未設定"}</td
                >
                <td data-label="支払日">{entry.payment.paidOn ?? "-"}</td>
                <td data-label="状態"
                  >{entry.payment.status === "paid"
                    ? "支払い済み"
                    : "未払い"}</td
                >
                <td data-label="">
                  {#if entry.payment.scheduledDate}
                    <a
                      href={viewHref(
                        `/settlements/${data.month}/${data.assignee}/notice?supplemental=${entry.payment.id}`,
                      )}
                    >
                      追加支払い通知書
                    </a>
                  {:else}
                    <span class="bad">支払予定日未設定</span>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </section>
  {/if}

  {#key `${data.month}:${data.assignee}`}
    <MonthlySubmissionPanel
      month={data.month}
      assignee={data.assignee}
      isSelf={canSubmitWork}
      isAdmin={data.isAdminView}
      required={summary.approvalRequired}
      approved={Boolean(data.snapshot)}
      projectFetchError={data.projectFetchError}
      blockingReasons={data.submissionBlockingReasons}
      {submission}
      {feedbackInput}
      {summary}
      result={form}
      initiallyOpen={data.requestedForm === "submission"}
    />
  {/key}

  <section class="panel">
    <h2>明細</h2>
    {#each summary.lines.filter((line) => line.timedRewardCalculation && line.timedRewardCalculation.uncappedYen > line.timedRewardYen) as line (`${line.issue.repository}#${line.issue.number}`)}
      <div class="notice cap-explanation">
        <p>{formatIssueName(line.issue.number, line.issue.title)}</p>
        <TimedRewardDetail
          calculation={line.timedRewardCalculation}
          payableYen={line.timedRewardYen}
        />
      </div>
    {/each}
    <table class="adaptive-table detail-table">
      <thead>
        <tr>
          <th>Project</th>
          <th>Issue</th>
          <th>報酬方式</th>
          <th>固定</th>
          <th>稼働分</th>
          <th>時間精算</th>
          <th>小計</th>
        </tr>
      </thead>
      <tbody>
        {#each summary.lines as line (`${line.issue.repository}#${line.issue.number}`)}
          <tr>
            <td data-label="プロジェクト"
              >{formatProjectName(line.issue.repository)}</td
            >
            <td data-label="案件">
              <a href={line.issue.url} target="_blank" rel="noreferrer">
                {formatIssueName(line.issue.number, line.issue.title)}
              </a>
            </td>
            <td data-label="報酬方式">{line.issue.rewardMode ?? "-"}</td>
            <td data-label="固定">{formatYen(line.fixedRewardYen)}</td>
            <td data-label="稼働分">{line.workMinutes}分</td>
            <td data-label="時間精算"
              >{line.warnings.length
                ? "確認中"
                : formatYen(
                    line.timedRewardYen,
                  )}{#if line.timedRewardCalculation && line.timedRewardCalculation.uncappedYen > line.timedRewardYen}<small
                  >上限適用</small
                >{/if}</td
            >
            <td data-label="小計"
              >{line.warnings.length
                ? "確認中"
                : formatYen(line.taxExcludedYen)}</td
            >
          </tr>
        {/each}
      </tbody>
    </table>
  </section>

  <SettlementWorkLogTable {summary} />

  <UnsettledSettlementPanel {summary} />
{/if}
