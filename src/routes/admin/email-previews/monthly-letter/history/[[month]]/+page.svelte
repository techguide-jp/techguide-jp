<script lang="ts">
  import { formatDateTime } from "$lib/format";
  import { formatMonthLabel } from "$lib/month";
  import {
    monthlyLetterAdminHref,
    monthlyLetterHistoryHref,
  } from "$lib/monthlyLetter";
  import { surveyQuestionFormats } from "$lib/workerPreferences";
  import InlineMarkdown from "$lib/components/InlineMarkdown.svelte";
  import { markdownInline } from "$lib/markdownInline";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const history = $derived(data.history);
  let format = $derived(history?.message.preview ? "html" : "text");
</script>

<nav class="breadcrumb" aria-label="パンくず">
  <ol>
    <li><a href="/admin/email-previews">メール通知</a></li>
    <li><a href={monthlyLetterAdminHref}>月次のお手紙</a></li>
    <li><span aria-current="page">過去の送信分</span></li>
  </ol>
</nav>

<section class="page-heading">
  <h1>過去の送信分</h1>
  <a class="letter-link" href={monthlyLetterAdminHref}>次回分を編集</a>
</section>

{#if history}
  {@const stats = history.stats}
  <nav class="months" aria-label="お手紙の配信月">
    {#each data.months as month (month)}
      <a
        href={`${monthlyLetterHistoryHref}/${month}`}
        aria-current={month === history.month ? "page" : undefined}
        >{formatMonthLabel(month)}</a
      >
    {/each}
  </nav>
  <div class="history">
    <section class="panel" id="message">
      <header>
        <h2>送信時のメール</h2>
        <a class="letter-link jump" href="#results">結果・設問へ</a>
      </header>
      {#key history.recipient.id}
        {#if history.recipients.length > 1}
          <form
            method="GET"
            action={`${monthlyLetterHistoryHref}/${history.month}`}
            data-sveltekit-noscroll
          >
            <label for="recipient">宛先</label>
            <select id="recipient" name="delivery" value={history.recipient.id}>
              {#each history.recipients as row (row.id)}
                <option value={row.id}>@{row.login}</option>
              {/each}
            </select>
            <button class="button primary" type="submit">表示</button>
          </form>
        {/if}
        <p class="meta">
          @{history.recipient.login} 宛
          {#if history.message.acceptedAt}
            <span
              >{formatDateTime(history.message.acceptedAt)} 受付（日本時間）</span
            >
          {/if}
        </p>
        <p class="subject"><span>件名</span>{history.message.subject}</p>
        {#if (history.message.preview && history.message.text) || history.original}
          <div class="formats" role="group" aria-label="メールの表示形式">
            {#if history.message.preview}
              <button
                type="button"
                aria-pressed={format === "html"}
                onclick={() => (format = "html")}>HTML</button
              >
            {/if}
            {#if history.message.text}
              <button
                type="button"
                aria-pressed={format === "text"}
                onclick={() => (format = "text")}>テキスト</button
              >
            {/if}
            {#if history.original}
              <button
                type="button"
                aria-pressed={format === "original"}
                onclick={() => (format = "original")}>原稿</button
              >
            {/if}
          </div>
        {/if}
        {#if format === "original" && history.original}
          <p class="meta">名前などを差し込む前の原稿です。</p>
          <pre>{history.original}</pre>
        {:else if format === "html" && history.message.preview}
          <p class="meta">確認用にメール内のリンクを無効にしています。</p>
          <iframe
            title="送信時のHTMLメール"
            sandbox=""
            referrerpolicy="no-referrer"
            srcdoc={history.message.preview}
          ></iframe>
        {:else if history.message.text}
          <pre>{history.message.text}</pre>
        {:else}
          <p>送信時の本文は保存されていません。</p>
        {/if}
      {/key}
    </section>
    <div id="results">
      <section class="panel summary">
        <h2>{formatMonthLabel(history.month)}の配信結果</h2>
        <ul>
          <li>受付済み <strong>{stats.accepted}件</strong></li>
          <li>スキップ <strong>{stats.skipped}件</strong></li>
          <li>処理中 <strong>{stats.waiting}件</strong></li>
          <li class:bad={stats.failed}>
            失敗 <strong>{stats.failed}件</strong>
          </li>
          <li class:bad={stats.unknown}>
            結果不明 <strong>{stats.unknown}件</strong>
          </li>
          <li>回答済み <strong>{stats.answered}名</strong></li>
        </ul>
        <p class="meta">
          配信サービスが受け付けたメールを表示しています。到達・開封状況は確認できません。
        </p>
      </section>
      <section class="panel">
        <header>
          <h2>この月の設問</h2>
          <a class="letter-link" href={`/admin/workers?month=${history.month}`}
            >回答を見る</a
          >
        </header>
        {#if history.questions.length}
          <ol class="questions">
            {#each history.questions as question, i (i)}
              <li>
                <div class="type">
                  <span>設問 {i + 1}</span>
                  {question.kind === "partnerInterest"
                    ? "単一選択（固定）"
                    : surveyQuestionFormats[question.format ?? "text"]}
                  {question.required ? "必須" : "任意"}
                </div>
                <h3>
                  <InlineMarkdown parts={markdownInline(question.label)} />
                </h3>
                {#if question.kind !== "partnerInterest"}
                  {#if question.hint}<p class="hint">
                      <InlineMarkdown parts={markdownInline(question.hint)} />
                    </p>{/if}
                  {#if question.options?.length}
                    <ul>
                      {#each question.options as option, j (j)}<li>
                          {option}
                        </li>{/each}
                    </ul>
                  {/if}
                {/if}
              </li>
            {/each}
          </ol>
        {:else}
          <p class="muted">この月の設問は保存されていません。</p>
        {/if}
      </section>
      <a class="letter-link jump" href="#message">メール本文に戻る</a>
    </div>
  </div>
{:else}
  <section class="panel">
    <h2>送信履歴はまだありません</h2>
    <p>
      配信サービスがメールを受け付けると、ここで送信時の内容を確認できます。
    </p>
  </section>
{/if}

<style>
  .months,
  header,
  .meta,
  .formats,
  .type {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
  }
  .months {
    max-height: 12rem;
    overflow: auto;
    gap: 0.5rem;
    margin: -0.25rem -0.25rem 0.75rem;
    padding: 0.25rem;
  }
  .months a,
  .formats button {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    border-radius: 0.375rem;
    background: white;
    color: #115e59;
    border: 1px solid #cbd5e1;
    padding: 0.5rem 1rem;
    font-weight: 700;
    cursor: pointer;
  }
  .months a:hover,
  .formats button:hover {
    background: #ecfdf5;
  }
  .months a[aria-current],
  .formats button[aria-pressed="true"] {
    border-color: #0f766e;
    background: #0f766e;
    color: white;
    text-decoration: underline;
    text-underline-offset: 0.25rem;
  }
  .months a:focus-visible {
    outline: 2px solid #0f766e;
    outline-offset: 2px;
  }
  .history {
    display: grid;
    grid-template-columns: minmax(0, 1.7fr) minmax(19rem, 1fr);
    gap: 1rem;
    align-items: start;
    overflow-wrap: anywhere;
  }
  .history section {
    min-width: 0;
  }
  .summary ul {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.25rem 1.25rem;
    font-size: 0.875rem;
    margin-bottom: 0.875rem;
    font-variant-numeric: tabular-nums;
  }
  .summary li {
    display: flex;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.25rem;
  }
  .summary .meta {
    margin-bottom: 0;
  }
  .summary .bad {
    color: #9f1239;
  }
  form {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.75rem;
  }
  form select {
    width: 100%;
    min-width: 0;
  }
  form button {
    min-width: 4rem;
    min-height: 44px;
  }
  label {
    font-weight: 700;
  }
  .meta,
  .type,
  .hint,
  .questions ul {
    font-size: 0.875rem;
    color: #475569;
    line-height: 1.65;
  }
  .meta {
    margin-block: 0.625rem;
    gap: 0.25rem 0.75rem;
  }
  .subject {
    font-weight: 700;
    padding: 0.75rem 0;
    border-block: 1px solid #e2e8f0;
  }
  .subject span {
    margin-right: 0.75rem;
    font-weight: 400;
    color: #475569;
  }
  .formats {
    gap: 0.375rem;
    margin-top: 1rem;
  }
  .formats button {
    font-size: 0.875rem;
  }
  iframe,
  pre {
    border: 1px solid #d6d3d1;
    border-radius: 0.5rem;
    width: 100%;
    margin-top: 0.75rem;
  }
  iframe {
    height: clamp(26rem, 75vh, 48rem);
  }
  pre {
    padding: 1rem;
    font: inherit;
    line-height: 1.8;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .jump {
    display: none;
  }
  #message header {
    min-height: 2.75rem;
    margin-bottom: 0.25rem;
  }
  .page-heading {
    flex-flow: row wrap;
    align-items: center;
    gap: 0.25rem 1rem;
  }
  header {
    justify-content: space-between;
    margin-top: -0.5rem;
  }
  header h2 {
    margin: 0;
  }
  .questions > li {
    border-top: 1px solid #e2e8f0;
    padding: 1rem 0;
  }
  .questions > li:last-child {
    padding-bottom: 0;
  }
  .type {
    gap: 0.5rem;
    margin-bottom: 0.375rem;
  }
  .type span {
    color: #115e59;
    font-weight: 700;
  }
  .questions h3,
  .hint {
    white-space: pre-line;
  }
  .questions ul {
    list-style: disc;
    padding-left: 1.25rem;
    margin-top: 0.5rem;
  }
  @media (max-width: 860px) {
    .history {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }
    h1 {
      font-size: clamp(1.375rem, 6.6vw, 2rem);
    }
    .jump {
      display: inline-flex;
    }
    #message header {
      gap: 0.25rem;
    }
    #message header h2 {
      font-size: 1rem;
    }
    .formats button {
      padding-inline: 0.65rem;
    }
    .months a {
      padding-inline: 0.625rem;
      font-size: 0.875rem;
    }
    form {
      gap: 0.5rem;
    }
    form button {
      padding-inline: 0.625rem;
    }
  }
</style>
