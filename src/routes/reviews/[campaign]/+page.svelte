<script lang="ts">
  import {
    devices,
    todayJst,
    states,
    displayDate,
    type Application,
  } from "$lib/reviews/model";
  import type { PageProps } from "./$types";
  import Action from "$lib/reviews/Action.svelte";
  import Terms from "$lib/reviews/Terms.svelte";
  let { data }: PageProps = $props();
  const c = $derived(data.campaign!);
  const t = $derived(data.tasks.find((t) => !t.proposal));
  let a = $state<Application>({
    device: "",
    model: "",
    browser: "",
    available: "",
    note: "",
  });
  const options = $derived(
    devices.filter((d) => c.terms.slots[d] && !data.full.includes(d)),
  );
</script>

<div class="tg stack">
  <a href="/">← ホーム</a>
  <h1>{c.terms.title}</h1>
  <div class="cols">
    <Terms c={c.terms} />
    <aside class="box stack" id="apply">
      <h2>募集条件</h2>
      <p>応募締切 {displayDate(c.terms.deadline)}</p>
      {#each devices.filter((d) => c.terms.slots[d]) as d (d)}<div
          class="spread"
        >
          <span>{d}</span><strong
            >{c.terms.slots[d]}名 {data.full.includes(d)
              ? "（満員）"
              : ""}</strong
          >
        </div>{/each}
      {#if t}<h3 class="line">{states[t.state]}</h3>
        {#if t.state === "applied"}<p>
            応募を受け付けました。選考結果はホームで確認できます。
          </p>{:else if t.state !== "passed"}<a
            class="btn"
            href={"/reviews/tasks/" + t.id}>依頼内容を確認する</a
          >{/if}
      {:else if !options.length || c.state !== "open" || c.terms.deadline < todayJst()}<p
        >
          応募は締め切りました。
        </p>
      {:else}
        <h3 class="line">この募集に応募する</h3>
        <label
          >対象端末<select bind:value={a.device}
            ><option value="">選んでください</option
            >{#each options as d (d)}<option>{d}</option>{/each}</select
          ></label
        >
        <label
          >機種<input
            bind:value={a.model}
            maxlength="100"
            placeholder="例 iPhone 15"
          /></label
        >
        <label
          >ブラウザ・利用環境<input
            bind:value={a.browser}
            maxlength="100"
            placeholder="例 Safari"
          /></label
        >
        <label
          >対応可能日<input
            type="date"
            min={todayJst()}
            max={c.terms.due}
            bind:value={a.available}
          /></label
        >
        <label
          >ひとこと（任意）<textarea bind:value={a.note} maxlength="1000"
          ></textarea></label
        >
        <small
          >採用後はGitHubで依頼します。公開リポジトリの場合、担当者のアカウント名は公開されます。応募コメントやレビューの内容は公開されません。</small
        >
        <Action
          label="応募する"
          intent="apply"
          pending="応募中…"
          data={a}
          disabled={!a.device ||
            !a.model.trim() ||
            !a.browser.trim() ||
            !a.available}
          confirm={c.terms.title +
            "\n" +
            a.device +
            " ・ " +
            a.model +
            " ・ " +
            a.browser +
            "\n対応可能日 " +
            a.available +
            "\n" +
            a.note +
            "\n選考後、依頼を受けてから作業を開始してください。"}
        />
      {/if}
    </aside>
  </div>
</div>
