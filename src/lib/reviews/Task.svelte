<script lang="ts">
  import { onMount } from "svelte";
  import { states, displayDate, yen, productFor } from "./model";
  import Action from "./Action.svelte";
  import ReportEditor from "./ReportEditor.svelte";
  import Discussion from "./Discussion.svelte";
  import Terms from "./Terms.svelte";
  import type { loadTask } from "$lib/server/reviews/tasks";
  let { data }: { data: Awaited<ReturnType<typeof loadTask>> } = $props();
  const t = $derived(data.task),
    admin = $derived(data.admin),
    c = $derived(data.campaign.terms),
    fields = $derived({ version: t.version });
  const writing = $derived(!admin && !t.proposal && t.state === "accepted");
  let elapsed = $state(0);
  $effect(() => {
    if (data.open) {
      elapsed = 0;
      const id = globalThis.setInterval(() => elapsed++, 1000);
      return () => globalThis.clearInterval(id);
    }
  });
  const seconds = $derived(data.seconds + (data.open ? elapsed : 0));
  const time = $derived(
    [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":"),
  );
  let mounted = $state(false);
  onMount(() => {
    mounted = true;
  });
</script>

{#snippet terms()}
  <div class="stack tight line">
    {#if !t.proposal}<span
        >{t.application.model} ・ {t.application.browser}</span
      >
      <div class="spread"><b>作業の目安</b>{c.time}</div>{/if}
    <div class="spread">
      <b>提出期限</b>{displayDate(t.terms?.due ?? c.due)}
    </div>
    <div class="spread">
      <b>固定報酬（税抜）</b>{yen(t.terms?.reward ?? c.reward)}
    </div>
    {#if t.issueNumber}<a
        href={"https://github.com/" + t.repository + "/issues/" + t.issueNumber}
        target="_blank"
        rel="noreferrer">{t.repository} #{t.issueNumber} ↗</a
      >{/if}
  </div>
{/snippet}
<div class="tg stack">
  <a href={admin ? "/admin/reviews/" + t.campaignId : "/"}
    >← {admin ? "応募・レビュー一覧" : "ホーム"}</a
  >
  <div class="spread">
    <h1>
      {writing
        ? "使い心地を伝える"
        : admin && t.report
          ? "レビューを確認"
          : (t.terms?.title ?? c.title)}
    </h1>
    <span class="tag"
      >{!admin && t.state === "offered"
        ? "依頼が届きました"
        : states[t.state]}</span
    >
  </div>
  {#if t.proposal}<p>
      提案 {t.proposal} からの開発依頼です。レビューとは別に精算します。
    </p>{/if}
  {#if admin && t.report}<h3>{c.title}</h3>{/if}
  {#if writing}
    <div class="spread">
      <h3>
        {c.title}
        <a
          class="target"
          href={productFor(c.product)?.href}
          rel="noreferrer"
          target="_blank">{c.product} を開く ↗</a
        >
      </h3>
      <div class="row">
        <b>{data.open ? "計測中" : "稼働時間"} {time}</b>
        {#if data.open}<Action
            intent="stop"
            label="計測を停止"
            variant="alt"
            fields={{ ...fields, sessionId: data.open }}
            pending="停止中…"
          />
        {:else}<Action
            intent="start"
            label="計測を開始"
            {fields}
            pending="開始中…"
          />{/if}
      </div>
    </div>
    <details class="box">
      <summary>今回、知りたいこと</summary>
      <p class="copy">{c.goal}</p>
    </details>
    <ReportEditor
      {c}
      version={t.version}
      initial={t.report}
      canSubmit={!data.open && data.hasSessions}>{@render terms()}</ReportEditor
    >
  {:else}
    <div class="cols">
      {#if t.report && ["submitted", "completed", "approving"].includes(t.state)}<Discussion
          {data}
        />
      {:else if t.proposal}<section class="box stack">
          <h2>依頼内容・完了条件</h2>
          <p class="copy">{t.terms?.body}</p>
        </section>
      {:else}<Terms {c} />{/if}
      <aside class="box stack">
        <h2>{admin ? "参画者" : "今回のご依頼"}</h2>
        {#if admin}<strong>@{t.login}</strong>{#if data.audit?.issuedBy}<small
              >依頼者 @{data.audit.issuedBy}</small
            >{/if}{/if}
        {@render terms()}
        {#if data.hasSessions}<div class="spread">
            <b>稼働時間</b>{time}
          </div>{/if}
        {#if !admin && t.state === "offered"}
          <p>
            条件を確認してからお返事ください。稼働の計測は、実際に作業を始めるときに開始します。
          </p>
          <Action
            intent="accept"
            {fields}
            label="この依頼を受ける"
            pending="受諾中…"
            confirm={"依頼を受けます。\n" +
              t.terms?.title +
              "\n固定報酬 " +
              yen(t.terms!.reward) +
              "（税抜）\n期限 " +
              t.terms?.due}
          />
        {/if}
        {#if !admin && ["offered", "declining"].includes(t.state)}
          <Action
            intent="decline"
            {fields}
            variant="link"
            label={t.state === "declining"
              ? "辞退処理を再開"
              : "今回は辞退する"}
            confirm="依頼を辞退してIssueを閉じます。辞退後は元に戻せません。"
          />
        {/if}
        {#if t.proposal && t.state === "accepted"}<a
            class="btn"
            href={"/work/" +
              t.repository +
              "/" +
              t.issueNumber +
              (admin ? "?mode=admin" : "")}
            >{admin ? "開発の稼働状況を見る" : "開発の稼働・完了報告へ"}</a
          >{/if}
        {#if !admin && t.state === "starting"}<p>
            少し待って再読み込みしてください。3分以上経っても変わらないときは、計測状況を再取得できます。
          </p>
          <Action intent="resume" {fields} label="計測状況を再取得" />{/if}
        {#if !admin && t.state === "submitting"}<Action
            intent="submit"
            label="提出を再開"
            {fields}
          />{/if}
        {#if admin && ["preparing", "failed"].includes(t.state)}
          <p>
            対象Issueを確認し、作成済みの番号で連携を再開してください。処理中の場合は3分後に再読み込みしてください。
          </p>
          <Action
            intent="recover"
            label="作成済みIssueと連携する"
            {fields}
            confirm={"@" + t.login + " さんへの依頼を確定します。"}
          >
            {#if !t.issueNumber}<label
                >作成済みのIssue番号<input
                  type="number"
                  required
                  min="1"
                  name="number"
                /></label
              >{/if}</Action
          >
        {/if}
        {#if admin && ["submitted", "approving"].includes(t.state)}
          <p class="sub">
            提案の採否にかかわらず、レビュー全体の確認を完了できます。完了後も質問できます。
          </p>
          <Action
            intent="approve"
            {fields}
            label={t.state === "approving"
              ? "確認処理を再開"
              : "お礼と確認を送る"}
            pending="確認中…"
            confirm={"レビューのIssueを閉じて、外注管理をDoneにします。\n@" +
              t.login +
              " ・ 固定報酬 " +
              yen(c.reward) +
              "（税抜）"}
          >
            {#if t.state === "submitted"}<label
                >お礼のメッセージ<textarea
                  name="body"
                  required
                  maxlength="3000"
                  rows="4"></textarea></label
              >{:else}<p>{t.thanks}</p>{/if}</Action
          >{/if}
        {#if t.thanks && t.state === "completed"}<div class="msg">
            <strong>お礼のメッセージ</strong>
            <p class="copy">{t.thanks}</p>
          </div>{/if}
        {#if !admin && mounted}<a href={"/?consult=" + t.id}
            >高橋さんに質問する</a
          >{/if}
      </aside>
    </div>{/if}
</div>
