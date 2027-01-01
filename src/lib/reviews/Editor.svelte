<script lang="ts">
  import { untrack } from "svelte";
  import {
    products,
    devices,
    total,
    yen,
    completeText,
    type Campaign,
  } from "./model";
  import Action from "./Action.svelte";
  import Terms from "./Terms.svelte";
  import Modal from "./Modal.svelte";
  let { initial, version }: { initial?: Campaign; version: number } = $props();
  const blank = (): Campaign => ({
    title: "",
    product: products[0].name,
    goal: "",
    time: "",
    deadline: "",
    due: "",
    reward: 0,
    slots: Object.fromEntries(devices.map((d) => [d, 0])),
    scenes: [""],
  });
  let c = $state<Campaign>(
    untrack(() => (initial ? globalThis.structuredClone(initial) : blank())),
  );
  let preview = $state(false);
  let cleaned = $derived({ ...c, scenes: c.scenes.filter((s) => s.trim()) });
  function template() {
    const extra = [
      "最初の画面でできることを確認する",
      "使いたい機能を探して試す",
      "操作が完了したか確認する",
    ];
    c.scenes = [...new Set([...c.scenes.filter(Boolean), ...extra])].slice(
      0,
      20,
    );
  }
</script>

<div class="spread">
  <h1>レビューの募集を作成</h1>
  <Action
    intent="draft"
    label="下書き保存"
    variant="alt"
    fields={{ version }}
    data={c}
    disabled={!c.title.trim()}
    pending="保存中…"
  />
</div>
<div class="cols">
  <section class="box stack">
    <h2>募集内容</h2>
    <label
      >プロダクト<select bind:value={c.product}
        >{#each products as p (p.name)}<option>{p.name}</option>{/each}</select
      ></label
    >
    <label
      >募集タイトル<input
        bind:value={c.title}
        maxlength="120"
        placeholder={c.product + " 使い心地レビュー"}
      /></label
    >
    <label
      >今回、知りたいこと<textarea
        bind:value={c.goal}
        maxlength="2000"
        rows="4"
        placeholder="初めて使ったとき、どこで迷ったか、何があると嬉しいかを教えてください。"
      ></textarea></label
    >
    <div class="spread line">
      <h2>試してほしい場面</h2>
      <button class="plain" onclick={template}>テンプレートを追加</button>
    </div>
    {#each c.scenes as scene, i (i)}<div class="scene">
        <span>{i + 1}</span><input
          bind:value={c.scenes[i]}
          title={scene}
          aria-label={"場面" + (i + 1)}
          maxlength="200"
        /><button
          class="plain"
          aria-label={"場面" + (i + 1) + "を削除"}
          onclick={() => c.scenes.splice(i, 1)}>削除</button
        >
      </div>{/each}
    <button
      class="plain"
      disabled={c.scenes.length >= 20}
      onclick={() => c.scenes.push("")}>＋ 場面を追加</button
    >
  </section>
  <aside class="box stack">
    <h2>募集条件</h2>
    <strong>対象端末と募集人数</strong>
    <div class="half">
      {#each devices as d (d)}<label
          >{d}（名）<input
            type="number"
            bind:value={c.slots[d]}
            min="0"
            max="30"
          /></label
        >{/each}
    </div>
    <label
      >作業時間の目安<input
        bind:value={c.time}
        maxlength="50"
        placeholder="45〜60分"
      /></label
    >
    <label>応募締切<input type="date" bind:value={c.deadline} /></label>
    <label>提出期限<input type="date" bind:value={c.due} /></label>
    <label
      >1人あたりの固定報酬（円・税抜）<input
        type="number"
        bind:value={c.reward}
        min="1"
        max="10000000"
      /></label
    >
    <div class="spread">
      <b>合計 {total(c)}名</b><span class="money"
        >{yen((c.reward || 0) * total(c))}</span
      >
    </div>
    <h3 class="line">完了条件</h3>
    <p class="sub">{completeText}</p>
    <button class="btn" onclick={() => (preview = true)}
      >公開内容を確認する →</button
    >
  </aside>
</div>
{#if preview}<Modal title="公開内容の確認" close={() => (preview = false)}
    ><h3>{c.title}</h3>
    <Terms c={cleaned} />
    <p>応募締切 {c.deadline}</p>
    <p>
      {devices
        .filter((d) => c.slots[d])
        .map((d) => d + " " + c.slots[d] + "名")
        .join(" ・ ")} 合計 {yen((c.reward || 0) * total(c))}（税抜）
    </p>
    <p>公開後は条件を変更できません。登録者のホームに掲載されます。</p>
    <Action
      intent="publish"
      label="募集を公開する"
      pending="公開中…"
      fields={{ version }}
      data={c}
    /></Modal
  >{/if}

<style>
  .scene {
    display: grid;
    grid-template-columns: 20px minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
  }
</style>
