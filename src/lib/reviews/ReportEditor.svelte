<script lang="ts">
  import { untrack, type Snippet } from "svelte";
  import {
    ratings,
    numberLabel,
    blankReport,
    type Campaign,
    type Report,
    type Bug,
  } from "./model";
  import Action from "./Action.svelte";
  import Modal from "./Modal.svelte";
  import Summary from "./Summary.svelte";
  import Shot from "./Shot.svelte";
  import Icon from "./Icon.svelte";
  let {
    c,
    version,
    initial,
    children,
    canSubmit,
  }: {
    c: Campaign;
    version: number;
    initial: Report | null;
    children: Snippet;
    canSubmit: boolean;
  } = $props();
  let r = $state(untrack(() => initial ?? blankReport(c)));
  let count = $derived(r.impressions.filter((i) => i.rating).length);
  let busy = $state(false),
    preview = $state(false),
    editing = $state<"suggestions" | "bugs">(),
    idx = $state(-1),
    removing = $state(false),
    bug = $derived(editing === "bugs");
  let draft = $state<Bug>({
    scene: "",
    text: "",
    reason: "",
    expected: "",
    image: "",
  });
  function open(kind: typeof editing, i = -1, remove = false) {
    if (!kind) return;
    idx = i;
    editing = kind;
    removing = remove;
    draft = {
      scene: "",
      text: "",
      reason: "",
      image: "",
      expected: "",
      ...(i < 0 ? {} : r[kind][i]),
    };
  }
  function save() {
    if (!editing) return;
    if (removing) r[editing].splice(idx, 1);
    else if (idx === -1) r[editing].push(draft);
    else r[editing][idx] = draft;
    editing = undefined;
  }
</script>

{#snippet entries(kind: "suggestions" | "bugs")}
  {#each r[kind] as s, i (i)}
    <div class="info line">
      <span class="num">{numberLabel(i)}</span>
      <div class="stack tight">
        <div class="spread">
          <small>{s.scene || "プロダクト全体"}</small>
          <div class="row">
            <button class="plain" onclick={() => open(kind, i)}>編集</button
            ><button class="plain" onclick={() => open(kind, i, true)}
              >削除</button
            >
          </div>
        </div>
        <h3 class="copy">{s.text}</h3>
        <p class="copy sub">{s.reason}</p>
        {#if kind === "bugs"}<p>期待した動き {r.bugs[i].expected}</p>{/if}
        {#if s.image}<img
            class="thumb"
            src={"data:image/jpeg;base64," + s.image}
            alt="添付画像"
          />{/if}
      </div>
    </div>
  {/each}
{/snippet}
<div class="cols">
  <section class="box stack">
    <details open={count < c.scenes.length}>
      <summary>場面ごとの使い心地 {count} / {c.scenes.length} 件</summary>
      <div class="stack">
        {#each r.impressions as v, i (i)}
          <div class="stack tight line">
            <h3>{i + 1}. {c.scenes[i]}</h3>
            <div class="row">
              {#each ratings as rate (rate)}<button
                  class="pill"
                  aria-pressed={v.rating === rate}
                  onclick={() => (v.rating = rate)}>{rate}</button
                >{/each}
            </div>
            {#if (v.rating && v.rating !== ratings[0]) || v.reason || v.expected}
              <label
                >何に困りましたか？<textarea
                  bind:value={v.reason}
                  maxlength="2000"
                  rows="2"></textarea></label
              >
              <label
                >期待した動き（任意）<input
                  bind:value={v.expected}
                  maxlength="2000"
                /></label
              >
            {/if}
            <Shot bind:image={v.image} bind:busy />
          </div>{/each}
      </div>
    </details>
    <div class="spread line">
      <h2>気づき・提案 <span class="tag">{r.suggestions.length}件</span></h2>
      <button
        class="btn alt"
        disabled={busy || r.suggestions.length >= 30}
        onclick={() => open("suggestions")}>＋ 提案を追加</button
      >
    </div>
    <p class="sub">
      提案は1件ずつ追加できます。同じ場面にいくつあっても大丈夫です。
    </p>
    {@render entries("suggestions")}
    <label class="line"
      >使いやすかったところ、残してほしいところ<textarea
        rows="3"
        bind:value={r.good}
        maxlength="2000"
        placeholder="迷わずできたことや、うれしかったことを教えてください。"
      ></textarea></label
    >
    <small
      >よかった点だけでも提出できます。改善案の数で報酬は変わりません。</small
    >
    <button
      class="plain line"
      disabled={busy || r.bugs.length >= 15}
      onclick={() => open("bugs")}
      ><Icon name="bug" />不具合も報告する（任意）</button
    >
    {@render entries("bugs")}
  </section>
  <aside class="box stack">
    <h2>レビューの提出</h2>
    <p class="sub">
      各場面の感想と提案をまとめて1件のレビューとして提出します。
    </p>
    {@render children()}
    {#if !canSubmit}<p class="sub">
        作業を計測し、停止してから提出してください。
      </p>{/if}
    <button
      class="btn"
      disabled={!canSubmit || busy}
      onclick={() => (preview = true)}>提出内容を確認する →</button
    >
    <Action
      intent="draft"
      label="下書き保存"
      pending="保存中…"
      variant="alt"
      fields={{ version }}
      data={r}
      disabled={busy}
    />
  </aside>
</div>
{#if editing}
  {@const noun = bug ? "不具合" : "提案"}
  <Modal
    title={noun + (removing ? "を削除" : idx < 0 ? "を追加" : "を編集")}
    close={() => (editing = undefined)}
    locked={busy}
  >
    {#if removing}<p>「{draft.text}」を削除しますか？</p>
    {:else}
      <label
        >場面<select bind:value={draft.scene}
          ><option value="">プロダクト全体</option
          >{#each c.scenes as scene (scene)}<option>{scene}</option
            >{/each}</select
        ></label
      >
      <label
        >{bug
          ? "実際に起きたこと"
          : "気づいたこと・こうだったら嬉しいこと"}<textarea
          bind:value={draft.text}
          maxlength="500"
          rows="3"></textarea></label
      >
      <label
        >{bug ? "再現手順" : "理由や状況（任意）"}<textarea
          bind:value={draft.reason}
          maxlength="2000"
          rows="3"></textarea></label
      >
      {#if bug}<label
          >期待した動き<input
            bind:value={draft.expected}
            maxlength="2000"
          /></label
        >{/if}
      <Shot bind:image={draft.image} bind:busy />
    {/if}
    <div class="row">
      <button
        class="btn alt"
        disabled={busy}
        onclick={() => (editing = undefined)}>キャンセル</button
      >
      <button
        class="btn"
        disabled={busy ||
          !draft.text.trim() ||
          (bug && (!draft.reason.trim() || !draft.expected.trim()))}
        onclick={save}
        >{removing ? "削除する" : idx < 0 ? "追加する" : "変更を保存"}</button
      >
    </div>
  </Modal>{/if}
{#if preview}<Modal title="提出内容の確認" close={() => (preview = false)}>
    <Summary {c} {r} preview />
    <p>提出後は編集できません。提案への質問は提出後もここで確認できます。</p>
    <Action
      intent="submit"
      label="レビューを提出する"
      pending="提出中…"
      fields={{ version }}
      data={r}
    /></Modal
  >{/if}
