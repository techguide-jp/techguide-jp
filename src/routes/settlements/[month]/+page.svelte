<script lang="ts">
  import {
    submissionStatus,
    groupSubmissionTasks,
    getWorkSubmissionBlockingReasons,
  } from "$lib/submissionReadiness";
  import { todayJst } from "$lib/month";
  import { adminViewHref } from "$lib/adminViewHref";
  import { enhance } from "$app/forms";
  import { replaceState } from "$app/navigation";
  import type { SubmitFunction } from "$app/forms";
  import type { ActionData, PageProps } from "./$types";
  import ActionSubmit from "$lib/components/ActionSubmit.svelte";
  import CompletionRegistrationModal from "$lib/components/CompletionRegistrationModal.svelte";
  import SettlementApprovalModal from "$lib/components/SettlementApprovalModal.svelte";
  import ChangeRequestPreview from "$lib/components/ChangeRequestPreview.svelte";
  import {
    formatDate,
    formatDateTime,
    formatWorkMinutes,
    requestedWorkMinutes,
    formatIssueName,
    formatProjectName,
    formatYen,
  } from "$lib/format";
  import { addMonths, currentJstMonth, formatMonthLabel } from "$lib/month";
  import { workerPayoutAccountHref } from "$lib/workerProfileRoute";
  import {
    settlementAmountLabel,
    settlementSourceLabel,
  } from "$lib/settlementDisplay";

  let { data, form }: PageProps = $props();
  let pendingAction = $state<string | null>(null);
  let closedApprovalLogin = $state<string | null>(null);
  const snapshotByAssignee = $derived(
    new Map(
      data.snapshots.map((snapshot) => [snapshot.assigneeLogin, snapshot]),
    ),
  );
  const submissionByAssignee = $derived(
    new Map(
      data.submissions.map((submission) => [
        submission.assigneeLogin,
        submission,
      ]),
    ),
  );
  const payoutStatusByAssignee = $derived(
    new Map(data.payoutAccountStatuses.map((status) => [status.login, status])),
  );
  const paymentByAssignee = $derived(
    new Map(data.payments.map((payment) => [payment.assigneeLogin, payment])),
  );
  const noticeAssignees = $derived(new Set(data.noticeAssignees));

  const enhanceAction =
    (name: string, clearHashOnSuccess = false): SubmitFunction =>
    () => {
      pendingAction = name;
      return async ({ result, update }) => {
        await update();
        pendingAction = null;
        if (clearHashOnSuccess && result.type === "success") {
          closedApprovalLogin = name.replace(/^approve-/, "");
          replaceState(
            `${globalThis.location.pathname}${globalThis.location.search}`,
            {},
          );
        }
      };
    };

  const actionMessage = $derived((form as ActionData | undefined)?.message);
  const pendingRequests = $derived(
    data.requests.filter((request) => request.status === "pending"),
  );
  const formatProjectStatus = (status: string | null): string =>
    status === "In Progress" ? "作業中" : (status ?? "-");
  const formatUnsettledReason = (
    reason:
      | "open_in_progress"
      | "closed_not_done"
      | "completion_not_reported"
      | "settlement_month_unassigned"
      | "completion_waiting",
  ): string =>
    ({
      open_in_progress: "未close",
      closed_not_done: "Status未完了",
      completion_not_reported: "完了報告未提出",
      settlement_month_unassigned: "完了済み・管理者の精算月指定待ち",
      completion_waiting: "Issue完了待ち",
    })[reason];
  const currentMonth = $derived(currentJstMonth());
  const previousMonth = $derived(addMonths(data.month, -1));
  const nextMonth = $derived(addMonths(data.month, 1));
  const canGoNext = $derived(data.month < currentMonth);
</script>

<section id="settlement-top" class="page-heading">
  <div>
    <p class="eyebrow">settlement</p>
    <h1>{formatMonthLabel(data.month)} 月次一覧</h1>
  </div>
  <div class="flex flex-wrap items-center gap-3">
    <nav class="month-nav" aria-label="月移動">
      <a href={`/settlements/${previousMonth}`}>前月</a>
      <a href={`/settlements/${currentMonth}`}>今月</a>
      {#if canGoNext}
        <a href={`/settlements/${nextMonth}`}>翌月</a>
      {:else}
        <span>翌月</span>
      {/if}
    </nav>
    {#key data.month}
      {#if data.settlementRuleV2Enabled}
        <CompletionRegistrationModal
          mode="admin_confirmation"
          candidates={data.completionMonthCandidates}
          settlementRuleV2Enabled={data.settlementRuleV2Enabled}
          projectFetchError={data.projectFetchError}
        />
      {/if}
      <CompletionRegistrationModal
        candidates={data.completionBackfillCandidates}
        settlementRuleV2Enabled={data.settlementRuleV2Enabled}
        projectFetchError={data.projectFetchError}
      />
    {/key}
  </div>
</section>

{#if actionMessage}
  <p class="notice" role="status">{actionMessage}</p>
{/if}

{#if data.projectFetchError}
  <section class="panel alert">
    <h2>GitHub Projectを取得できません</h2>
    <p>{data.projectFetchError}</p>
    <p class="muted">
      Issue由来の報酬情報が取得できないため、月次承認はできません。
    </p>
  </section>
{/if}

{#if data.settlementCalculationError}<p class="notice" role="alert">
    {data.settlementCalculationError}
  </p>{/if}

<section class="panel">
  <h2>未処理の修正申請</h2>
  {#if pendingRequests.length === 0}
    <p class="muted">未処理の修正申請はありません。</p>
  {:else}
    <table>
      <thead>
        <tr>
          <th>担当者</th>
          <th>Project</th>
          <th>Issue</th>
          <th>種別</th>
          <th>申請日時（日本時間）</th>
          <th>希望時刻</th>
          <th>理由</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        {#each pendingRequests as request (request.id)}
          {@const minutes = requestedWorkMinutes(
            request.requestedStartedAt,
            request.requestedEndedAt,
          )}
          <tr>
            <td>{request.assigneeLogin}</td>
            <td>{formatProjectName(request.repository)}</td>
            <td>
              <a
                href={`https://github.com/${request.repository}/issues/${request.issueNumber}`}
                target="_blank"
                rel="noreferrer"
              >
                {formatIssueName(request.issueNumber, request.issueTitle)}
              </a>
            </td>
            <td
              >{{ add: "追加", edit: "修正", exclude: "除外" }[
                request.requestType
              ]}</td
            >
            <td>{formatDateTime(request.createdAt)}</td>
            <td
              >{formatDateTime(request.requestedStartedAt)} - {formatDateTime(
                request.requestedEndedAt,
              )}
              {#if minutes !== null}<strong class="request-duration"
                  >{formatWorkMinutes(minutes)}</strong
                >{/if}</td
            >
            <td>{request.reason}</td>
            <td class="review-actions">
              <a href={`#request-preview-${request.id}`}>承認後の金額を確認</a>
              <form
                method="POST"
                action="?/reviewRequest"
                use:enhance={enhanceAction(`approve-request-${request.id}`)}
              >
                <input type="hidden" name="requestId" value={request.id} />
                <input type="hidden" name="status" value="approved" />
                <ActionSubmit
                  actionName={`approve-request-${request.id}`}
                  {pendingAction}
                  label="承認"
                  pendingLabel="承認中..."
                  variant="secondary"
                />
              </form>
              <form
                method="POST"
                action="?/reviewRequest"
                use:enhance={enhanceAction(`reject-request-${request.id}`)}
              >
                <input type="hidden" name="requestId" value={request.id} />
                <input type="hidden" name="status" value="rejected" />
                <ActionSubmit
                  actionName={`reject-request-${request.id}`}
                  {pendingAction}
                  label="却下"
                  pendingLabel="却下中..."
                  variant="danger"
                />
              </form>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</section>

{#if pendingRequests.length > 0}
  <section class="panel" aria-labelledby="change-preview-heading">
    <h2 id="change-preview-heading">修正申請の承認前プレビュー</h2>
    <p class="muted">
      各申請を1件だけ承認した場合の見込みです。他の未処理申請は反映していません。表示だけでは申請の承認や精算の確定は行われません。
    </p>
    <div class="request-previews">
      {#each data.changeRequestPreviews as preview (preview.requestId)}
        {@const request = pendingRequests.find(
          (request) => request.id === preview.requestId,
        )}
        {#if request}
          <article
            id={`request-preview-${request.id}`}
            class="request-preview"
            aria-label={`${request.assigneeLogin} #${request.issueNumber} ${request.reason}の見込み`}
          >
            <h3>
              {request.assigneeLogin} · {formatIssueName(
                request.issueNumber,
                request.issueTitle,
              )}
            </h3>
            <p>
              {request.reason}
              <small class="muted"
                >（{formatDateTime(request.createdAt)}申請）</small
              >
            </p>
            <ChangeRequestPreview {preview} />
          </article>
        {/if}
      {/each}
    </div>
  </section>
{/if}

<section class="panel">
  <h2>通常支払い</h2>
  {#if pendingRequests.length > 0}
    <p class="muted">
      現在の金額です。未処理の修正申請は含まれていません。承認した場合の金額は上のプレビューで確認できます。
    </p>
  {/if}
  <table class="adaptive-table month-table">
    <thead>
      <tr>
        <th>担当者</th>
        <th>固定</th>
        <th>時間報酬</th>
        <th>税抜</th>
        <th>税込</th>
        <th>振込先</th>
        <th>支払い予定日</th>
        <th>支払い状態</th>
        <th>承認状態</th>
        <th>操作</th>
      </tr>
    </thead>
    <tbody>
      {#each data.summaries as summary (summary.assigneeLogin)}
        {@const snapshot = snapshotByAssignee.get(summary.assigneeLogin)}
        {@const submission = submissionByAssignee.get(summary.assigneeLogin)}
        {@const payoutStatus = payoutStatusByAssignee.get(
          summary.assigneeLogin,
        )}
        {@const payment = paymentByAssignee.get(summary.assigneeLogin)}
        {@const readiness = submissionStatus(summary, submission, !!snapshot)}
        {@const noticeAvailable = noticeAssignees.has(summary.assigneeLogin)}
        <tr>
          <td data-label="担当者">
            <a
              href={adminViewHref(
                `/settlements/${data.month}/${summary.assigneeLogin}`,
              )}>{summary.assigneeLogin}</a
            >
            {#if settlementSourceLabel(summary)}
              <small class="muted">{settlementSourceLabel(summary)}</small>
            {/if}
          </td>
          <td data-label="固定"
            >{settlementAmountLabel(summary, "fixedRewardYen")}</td
          >
          <td data-label="時間報酬"
            >{settlementAmountLabel(summary, "timedRewardYen")}
            {#if summary.lines.some((line) => line.timedRewardCalculation && line.timedRewardCalculation.uncappedYen > line.timedRewardYen)}
              <small>上限適用後の金額で精算</small>
              <a
                href={adminViewHref(
                  `/settlements/${data.month}/${summary.assigneeLogin}`,
                )}>計算内訳を確認</a
              >
            {/if}
          </td>
          <td data-label="税抜"
            >{settlementAmountLabel(summary, "taxExcludedYen")}</td
          >
          <td data-label="税込"
            >{settlementAmountLabel(summary, "taxIncludedYen")}</td
          >
          <td data-label="振込先">
            {#if payoutStatus?.registered}
              <span class="status-stack">
                <strong class="ok">登録済み</strong>
                {#if payoutStatus.updatedAt}
                  <small>{formatDateTime(payoutStatus.updatedAt)}</small>
                {/if}
              </span>
            {:else}
              <span class="bad">未登録</span>
            {/if}
            <div>
              <a
                href={adminViewHref(
                  workerPayoutAccountHref(summary.assigneeLogin),
                )}>振込先を確認</a
              >
            </div>
          </td>
          <td data-label="支払い予定日">
            {#if payment && snapshot}
              {formatDate(payment.scheduledDate)}
              {#if payment.scheduledDateIsDefault}
                <small class="muted">（既定）</small>
              {/if}
            {:else}
              -
            {/if}
          </td>
          <td data-label="支払い状態">
            {#if payment?.status === "paid"}
              <span class="status-stack">
                <strong class="ok">支払い済み</strong>
                {#if payment.paidOn}
                  <small>{formatDate(payment.paidOn)}</small>
                {/if}
              </span>
            {:else if snapshot}
              <span class="muted">未処理</span>
            {:else}
              <span class="muted">-</span>
            {/if}
          </td>
          <td data-label="承認状態">
            {#if data.projectFetchError}
              <span class="muted"
                >{snapshot
                  ? "承認済み・最新状態は確認できません"
                  : submission
                    ? "申請済み・最新状態は確認できません"
                    : "確認できません"}</span
              >
            {:else if readiness === "waiting"}
              <a
                class="bad"
                href={adminViewHref(
                  `/settlements/${data.month}/${summary.assigneeLogin}`,
                )}
                >{groupSubmissionTasks(
                  getWorkSubmissionBlockingReasons(summary),
                ).settlementSettings.length
                  ? "精算設定を確認"
                  : "修正申請を確認"}</a
              >
            {:else if readiness === "in_progress"}<span class="muted"
                >計測終了待ち</span
              >
            {:else if !summary.approvalRequired}
              <span class="muted">精算対象なし</span>
            {:else if snapshot && data.settlementRuleV2Enabled}
              <span class="status-stack">
                <strong class="ok">承認済み・固定</strong>
                <small
                  >{formatDateTime(snapshot.approvedAt)} / {snapshot.approvedBy}</small
                >
                {#if snapshot.hasChanges}
                  <small class="bad">現在表示との差分あり</small>
                {/if}
              </span>
            {:else if snapshot && !snapshot.hasChanges}
              <span class="status-stack">
                <strong class="ok">承認済み</strong>
                <small
                  >{formatDateTime(snapshot.approvedAt)} / {snapshot.approvedBy}</small
                >
              </span>
            {:else if !submission}
              <span class="bad">未申請</span>
            {:else if submission.hasChanges}
              <span class="status-stack">
                <strong class="bad">申請後変更あり</strong>
                <small
                  >{formatDateTime(submission.submittedAt)} / {submission.submittedBy}</small
                >
              </span>
            {:else if submission.blockingReasons.length}
              <span class="status-stack">
                <strong class="bad">申請済み・要確認</strong>
                <small
                  >{formatDateTime(submission.submittedAt)} / {submission.submittedBy}</small
                >
              </span>
            {:else if snapshot}
              <span class="status-stack">
                {#if summary.blockingReasons.length}
                  <strong class="bad">承認済み・要確認</strong>
                {:else}
                  <strong class="bad">承認後変更あり</strong>
                {/if}
                <small
                  >{formatDateTime(snapshot.approvedAt)} / {snapshot.approvedBy}</small
                >
              </span>
            {:else if summary.blockingReasons.length}
              <span class="bad">要確認 {summary.blockingReasons.length}</span>
            {:else}
              <span class="ok">承認可能</span>
            {/if}
          </td>
          <td data-label="">
            <div class="table-actions">
              {#if noticeAvailable}
                <a
                  class="button secondary"
                  href={adminViewHref(
                    `/settlements/${data.month}/${summary.assigneeLogin}/notice`,
                  )}
                >
                  通知書を見る
                </a>
              {/if}
              {#if data.projectFetchError}
                <button class="button primary" type="button" disabled
                  >承認</button
                >
              {:else if !summary.approvalRequired}
                {#if !noticeAvailable}<span class="muted">-</span>{/if}
              {:else if snapshot && data.settlementRuleV2Enabled}
                {#if !noticeAvailable}<span class="muted">固定済み</span>{/if}
              {:else if snapshot && !snapshot.hasChanges}
                {#if !noticeAvailable}<span class="muted">-</span>{/if}
              {:else if !submission || submission.hasChanges || submission.blockingReasons.length}
                <button class="button primary" type="button" disabled
                  >{snapshot ? "再承認" : "承認"}</button
                >
              {:else if summary.blockingReasons.length > 0}
                <button class="button primary" type="button" disabled
                  >{snapshot ? "再承認" : "承認"}</button
                >
              {:else}
                <a
                  class={`button ${snapshot ? "secondary" : "primary"}`}
                  href={`#approve-${summary.assigneeLogin}`}
                  data-sveltekit-reload
                  onclick={() => (closedApprovalLogin = null)}
                >
                  {snapshot ? "再承認" : "承認"}
                </a>
              {/if}
            </div>
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</section>

{#if data.settlementRuleV2Enabled}
  <section class="panel">
    <h2>追加支払い</h2>
    {#if data.supplementalPayments.length === 0}
      <p class="muted">この帰属月の追加支払いはありません。</p>
    {:else}
      <table class="adaptive-table supplemental-table">
        <thead>
          <tr>
            <th>成果の帰属月</th>
            <th>担当者</th>
            <th>Issue</th>
            <th>税抜</th>
            <th>税込</th>
            <th>支払い予定日</th>
            <th>状態</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {#each data.supplementalPayments as entry (entry.payment.id)}
            <tr>
              <td data-label="帰属月"
                >{formatMonthLabel(entry.payment.month)}</td
              >
              <td data-label="担当者">{entry.payment.assigneeLogin}</td>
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
              <td data-label="税抜"
                >{formatYen(entry.payment.taxExcludedYen)}</td
              >
              <td data-label="税込"
                >{formatYen(entry.payment.taxIncludedYen)}</td
              >
              <td data-label="支払い予定日">
                {entry.payment.scheduledDate
                  ? formatDate(entry.payment.scheduledDate)
                  : "未設定"}
              </td>
              <td data-label="状態">
                {#if entry.payment.status === "paid"}
                  <strong class="ok">支払い済み</strong>
                  <small>{formatDate(entry.payment.paidOn)}</small>
                {:else if entry.payment.scheduledDate}
                  <span>支払い予定</span>
                {:else}
                  <strong class="bad">支払予定日未設定</strong>
                {/if}
              </td>
              <td data-label="">
                <div class="table-actions">
                  {#if entry.payment.scheduledDate}
                    <a
                      class="button secondary"
                      href={adminViewHref(
                        `/settlements/${entry.payment.month}/${entry.payment.assigneeLogin}/notice?supplemental=${entry.payment.id}`,
                      )}>通知書を見る</a
                    >
                  {/if}
                  {#if !entry.payment.scheduledDate}
                    <form
                      method="POST"
                      action="?/scheduleSupplemental"
                      use:enhance={enhanceAction(
                        `schedule-supplemental-${entry.payment.id}`,
                      )}
                    >
                      <input
                        type="hidden"
                        name="supplementalPaymentId"
                        value={entry.payment.id}
                      />
                      <input
                        type="date"
                        name="scheduledDate"
                        required
                        aria-label="支払い予定日"
                      />
                      <ActionSubmit
                        actionName={`schedule-supplemental-${entry.payment.id}`}
                        {pendingAction}
                        label="予定日を確定"
                        pendingLabel="確定中..."
                        variant="secondary"
                      />
                    </form>
                  {:else if entry.payment.status === "unpaid"}
                    <form
                      method="POST"
                      action="?/markSupplementalPaid"
                      use:enhance={enhanceAction(
                        `pay-supplemental-${entry.payment.id}`,
                      )}
                    >
                      <input
                        type="hidden"
                        name="supplementalPaymentId"
                        value={entry.payment.id}
                      />
                      <input
                        type="date"
                        name="paidOn"
                        max={todayJst()}
                        required
                        aria-label="支払日"
                      />
                      <ActionSubmit
                        actionName={`pay-supplemental-${entry.payment.id}`}
                        {pendingAction}
                        label="支払い済みにする"
                        pendingLabel="更新中..."
                      />
                    </form>
                  {:else}
                    <form
                      method="POST"
                      action="?/revertSupplemental"
                      use:enhance={enhanceAction(
                        `revert-supplemental-${entry.payment.id}`,
                      )}
                    >
                      <input
                        type="hidden"
                        name="version"
                        value={entry.payment.updatedAt.toISOString()}
                      />
                      <input
                        type="hidden"
                        name="supplementalPaymentId"
                        value={entry.payment.id}
                      />
                      <ActionSubmit
                        actionName={`revert-supplemental-${entry.payment.id}`}
                        {pendingAction}
                        label="支払い済みを取り消す"
                        pendingLabel="取消中..."
                        variant="danger"
                      />
                    </form>
                  {/if}
                </div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </section>
{/if}

{#each data.summaries as summary (summary.assigneeLogin)}
  {#if summary.approvalRequired && !data.projectFetchError}
    {@const snapshot = snapshotByAssignee.get(summary.assigneeLogin)}
    {@const submission = submissionByAssignee.get(summary.assigneeLogin)}
    {@const payment = paymentByAssignee.get(summary.assigneeLogin)}
    {#if !(snapshot && data.settlementRuleV2Enabled)}
      <SettlementApprovalModal
        month={data.month}
        {summary}
        {snapshot}
        {submission}
        {payment}
        forceClosed={closedApprovalLogin === summary.assigneeLogin}
        {pendingAction}
        {enhanceAction}
        {formatProjectStatus}
        {formatUnsettledReason}
      />
    {/if}
  {/if}
{/each}

<style>
  th {
    white-space: nowrap;
  }
  .request-previews {
    display: grid;
    gap: 1rem;
  }
  .request-preview {
    border: 1px solid #dce3ed;
    border-radius: 0.75rem;
    padding: 1rem;
    scroll-margin-top: 1rem;
    overflow-wrap: anywhere;
  }
  .request-preview h3 {
    margin-top: 0;
    font-size: 1rem;
  }
  .request-duration {
    display: block;
    white-space: nowrap;
  }
</style>
