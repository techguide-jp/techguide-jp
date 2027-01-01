<script lang="ts">
  import { letterImageSrc } from "$lib/monthlyLetterImage";
  import InlineMarkdown from "$lib/components/InlineMarkdown.svelte";
  import { readLetterBlocks } from "$lib/letterBlocks";
  import { markdownInline } from "$lib/markdownInline";
  import { formatMonthLabel } from "$lib/month";
  import { workerSurveyEntryHref } from "$lib/workerPreferences";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const letter = $derived(data.letter);
  const index = $derived(letter ? data.months.indexOf(letter.month) : -1);
  const older = $derived(data.months[index + 1]);
  const newer = $derived(data.months[index - 1]);
</script>

{#snippet lines(parts: string[])}
  {#each parts as line, i (i)}
    {#if i}<br />{/if}<InlineMarkdown parts={markdownInline(line)} />
  {/each}
{/snippet}

{#snippet items(rows: string[][])}
  {#each rows as row, i (i)}
    <li>{@render lines(row)}</li>
  {/each}
{/snippet}

{#snippet months()}
  <nav aria-label="お手紙の配信月" class="months">
    {#each data.months as month (month)}
      <a
        href={`/letters/${month}`}
        aria-current={month === letter?.month ? "page" : undefined}
      >
        {formatMonthLabel(month)}
        {#if month === data.currentMonth}<span>今月</span>{/if}
      </a>
    {/each}
  </nav>
{/snippet}

{#if letter}
  <div class="reader">
    {#key letter.month}
      <details>
        <summary>お手紙一覧 <span>全{data.months.length}通</span></summary>
        {@render months()}
      </details>
    {/key}
    <article>
      <h1>{formatMonthLabel(letter.month)}のお手紙</h1>
      {#if index === 0 && letter.month !== data.currentMonth}
        <p class="muted">
          今月のお手紙はまだ公開されていません。最新のお手紙を表示しています。
        </p>
      {/if}
      <div class="body">
        {#if letter.image}
          <img
            class="letter-image"
            src={letterImageSrc(letter.image)}
            alt={letter.image.alt}
          />
        {/if}
        {#each readLetterBlocks(letter.body) as block, i (i)}
          {#if block.kind === "heading"}
            <svelte:element
              this={`h${Math.max(2, block.level)}`}
              class="subheading"
            >
              <InlineMarkdown parts={markdownInline(block.text)} />
            </svelte:element>
          {:else if block.kind === "divider"}
            <hr />
          {:else if block.kind === "list"}
            {#if block.start === null}
              <ul>{@render items(block.items)}</ul>
            {:else}
              <ol start={block.start}>{@render items(block.items)}</ol>
            {/if}
          {:else}
            <p>{@render lines(block.lines)}</p>
          {/if}
        {/each}
      </div>
      <a
        class="button primary survey"
        href={workerSurveyEntryHref(letter.month)}
        >{formatMonthLabel(letter.month)}の{letter.answered
          ? "回答を確認・変更する"
          : "アンケートに回答する"}</a
      >
      {#if older || newer}
        <nav class="adjacent" aria-label="前後のお手紙">
          {#if older}
            <a class="letter-link" href={`/letters/${older}`}
              ><span aria-hidden="true">←</span> {formatMonthLabel(older)}</a
            >
          {/if}
          {#if newer}
            <a class="letter-link next" href={`/letters/${newer}`}
              >{formatMonthLabel(newer)} <span aria-hidden="true">→</span></a
            >
          {/if}
        </nav>
      {/if}
    </article>
    <aside>
      <h2>お手紙一覧 <span>全{data.months.length}通</span></h2>
      {@render months()}
    </aside>
  </div>
{:else}
  <section class="panel space-y-4">
    <h1>お手紙</h1>
    <p>公開されたお手紙はまだありません。</p>
    <a class="letter-link" href="/work">稼働に戻る</a>
  </section>
{/if}

<style>
  .letter-image {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 0.5rem;
  }
  .reader {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 232px;
    align-items: start;
    gap: 24px;
    max-width: 1060px;
    margin-inline: auto;
  }
  article,
  aside,
  details {
    border: 1px solid #d6d3d1;
    border-radius: 8px;
    background: white;
    min-width: 0;
  }
  article {
    border-top: 4px solid #0f766e;
    padding: 40px clamp(28px, 4vw, 52px) 28px;
    overflow-wrap: anywhere;
  }
  h1 {
    margin: 0 0 22px;
    padding-bottom: 18px;
    border-bottom: 1px solid #e2e8f0;
    font-size: clamp(1.25rem, 5.8vw, 1.8125rem);
    line-height: 1.5;
  }
  .body {
    margin-block: 18px 28px;
    line-height: 1.9;
  }
  .body p,
  .body ul,
  .body ol {
    margin-block: 18px;
  }
  .body ul,
  .body ol {
    padding-left: 1.6em;
  }
  .body ul {
    list-style: disc;
  }
  .body ol {
    list-style: decimal;
  }
  li + li {
    margin-top: 6px;
  }
  .subheading {
    font-size: 1.25rem;
    font-weight: bold;
    margin: 28px 0 12px;
    line-height: 1.6;
  }
  hr,
  .adjacent {
    border-top: 1px solid #e2e8f0;
  }
  hr {
    margin-block: 24px;
  }
  .survey {
    min-height: 48px;
    font-weight: 700;
  }
  .survey:hover {
    background: #115e59;
  }
  .adjacent {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 28px;
    padding-top: 12px;
  }
  .adjacent a {
    gap: 6px;
    text-decoration: none;
  }
  .adjacent a:hover {
    text-decoration: underline;
  }
  .next {
    margin-left: auto;
  }
  aside {
    position: sticky;
    top: 16px;
    padding: 16px;
  }
  aside h2,
  summary {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 1rem;
    font-weight: 700;
  }
  aside span,
  details span {
    font-size: 0.8125rem;
  }
  aside h2 span,
  summary span {
    margin-left: auto;
    font-weight: 400;
    color: #475569;
  }
  .months {
    display: grid;
    gap: 4px;
    max-height: min(60vh, 36rem);
    overflow-y: auto;
    margin: -4px;
    padding: 4px;
  }
  .months a {
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-radius: 6px;
    min-height: 44px;
    padding: 8px 12px;
    font-size: 0.9375rem;
    color: #115e59;
  }
  .months a:hover {
    background: #f1f5f9;
  }
  .months a[aria-current] {
    background: #e5f6f1;
    font-weight: bold;
  }
  .reader :is(a, summary):focus-visible {
    outline: 2px solid #0f766e;
    outline-offset: 2px;
  }
  details {
    display: none;
  }
  @media (max-width: 820px) {
    .reader {
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
    }
    aside {
      display: none;
    }
    details {
      display: block;
      padding-inline: 16px;
    }
    summary {
      cursor: pointer;
      min-height: 48px;
    }
    summary::-webkit-details-marker {
      display: none;
    }
    summary::after {
      content: "";
      width: 8px;
      height: 8px;
      border-right: 2px solid #115e59;
      border-bottom: 2px solid #115e59;
      transform: translateY(-2px) rotate(45deg);
    }
    details[open] summary::after {
      transform: translateY(2px) rotate(225deg);
    }
    .months {
      margin-bottom: 8px;
    }
    article {
      padding: 24px 18px 16px;
    }
    .subheading {
      font-size: 1.125rem;
    }
    .survey {
      padding-inline: 6px;
      font-size: clamp(0.8125rem, 3.8vw, 1rem);
    }
  }
</style>
