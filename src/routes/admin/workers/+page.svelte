<script lang="ts">
  import { onMount } from "svelte";
  import { adminViewHref } from "$lib/adminViewHref";
  import type { PageProps } from "./$types";
  import { formatDateTime, formatDate } from "$lib/format";
  import { formatMonthLabel, addMonths, todayJst } from "$lib/month";
  import { partnerInterestOptions } from "$lib/workerPreferences";
  import { stages } from "$lib/collaboration";
  import CollaborationDialog from "$lib/components/CollaborationDialog.svelte";
  let { data }: PageProps = $props();
  type Worker = (typeof data.workers)[number];
  let editor = $state<{
    worker: Worker;
    record?: Worker["records"][number];
  } | null>(null);
  let saved = $state("");
  let ready = $state(false);
  onMount(() => {
    ready = true;
  });
  let search = $state("");
  let choice = $state("");
  let response = $state("");
  let partner = $state("");
  let progress = $state("");
  const options = $derived([
    ...new Map(
      data.workers.flatMap((w) => w.choices).map((c) => [c.key, c]),
    ).values(),
  ]);
  const visible = $derived(
    data.workers.filter(
      (w) =>
        (!search.trim() ||
          [w.displayName, w.login, w.slackMemberId, ...w.skills]
            .join(" ")
            .toLowerCase()
            .includes(search.trim().toLowerCase())) &&
        (!response || w.answered === (response === "yes")) &&
        (!choice || w.choices.some((c) => c.key === choice)) &&
        (!partner || w.partner === partner) &&
        (!progress ||
          (progress === "none"
            ? !w.records.length
            : w.records.some((rec) =>
                progress === "due"
                  ? rec.followUpOn && rec.followUpOn <= todayJst()
                  : rec.stage === progress,
              ))),
    ),
  );
  const clear = () => {
    search = "";
    response = "";
    choice = "";
    partner = "";
    progress = "";
    saved = "";
  };
  const stats = $derived(data.stats);
</script>

<section class="page-heading admin-work-heading">
  <div>
    <h1>登録者一覧</h1>
    <p class="muted">登録者 {data.workers.length}名の希望と相談状況</p>
  </div>
  <nav class="month-nav" aria-label="配信月">
    <a href={`?month=${addMonths(data.month, -1)}`} onclick={clear}>前月</a>
    <strong>{formatMonthLabel(data.month)}配信分</strong>
    {#if data.month < data.latest}<a
        href={`?month=${addMonths(data.month, 1)}`}
        onclick={clear}>翌月</a
      ><a href="/admin/workers" onclick={clear}>最新</a>{/if}
  </nav>
</section>
<section class="panel overview" aria-label="選択月の参加状況">
  <dl>
    {#each [["回答済み", stats.answered], ["相談した人", stats.contacted], ["依頼に合意", stats.agreed], ["作業完了", stats.completed]] as item (item[0])}
      <div>
        <dt>{item[0]}</dt>
        <dd>{item[1]}<small>人</small></dd>
      </div>
    {/each}
    <div>
      <dt>解決した課題</dt>
      <dd>{stats.resolved}<small>件</small></dd>
    </div>
  </dl>
  <details>
    <summary>継続と運営の確認時間を見る</summary>
    <p>
      作業完了 {stats.completed}人のうち、選択月までに2件以上完了した人は {stats.repeated}人。準備・説明・確認は
      {stats.minutes === null
        ? "未記録"
        : stats.minutes + "分"}（{stats.records}件中 {stats.timeEntries}件を記録）。
    </p>
    <p>
      人数は配信月にひもづく記録を重複を除いて集計しています。課題は解決日で集計し、{data.month.slice(
        0,
        4,
      )}年は {stats.yearResolved}件です。
    </p>
  </details>
</section>
<section class="panel directory">
  <h2>一緒に取り組めそうな人を探す</h2>
  <fieldset class="filters" disabled={!ready} aria-label="登録者の絞り込み">
    <label
      >名前・ID・スキル<input
        type="search"
        bind:value={search}
        placeholder="キーワード"
      /></label
    >
    <label
      >回答状況<select bind:value={response}
        ><option value="">すべて</option><option value="yes">回答済み</option
        ><option value="no">未回答</option></select
      ></label
    >
    <label
      >興味・選択した回答<select bind:value={choice}
        ><option value="">すべて</option
        >{#each options as item (item.key)}<option value={item.key}
            >{item.option}（{item.question}）</option
          >{/each}</select
      ></label
    >
    <label
      >相談状況<select bind:value={progress}
        ><option value="">すべて</option><option value="none">未相談</option
        ><option value="due">連絡日が今日以前</option
        >{#each Object.entries(stages) as [key, label] (key)}<option value={key}
            >{label}</option
          >{/each}</select
      ></label
    >
    <label
      >他社案件（フルタイム）<select bind:value={partner}
        ><option value="">すべて</option
        >{#each partnerInterestOptions as opt (opt.value)}<option
            value={opt.value}>{opt.label}</option
          >{/each}</select
      ></label
    >
  </fieldset>
  <div class="results">
    <p aria-live="polite">{visible.length}名を表示</p>
    <button type="button" onclick={clear}>絞り込みを解除</button>
  </div>
  {#if saved}<p class="notice" role="status">
      {saved} さんの相談記録を保存しました。
    </p>{/if}
  {#if !data.workers.length}<p class="muted">登録者はいません。</p>
  {:else if !visible.length}<p class="muted">
      条件に合う登録者はいません。絞り込みを解除してご確認ください。
    </p>
  {:else}
    <table class="adaptive-table directory-table">
      <thead
        ><tr
          ><th scope="col">登録者</th><th scope="col">スキル・連絡先</th><th
            scope="col">選択月の回答</th
          ><th scope="col">相談状況・次の連絡</th><th scope="col">操作</th></tr
        ></thead
      >
      <tbody>
        {#each visible as worker (worker.login)}
          {@const href = adminViewHref(
            `/workers/${worker.login}${data.month === data.latest ? "" : "?surveyMonth=" + data.month}`,
          )}
          <tr>
            <td data-label=""
              ><a {href}>{worker.displayName}</a><small>{worker.login}</small
              ><small>更新 {formatDateTime(worker.updatedAt)}</small></td
            >
            <td data-label="スキル・Slack ID"
              >{worker.skills.join("、") || "スキル未登録"}<small
                >{worker.slackMemberId || "Slack ID 未登録"}</small
              ></td
            >
            <td data-label="回答">
              {#if worker.answered}
                <strong class="ok">回答済み</strong>
                {#each worker.choices as item (item.key)}<p>
                    {item.option}
                  </p>{/each}
                {#if worker.partner}<small
                    >他社フルタイム {partnerInterestOptions.find(
                      (opt) => opt.value === worker.partner,
                    )?.label}</small
                  >{/if}
              {:else}<span class="muted">未回答</span>{/if}
            </td>
            <td data-label="相談状況">
              {#each worker.records as rec (rec.id)}
                <button
                  class="record"
                  disabled={!ready}
                  type="button"
                  onclick={() => {
                    saved = "";
                    editor = { worker, record: rec };
                  }}
                >
                  <strong>{stages[rec.stage]}</strong>
                  {rec.title}
                  {#if rec.followUpOn}<small
                      class:bad={rec.followUpOn <= todayJst()}
                      >次の連絡 {formatDate(rec.followUpOn)}</small
                    >{/if}
                  {#if rec.resolvedOn}<small>解決済み {rec.resolutionKey}</small
                    >{/if}
                </button>
              {:else}<span class="muted">未相談</span>{/each}
            </td>
            <td data-label=""
              ><div class="actions">
                <a class="button secondary" {href}>プロフィール</a>
                <button
                  type="button"
                  class="button primary"
                  disabled={!ready}
                  onclick={() => {
                    saved = "";
                    editor = { worker };
                  }}>相談を記録</button
                >
              </div></td
            >
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</section>
{#if editor}
  <CollaborationDialog
    worker={editor.worker}
    record={editor.record}
    month={data.month}
    close={(ok) => {
      if (ok) saved = editor?.worker.displayName ?? "";
      editor = null;
    }}
  />
{/if}

<style>
  .month-nav {
    align-items: center;
  }
  .overview dl,
  .filters {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 1rem;
  }
  .overview dt,
  small {
    font-size: 0.82rem;
    color: #475569;
  }
  .overview dd {
    font-size: 1.5rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .overview dd small {
    padding-left: 0.3rem;
  }
  .overview details {
    border-top: 1px solid #e2e8f0;
    margin-top: 0.9rem;
    padding-top: 0.7rem;
    font-size: 0.875rem;
  }
  .overview details p {
    margin-top: 0.5rem;
  }
  summary,
  .results button {
    color: #00645f;
    cursor: pointer;
  }
  .filters label {
    min-width: 0;
    font-size: 0.875rem;
    font-weight: 600;
    display: grid;
    gap: 0.375rem;
  }
  .filters input,
  .filters select {
    font-weight: 400;
    max-width: 100%;
    min-width: 0;
    width: 100%;
    min-height: 44px;
    text-overflow: ellipsis;
  }
  .results {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.875rem;
    padding: 0.875rem 0;
  }
  .results button {
    min-height: 2rem;
    text-decoration: underline;
  }
  .directory-table {
    table-layout: fixed;
  }
  .directory-table th:nth-child(3) {
    width: 25%;
  }
  .directory-table th:last-child {
    width: 10.5rem;
  }
  .directory-table small {
    display: block;
    overflow-wrap: anywhere;
    margin-top: 0.35rem;
  }
  .directory-table td:first-child a {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .record {
    display: block;
    text-align: left;
    cursor: pointer;
    text-decoration: underline;
    text-underline-offset: 3px;
    overflow-wrap: anywhere;
    min-height: 44px;
    color: #00645f;
  }
  .record + .record {
    border-top: 1px solid #e2e8f0;
    margin-top: 0.5rem;
    padding-top: 0.5rem;
  }
  .actions {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .actions > * {
    min-height: 44px;
    flex: 1;
    min-width: 6rem;
    padding-inline: 0.4rem;
  }
  @media (max-width: 70rem) {
    .filters {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .directory-table tbody tr td[data-label]:first-child a {
      font-size: 1.1rem;
    }
  }
  @media (max-width: 42rem) {
    .overview dl {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.5rem;
    }
    .filters label:nth-child(n + 3) {
      grid-column: 1/-1;
    }
  }
  @media (max-width: 24rem) {
    .overview dl {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .filters {
      grid-template-columns: 1fr;
    }
  }
</style>
