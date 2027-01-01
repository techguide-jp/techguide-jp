<script lang="ts">
  import {
    type Campaign,
    displayDate,
    yen,
    completeText,
    productFor,
  } from "./model";
  let { c }: { c: Campaign } = $props();
</script>

<section class="box stack">
  <div class="spread">
    <h2>今回、知りたいこと</h2>
    <a target="_blank" href={productFor(c.product)?.href} rel="noreferrer"
      >{c.product} ↗</a
    >
  </div>
  <p class="copy">{c.goal}</p>
  <h2 class="line">試してほしい場面 <small>{c.scenes.length}件</small></h2>
  {#each c.scenes as scene, i (i)}<div class="info">
      <span class="num">{i + 1}</span>
      <p>{scene}</p>
    </div>{/each}
  <h3 class="line">完了条件</h3>
  <p class="sub">{completeText}</p>
  <div class="spread"><strong>作業の目安</strong>{c.time}</div>
  <div class="spread"><strong>提出期限</strong>{displayDate(c.due)}</div>
  <div class="spread">
    <strong>固定報酬（税抜）</strong><b class="money">{yen(c.reward)}</b>
  </div>
</section>
