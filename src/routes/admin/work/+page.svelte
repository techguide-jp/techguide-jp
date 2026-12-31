<script lang="ts">
  import { missingRewardTerms } from "$lib/rewardReadiness";
  import { adminViewHref } from "$lib/adminViewHref";
  import type { PageProps } from "./$types";
  import CopyLoginButton from "$lib/components/CopyLoginButton.svelte";
  import CopyIssueRequestButton from "$lib/components/CopyIssueRequestButton.svelte";
  import { workIssueHref } from "$lib/workIssueRoute";
  import {
    formatDateTime,
    formatIssueName,
    formatProjectName,
  } from "$lib/format";

  type Request = PageProps["data"]["pendingRequests"][number];
  type IssueSummary = PageProps["data"]["issueSummary"];
  type CountBreakdown = IssueSummary["byStatus"][number];

  let { data }: PageProps = $props();

  const pendingRequestLogins = $derived(
    new Set(data.pendingRequests.map((request) => request.assigneeLogin)),
  );
  const standbyWorkers = $derived(
    data.workers.filter(
      (worker) =>
        worker.openSessions.length === 0 &&
        worker.issueSummary.total === 0 &&
        !pendingRequestLogins.has(worker.login),
    ),
  );

  const requestHref = (request: Request): string =>
    `https://github.com/${request.repository}/issues/${request.issueNumber}`;
  const requestTypeLabel = (type: Request["requestType"]): string =>
    ({ add: "追加", edit: "修正", exclude: "除外" })[type];
  const countLabel = (count: number): string => `${count.toLocaleString()}件`;
  const topBreakdowns = (
    breakdowns: CountBreakdown[],
    limit = 4,
  ): CountBreakdown[] => breakdowns.slice(0, limit);
  const remainingCount = (breakdowns: CountBreakdown[], limit = 4): number =>
    breakdowns.slice(limit).reduce((total, entry) => total + entry.count, 0);
  const statusTone = (label: string): string => {
    const normalized = label.toLowerCase();
    if (label === "未担当") return "unassigned";
    if (label.includes("未設定")) return "muted";
    if (normalized.includes("todo")) return "todo";
    if (normalized.includes("open")) return "open";
    if (normalized.includes("done") || normalized.includes("closed")) {
      return "done";
    }
    if (
      normalized.includes("progress") ||
      normalized.includes("doing") ||
      label.includes("稼働")
    ) {
      return "active";
    }
    return "neutral";
  };
  const repositoryTone = (label: string): string => {
    const tones = [
      "project-teal",
      "project-blue",
      "project-violet",
      "project-amber",
      "project-rose",
    ];
    const index = [...label].reduce(
      (total, char) => total + char.charCodeAt(0),
      0,
    );
    return tones[index % tones.length];
  };
  const assigneeTone = (label: string): string =>
    label === "未担当" ? "unassigned" : "assignee";
</script>

<section class="page-heading admin-work-heading">
  <div>
    <p class="eyebrow">admin work</p>
    <h1>稼働確認</h1>
  </div>
</section>

{#if data.projectFetchError}
  <section class="panel alert">
    <h2>GitHub Projectを取得できません</h2>
    <p>{data.projectFetchError}</p>
  </section>
{/if}

<nav class="panel attention" aria-label="確認が必要な項目">
  <a href="#requests-review"
    >修正申請 <strong>{data.pendingRequests.length}件</strong></a
  >
  <a href="/admin/project-health"
    >報酬設定の不足 <strong
      >{data.projectFetchError
        ? "取得不可"
        : countLabel(
            data.requestIssues.filter(
              (issue) => missingRewardTerms(issue).length,
            ).length,
          )}</strong
    ></a
  >
  <a href="#completion-review"
    >完了確認待ち <strong>{data.waiting.length}件</strong></a
  >
  <a href="#request-issues-heading">案件を依頼</a>
  <a href="/admin/workers">参加希望を見る</a>
</nav>
<section class="panel admin-work-section admin-overview-panel">
  <h2>Issue集計</h2>
  <div class="health-grid admin-metric-grid">
    <div class="health-card admin-metric-card" data-tone="total">
      <span>Project内Issue</span>
      <strong>{countLabel(data.issueSummary.total)}</strong>
    </div>
    <div class="health-card admin-metric-card" data-tone="open">
      <span>OPEN</span>
      <strong>{countLabel(data.issueSummary.open)}</strong>
    </div>
    <div class="health-card admin-metric-card" data-tone="todo">
      <span>未着手Todo</span>
      <strong>{countLabel(data.notStartedIssueSummary.total)}</strong>
    </div>
    <div class="health-card admin-metric-card" data-tone="unassigned">
      <span>未担当</span>
      <strong>{countLabel(data.unassignedIssueSummary.total)}</strong>
    </div>
    <div class="health-card admin-metric-card" data-tone="standby">
      <span>登録済み・未割り当て</span>
      <strong>{countLabel(standbyWorkers.length)}</strong>
    </div>
  </div>
</section>

<section class="panel admin-work-section" data-tone="active">
  <h2>稼働中</h2>
  {#if data.activeWorkers.length === 0}
    <p class="muted">現在稼働中の作業者はいません。</p>
  {:else}
    <div class="worker-card-grid">
      {#each data.activeWorkers as worker (worker.login)}
        <article class="worker-card active-worker-card">
          <div class="worker-card-heading">
            <div>
              <h3>
                <a href={adminViewHref(`/workers/${worker.login}`)}
                  >{worker.displayName}</a
                >
              </h3>
              <p class="muted">{worker.login}</p>
            </div>
            <CopyLoginButton login={worker.login} />
          </div>
          <div class="chip-list" aria-label={`${worker.displayName}のスキル`}>
            {#each worker.skills as skill (skill)}
              <span class="chip">{skill}</span>
            {/each}
          </div>
          <div class="session-list">
            {#each worker.openSessions as session (session.id)}
              <div class="session-row compact-row">
                <div class="session-issue">
                  <span>
                    <small>Project</small>
                    <strong>{formatProjectName(session.repository)}</strong>
                  </span>
                  <span>
                    <small>Issue</small>
                    <a
                      href={`https://github.com/${session.repository}/issues/${session.issueNumber}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {formatIssueName(session.issueNumber, session.issueTitle)}
                    </a>
                  </span>
                  <small>開始 {formatDateTime(session.startedAt)}</small>
                </div>
              </div>
            {/each}
          </div>
        </article>
      {/each}
    </div>
  {/if}
</section>

<section class="panel admin-work-section" data-tone="standby">
  <h2>登録済み・未割り当て</h2>
  {#if standbyWorkers.length === 0}
    <p class="muted">登録済みで未割り当ての作業者はいません。</p>
  {:else}
    <div class="worker-card-grid">
      {#each standbyWorkers as worker (worker.login)}
        <article class="worker-card standby-worker-card">
          <div class="worker-card-heading">
            <div>
              <h3>
                <a href={adminViewHref(`/workers/${worker.login}`)}
                  >{worker.displayName}</a
                >
              </h3>
              <code>{worker.login}</code>
            </div>
            <CopyLoginButton login={worker.login} />
          </div>
          <div class="summary-chip-list">
            <span class="summary-chip" data-tone="muted">稼働中: 0件</span>
            <span class="summary-chip" data-tone="muted">担当Issue: 0件</span>
          </div>
          <div class="summary-group">
            <span class="summary-label">Skills</span>
            {#if worker.skills.length}
              <div class="chip-list">
                {#each worker.skills as skill (skill)}
                  <span class="chip">{skill}</span>
                {/each}
              </div>
            {:else}
              <span class="muted">未登録</span>
            {/if}
          </div>
          {#if worker.availabilityNote || worker.selfAssignmentNote}
            <div class="summary-group">
              <span class="summary-label">以前の稼働・仕事の希望</span>
              {#if worker.availabilityNote}
                <p class="summary-text">{worker.availabilityNote}</p>
              {/if}
              {#if worker.selfAssignmentNote}
                <p class="summary-text">{worker.selfAssignmentNote}</p>
              {/if}
            </div>
          {/if}
        </article>
      {/each}
    </div>
  {/if}
</section>

<section class="panel admin-work-section" data-tone="workers">
  <h2>作業者別集計</h2>
  {#if data.workers.length === 0}
    <p class="muted">表示できる作業者はいません。</p>
  {:else}
    <div class="worker-card-grid">
      {#each data.workers as worker (worker.login)}
        <article
          class={`worker-card worker-summary-card ${worker.openSessions.length ? "worker-card-active" : ""}`}
        >
          <div class="worker-card-heading">
            <div>
              <h3>
                <a href={adminViewHref(`/workers/${worker.login}`)}
                  >{worker.displayName}</a
                >
              </h3>
              <code>{worker.login}</code>
            </div>
            <CopyLoginButton login={worker.login} />
          </div>
          <div class="worker-summary-metrics">
            <div data-tone={worker.openSessions.length ? "active" : "idle"}>
              <span>稼働中</span>
              <strong>{countLabel(worker.openSessions.length)}</strong>
            </div>
            <div data-tone="total">
              <span>担当Issue</span>
              <strong>{countLabel(worker.issueSummary.total)}</strong>
            </div>
            <div data-tone="open">
              <span>OPEN</span>
              <strong>{countLabel(worker.issueSummary.open)}</strong>
            </div>
            <div data-tone="todo">
              <span>Todo</span>
              <strong>{countLabel(worker.issueSummary.todo)}</strong>
            </div>
          </div>
          <div class="summary-group">
            <span class="summary-label">Skills</span>
            {#if worker.skills.length}
              <div class="chip-list">
                {#each worker.skills as skill (skill)}
                  <span class="chip">{skill}</span>
                {/each}
              </div>
            {:else}
              <span class="muted">未登録</span>
            {/if}
          </div>
          <div class="summary-group">
            <span class="summary-label">Status</span>
            <div class="summary-chip-list">
              {#each topBreakdowns(worker.issueSummary.byStatus) as entry (entry.label)}
                <span class="summary-chip" data-tone={statusTone(entry.label)}
                  >{entry.label}: {countLabel(entry.count)}</span
                >
              {/each}
              {#if remainingCount(worker.issueSummary.byStatus)}
                <span class="summary-chip muted-chip"
                  >他 {countLabel(
                    remainingCount(worker.issueSummary.byStatus),
                  )}</span
                >
              {/if}
            </div>
          </div>
          <div class="summary-group">
            <span class="summary-label">Project</span>
            <div class="summary-chip-list">
              {#each topBreakdowns(worker.issueSummary.byRepository, 3) as entry (entry.label)}
                <span
                  class="summary-chip"
                  data-tone={repositoryTone(entry.label)}
                  >{formatProjectName(entry.label)}: {countLabel(
                    entry.count,
                  )}</span
                >
              {/each}
              {#if remainingCount(worker.issueSummary.byRepository, 3)}
                <span class="summary-chip muted-chip"
                  >他 {countLabel(
                    remainingCount(worker.issueSummary.byRepository, 3),
                  )}</span
                >
              {/if}
            </div>
          </div>
        </article>
      {/each}
    </div>
  {/if}
</section>

<section
  class="panel admin-work-section"
  aria-labelledby="request-issues-heading"
>
  <h2 id="request-issues-heading">案件の依頼URL</h2>
  <p class="muted">
    GitHubで担当者・報酬・依頼内容を設定し、依頼文とURLをコピーしてチャットで送れます。
  </p>
  {#if data.projectFetchError}<p class="alert">
      案件一覧を取得できませんでした。時間をおいて再読み込みしてください。
    </p>
  {:else if data.requestIssues.length === 0}<p class="muted">
      依頼できる未完了Issueはありません。
    </p>
  {:else}<div class="table-wrap">
      <table class="adaptive-table request-table">
        <thead
          ><tr
            ><th>Project / 案件</th><th>担当者</th><th>Status</th><th>依頼</th
            ></tr
          ></thead
        ><tbody>
          {#each data.requestIssues as issue (`${issue.repository}#${issue.number}`)}<tr
            >
              <td data-label="案件"
                ><small>{formatProjectName(issue.repository)}</small><a
                  href={adminViewHref(
                    workIssueHref(issue.repository, issue.number),
                  )}>{formatIssueName(issue.number, issue.title)}</a
                ></td
              >
              <td data-label="担当者"
                >{issue.assignees.join("、") || "未設定"}</td
              ><td data-label="進捗">{issue.status ?? "未設定"}</td><td
                data-label=""
                >{#if missingRewardTerms(issue).length}<a
                    class="bad"
                    href={issue.url}
                    target="_blank"
                    rel="noreferrer"
                    >{missingRewardTerms(issue).join("・")}を設定 ↗</a
                  >{:else if issue.assignees.length}<CopyIssueRequestButton
                    repository={issue.repository}
                    number={issue.number}
                    title={issue.title}
                  />{:else}<a href={issue.url} target="_blank" rel="noreferrer"
                    >GitHubで担当者を設定 ↗</a
                  >{/if}</td
              >
            </tr>{/each}
        </tbody>
      </table>
    </div>{/if}
</section>

<section class="panel admin-work-section" data-tone="todo">
  <h2>未着手Issue</h2>
  {#if data.notStartedIssueSummary.total === 0}
    <p class="muted">未着手のTodo Issueはありません。</p>
  {:else}
    <div class="issue-summary-block" data-tone="todo">
      <strong>{countLabel(data.notStartedIssueSummary.total)}</strong>
      <div class="summary-group">
        <span class="summary-label">Project</span>
        <div class="summary-chip-list">
          {#each topBreakdowns(data.notStartedIssueSummary.byRepository) as entry (entry.label)}
            <span class="summary-chip" data-tone={repositoryTone(entry.label)}
              >{formatProjectName(entry.label)}: {countLabel(entry.count)}</span
            >
          {/each}
          {#if remainingCount(data.notStartedIssueSummary.byRepository)}
            <span class="summary-chip muted-chip"
              >他 {countLabel(
                remainingCount(data.notStartedIssueSummary.byRepository),
              )}</span
            >
          {/if}
        </div>
      </div>
      <div class="summary-group">
        <span class="summary-label">Assignee</span>
        <div class="summary-chip-list">
          {#each topBreakdowns(data.notStartedIssueSummary.byAssignee) as entry (entry.label)}
            <span class="summary-chip" data-tone={assigneeTone(entry.label)}
              >{entry.label}: {countLabel(entry.count)}</span
            >
          {/each}
          {#if remainingCount(data.notStartedIssueSummary.byAssignee)}
            <span class="summary-chip muted-chip"
              >他 {countLabel(
                remainingCount(data.notStartedIssueSummary.byAssignee),
              )}</span
            >
          {/if}
        </div>
      </div>
    </div>
  {/if}
</section>

<section class="panel admin-work-section" data-tone="unassigned">
  <h2>未担当Issue</h2>
  {#if data.unassignedIssueSummary.total === 0}
    <p class="muted">未担当のIssueはありません。</p>
  {:else}
    <div class="issue-summary-block" data-tone="unassigned">
      <strong>{countLabel(data.unassignedIssueSummary.total)}</strong>
      <div class="summary-group">
        <span class="summary-label">Status</span>
        <div class="summary-chip-list">
          {#each topBreakdowns(data.unassignedIssueSummary.byStatus) as entry (entry.label)}
            <span class="summary-chip" data-tone={statusTone(entry.label)}
              >{entry.label}: {countLabel(entry.count)}</span
            >
          {/each}
          {#if remainingCount(data.unassignedIssueSummary.byStatus)}
            <span class="summary-chip muted-chip"
              >他 {countLabel(
                remainingCount(data.unassignedIssueSummary.byStatus),
              )}</span
            >
          {/if}
        </div>
      </div>
      <div class="summary-group">
        <span class="summary-label">Project</span>
        <div class="summary-chip-list">
          {#each topBreakdowns(data.unassignedIssueSummary.byRepository) as entry (entry.label)}
            <span class="summary-chip" data-tone={repositoryTone(entry.label)}
              >{formatProjectName(entry.label)}: {countLabel(entry.count)}</span
            >
          {/each}
          {#if remainingCount(data.unassignedIssueSummary.byRepository)}
            <span class="summary-chip muted-chip"
              >他 {countLabel(
                remainingCount(data.unassignedIssueSummary.byRepository),
              )}</span
            >
          {/if}
        </div>
      </div>
    </div>
  {/if}
</section>

<section class="panel admin-work-section" data-tone="requests">
  <h2 id="requests-review">未処理の修正申請</h2>
  {#if data.pendingRequests.length === 0}
    <p class="muted">未処理の修正申請はありません。</p>
  {:else}
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>作業者</th>
            <th>Issue</th>
            <th>種別</th>
            <th>希望時刻</th>
            <th>理由</th>
          </tr>
        </thead>
        <tbody>
          {#each data.pendingRequests as request (request.id)}
            <tr>
              <td>
                <a href={adminViewHref(`/workers/${request.assigneeLogin}`)}
                  >{request.assigneeLogin}</a
                >
              </td>
              <td>
                <a href={requestHref(request)} target="_blank" rel="noreferrer">
                  {formatProjectName(request.repository)} / {formatIssueName(
                    request.issueNumber,
                    request.issueTitle,
                  )}
                </a>
              </td>
              <td>
                <span
                  class="request-type-badge"
                  data-type={request.requestType}
                >
                  {requestTypeLabel(request.requestType)}
                </span>
              </td>
              <td>
                {formatDateTime(request.requestedStartedAt)} - {formatDateTime(
                  request.requestedEndedAt,
                )}
              </td>
              <td>{request.reason}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

<section class="panel" id="completion-review">
  <h2>完了確認待ち</h2>
  {#each data.waiting as entry (entry.id)}
    <p>
      {entry.assigneeLogin}
      <a href={entry.issueUrl} target="_blank" rel="noreferrer"
        >{formatIssueName(entry.issueNumber, entry.issueTitle)} ↗</a
      >
    </p>
  {:else}<p class="muted">確認待ちの完了報告はありません。</p>{/each}
</section>

<style>
  .attention {
    display: flex;
    gap: 0.75rem 1.5rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .attention a {
    display: inline-flex;
    gap: 0.5rem;
    align-items: center;
    min-height: 2.5rem;
  }
  .attention strong {
    font-variant-numeric: tabular-nums;
  }
</style>
