<script lang="ts">
  import type { PageProps } from "./$types";
  import Threads from "$lib/reviews/Threads.svelte";
  import { todayJst, total, displayDate, yen } from "$lib/reviews/model";
  let { data }: PageProps = $props();
  let tab = $state("募集一覧");
</script>

<div class="tg stack">
  <div class="spread">
    <h1>募集管理</h1>
    <a class="btn" href="/admin/reviews/new">＋ レビューの募集を作成</a>
  </div>
  <div class="row">
    {#each ["募集一覧", "相談・提案"] as t (t)}<button
        class="pill"
        aria-pressed={tab === t}
        onclick={() => (tab = t)}
        >{t}
        {t === "募集一覧"
          ? data.campaigns.length
          : data.entries.filter((e) => e.unreadBy === "admin").length}</button
      >{/each}
  </div>
  {#if tab === "募集一覧"}
    {#each data.campaigns as c (c.id)}
      {@const rows = data.tasks.filter((t) => t.campaignId === c.id)}
      <section class="box stack">
        <div class="spread">
          <h2><a href={"/admin/reviews/" + c.id}>{c.terms.title}</a></h2>
          <span class="tag"
            >{c.state === "draft"
              ? "下書き"
              : c.state === "closed" || c.terms.deadline < todayJst()
                ? "締切"
                : "募集中"}</span
          >
        </div>
        <div class="spread">
          <p>
            {c.terms.product} ・ 応募締切 {displayDate(c.terms.deadline) ||
              "未設定"} ・ {yen(c.terms.reward)} / 人
          </p>
          <a href={"/admin/reviews/" + c.id}
            >{c.state === "draft" ? "編集する" : "応募・レビューを確認"} →</a
          >
        </div>
        {#if c.state !== "draft"}<div class="row line">
            応募 {rows.filter((t) => !t.proposal).length}名 依頼 {rows.filter(
              (t) => t.slot,
            ).length} / {total(c.terms)}名 確認待ち {rows.filter(
              (t) => t.state === "submitted",
            ).length}件 開発 {rows.filter((t) => t.proposal).length}件
          </div>{/if}
      </section>
    {:else}<section class="box">
        <h2>まだ募集はありません</h2>
        <p>試してほしい場面や端末、報酬を決めて、レビューを募集できます。</p>
      </section>{/each}
  {:else}<Threads entries={data.entries} admin />{/if}
</div>
