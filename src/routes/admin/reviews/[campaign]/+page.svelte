<script lang="ts">
  import type { PageProps } from "./$types";
  import { devices, states, yen, total, todayJst } from "$lib/reviews/model";
  import Editor from "$lib/reviews/Editor.svelte";
  import Terms from "$lib/reviews/Terms.svelte";
  import Action from "$lib/reviews/Action.svelte";
  let { data }: PageProps = $props();
  let device = $state("すべて"),
    tab = $state("応募者");
  let repo = $state<Record<string, string>>({}),
    publish = $state<Record<string, boolean>>({});
  const applicants = $derived(data.tasks.filter((t) => !t.proposal));
  const reserved = $derived(applicants.filter((t) => t.slot));
  const c = $derived(data.campaign);
  const rows = $derived(
    data.tasks
      .filter((t) => device === "すべて" || device === t.application.device)
      .filter((t) =>
        tab === "開発依頼"
          ? t.proposal
          : tab === "レビュー"
            ? ["submitted", "approving", "completed"].includes(t.state)
            : !t.proposal,
      ),
  );
</script>

<div class="tg stack">
  <a href="/admin/reviews">← 募集一覧</a>
  {#if !c || c.state === "draft"}{#key c?.id}<Editor
        initial={c?.terms}
        version={c?.version ?? 0}
      />{/key}
  {:else}
    <div class="spread">
      <h1>{c.terms.title}</h1>
      {#if c.state === "open" && c.terms.deadline >= todayJst()}<Action
          intent="close"
          label="応募を締め切る"
          variant="alt"
          confirm="新しい応募の受付を終了します。届いた応募からの依頼は引き続き可能です。"
          fields={{ version: c.version }}
        />{:else}<span class="tag">締切済み</span>{/if}
    </div>
    <div class="cols">
      <section class="box stack">
        <div class="row">
          {#each ["応募者", "レビュー", "開発依頼"] as item (item)}<button
              class="pill"
              aria-pressed={tab === item}
              onclick={() => (tab = item)}>{item}</button
            >{/each}
        </div>
        <div class="row">
          {#each ["すべて", ...devices.filter((d) => c?.terms.slots[d])] as item (item)}<button
              class="pill"
              aria-pressed={device === item}
              onclick={() => (device = item)}>{item}</button
            >{/each}
        </div>
        {#each rows as t (t.id)}
          {@const a = t.application}
          <section class="stack line">
            <div class="spread">
              <h3>@{t.login} {a.device}</h3>
              <span class="tag"
                >{t.state === "applied" ? "選考中" : states[t.state]}</span
              >
            </div>
            {#if t.proposal}<strong
                >提案 {t.proposal} ・ {t.terms?.title}</strong
              >{:else}
              <p>{a.model} ・ {a.browser} ・ {a.available} に対応可能</p>
              <p class="copy">{a.note}</p>{/if}
            {#if t.state === "applied"}
              {#if data.full.includes(a.device)}<small
                  >この端末は募集枠に達しました。</small
                >
              {:else if c.terms.due >= todayJst()}
                <label
                  >依頼先リポジトリ（techguide-jp 配下）<input
                    bind:value={repo[t.id]}
                    placeholder="リポジトリ名"
                    maxlength="100"
                  /></label
                >
                <label class="consent"
                  ><input
                    type="checkbox"
                    bind:checked={publish[t.id]}
                  />公開リポジトリで募集内容・期限・担当者を公開する</label
                >
                <Action
                  intent="offer"
                  fields={{
                    task: t.id,
                    version: t.version,
                    repo: repo[t.id] ?? "",
                    visibility: publish[t.id] ? "public" : "private",
                  }}
                  label="Issueを作成して依頼"
                  pending="依頼中…"
                  disabled={!repo[t.id]?.trim()}
                  confirm={(publish[t.id]
                    ? "【公開】担当者と以下の募集内容・期限を誰でも閲覧できます。\n" +
                      c.terms.goal +
                      "\n" +
                      c.terms.scenes.join(" / ") +
                      "\n"
                    : "【非公開】") +
                    c.terms.title +
                    "\ntechguide-jp/" +
                    repo[t.id] +
                    " に @" +
                    t.login +
                    " 宛てのIssueを作成します。\n" +
                    a.device +
                    " ・ 提出期限 " +
                    c.terms.due +
                    "\n固定報酬 " +
                    yen(c.terms.reward) +
                    "（税抜）\n依頼後の合計 " +
                    yen(c.terms.reward * (reserved.length + 1)) +
                    "（税抜）"}
                />
              {/if}
              <Action
                intent="pass"
                fields={{ task: t.id, version: t.version }}
                label="今回は見送る"
                variant="link"
                confirm={"@" +
                  t.login +
                  " さんの応募を見送ります。本人の画面に結果が表示されます。"}
              />
            {:else if t.state !== "passed"}<a
                href={"/admin/reviews/tasks/" + t.id}
                >{t.state === "submitted" ? "レビューを確認" : "依頼を開く"} →</a
              >
              {#if t.answers || t.questions}<small
                  >回答あり {t.answers}件 ・ 回答待ち {t.questions}件</small
                >{/if}{/if}
          </section>
        {:else}<p class="sub">該当する{tab}はまだありません。</p>{/each}
      </section>
      <aside class="stack">
        <section class="box stack">
          <h2>依頼状況</h2>
          {#each devices.filter((d) => c?.terms.slots[d]) as d (d)}<div
              class="spread"
            >
              <span>{d}</span><strong
                >{reserved.filter((t) => t.application.device === d).length} / {c
                  .terms.slots[d]}名</strong
              >
            </div>{/each}
          <p>合計 {reserved.length} / {total(c.terms)}名</p>
          <div class="spread line">
            <b>依頼額（税抜）</b><span class="money"
              >{yen(reserved.length * c.terms.reward)}</span
            >
          </div>
          <small>開発依頼は別に精算します。</small>
        </section>
        <details>
          <summary>募集内容と条件</summary><Terms c={c.terms} />
        </details>
      </aside>
    </div>
  {/if}
</div>
