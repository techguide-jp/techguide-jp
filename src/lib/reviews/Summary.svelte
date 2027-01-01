<script lang="ts">
  import type { Campaign, Report } from "./model";
  let {
    r,
    c,
    preview = false,
  }: { r: Report; c: Campaign; preview?: boolean } = $props();
</script>

{#if preview}<h3>気づき・提案 {r.suggestions.length}件</h3>
  {#each r.suggestions as s, i (i)}<div class="stack tight">
      <strong>{i + 1}. {s.scene || "プロダクト全体"}</strong>
      <p class="copy">{s.text}</p>
      <p class="copy sub">{s.reason}</p>
      {#if s.image}<img
          class="thumb"
          src={"data:image/jpeg;base64," + s.image}
          alt="提案の画面"
        />{/if}
    </div>{/each}
{/if}
{#if r.good}<h3 class="line">使いやすかったところ、残してほしいところ</h3>
  <p class="copy">{r.good}</p>{/if}
<details class="line" open={preview}>
  <summary>場面ごとの使い心地 {r.impressions.length}件</summary>
  <div class="stack">
    {#each r.impressions as v, i (i)}<div class="stack tight">
        <strong>{i + 1}. {c.scenes[i]}</strong>
        <div><span class="tag">{v.rating || "未入力"}</span></div>
        {#if v.reason}<p class="copy">{v.reason}</p>{/if}{#if v.expected}<p
            class="copy sub"
          >
            期待した動き {v.expected}
          </p>{/if}
        {#if v.image}<img
            class="thumb"
            src={"data:image/jpeg;base64," + v.image}
            alt="操作した画面"
          />{/if}
      </div>{/each}
  </div>
</details>
{#if r.bugs.length}<details class="line" open={preview}>
    <summary>不具合 {r.bugs.length}件</summary>{#each r.bugs as b, i (i)}<div
        class="stack tight"
      >
        <strong>{i + 1}. {b.scene || "プロダクト全体"}</strong>
        <p class="copy">{b.text}</p>
        <p class="copy">再現手順 {b.reason}</p>
        <p class="copy">期待した動き {b.expected}</p>
        {#if b.image}<img
            class="thumb"
            src={"data:image/jpeg;base64," + b.image}
            alt="不具合の画面"
          />{/if}
      </div>{/each}
  </details>{/if}
