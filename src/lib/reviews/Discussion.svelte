<script lang="ts">
  import { decisions, numberLabel, waiting, yen, type Order } from "./model";
  import type { loadTask } from "$lib/server/reviews/tasks";
  import Summary from "./Summary.svelte";
  import Action from "./Action.svelte";
  import Modal from "./Modal.svelte";
  import Messages from "./Messages.svelte";
  let { data }: { data: Awaited<ReturnType<typeof loadTask>> } = $props();
  const t = $derived(data.task),
    r = $derived(t.report!),
    admin = $derived(data.admin);
  let filter = $state("すべて"),
    proposal = $state(0);
  let order = $state<Order>({
    title: "",
    body: "",
    reward: 0,
    repo: "",
    due: "",
  });
  function develop(i: number) {
    order = { title: "", body: "", reward: 0, repo: "", due: "" };
    proposal = i + 1;
  }
</script>

<section class="box stack">
  <div class="spread">
    <h2>
      {admin ? "届いた提案" : "提出した提案"}
      <span class="tag">{r.suggestions.length}件</span>
    </h2>
    {#if admin}<small>検討状況は管理者のみ閲覧可</small>{/if}
  </div>
  {#if r.suggestions.length && admin}
    <div class="row">
      {#each ["すべて", ...decisions] as f (f)}<button
          class="pill"
          aria-pressed={filter === f}
          onclick={() => (filter = f)}
          >{f}
          {t.discussions.filter((d) => f === "すべて" || d.status === f)
            .length}</button
        >{/each}
    </div>{/if}
  {#each r.suggestions as s, i (i)}
    {@const d = t.discussions[i]}
    {@const fields = { version: t.version, proposal: i + 1 }}
    {@const orderRow = data.orders.find((row) => row.proposal === i + 1)}
    {#if !admin || filter === "すべて" || d.status === filter}
      <div class="info line">
        <span class="num">{numberLabel(i)}</span>
        <div class="stack tight">
          <small>{s.scene || "プロダクト全体"}</small>
          <h3 class="copy">{s.text}</h3>
          {#if s.reason}<p class="sub copy">{s.reason}</p>{/if}
          {#if s.image}<img
              class="thumb"
              src={"data:image/jpeg;base64," + s.image}
              alt={"提案" + (i + 1) + "の画面"}
            />{/if}
          {#if admin && t.state !== "approving"}
            <div class="row decisions">
              <small>検討状況</small>
              {#each decisions as decision (decision)}<Action
                  intent="decide"
                  label={decision}
                  fields={{ ...fields, decision }}
                  variant="link"
                  pressed={d.status === decision}
                  disabled={d.status === decision}
                  quiet
                />{/each}
            </div>{/if}
          {#if d.messages.length}<div>
              <span class="tag"
                >{waiting(d)
                  ? admin
                    ? "回答待ち"
                    : "質問が届いています"
                  : admin
                    ? "回答あり"
                    : "回答済み"}</span
              >
            </div>
            <Messages messages={d.messages} {admin} />{/if}
          {#if t.state !== "approving" && (admin || waiting(d))}
            <details open={!admin}>
              <summary>{admin ? "質問する" : "この質問に返信"}</summary>
              <Action
                intent="reply"
                {fields}
                label={admin ? "質問を送る" : "回答を送る"}
                pending="送信中…"
              >
                <label
                  >提案 {numberLabel(i)} への{admin ? "質問" : "回答"}<textarea
                    name="body"
                    required
                    maxlength="3000"
                    rows="2"></textarea></label
                ></Action
              >
            </details>{/if}
          {#if orderRow}<a
              href={(admin ? "/admin" : "") + "/reviews/tasks/" + orderRow.id}
              >開発依頼を確認する →</a
            >
          {:else if admin && d.status === "改善候補" && t.state !== "approving"}<button
              class="plain"
              onclick={() => develop(i)}>開発Issueを作成して依頼 →</button
            >{/if}
        </div>
      </div>{/if}
  {/each}
  <Summary {r} c={data.campaign.terms} />
</section>
{#if proposal}
  <Modal title="提案者に開発を依頼" close={() => (proposal = 0)}>
    <p class="msg">
      提案 {numberLabel(proposal - 1)}
      {r.suggestions[proposal - 1].text}
    </p>
    <p>担当者 <strong>@{t.login}</strong> レビューとは別の固定報酬です。</p>
    <small
      >GitHubには入力した依頼内容と期限を掲載します。個人情報を含めないでください。</small
    >
    <label
      >リポジトリ名（techguide-jp 配下）<input
        bind:value={order.repo}
        maxlength="100"
      /></label
    >
    <label
      >Issueタイトル<input bind:value={order.title} maxlength="120" /></label
    >
    <label
      >依頼内容・完了条件<textarea
        bind:value={order.body}
        maxlength="5000"
        rows="4"></textarea></label
    >
    <div class="half">
      <label>提出期限<input type="date" bind:value={order.due} /></label><label
        >固定報酬（円・税抜）<input
          type="number"
          min="1"
          max="10000000"
          bind:value={order.reward}
        /></label
      >
    </div>
    <label class="consent"
      ><input
        type="checkbox"
        bind:checked={order.publicIssue}
      />公開リポジトリで依頼内容・期限・担当者を公開する</label
    >
    <Action
      intent="develop"
      fields={{ version: t.version, proposal }}
      data={order}
      label="開発を依頼する"
      pending="依頼中…"
      disabled={!order.repo ||
        !order.title.trim() ||
        !order.body.trim() ||
        !order.due ||
        !order.reward}
      confirm={(order.publicIssue
        ? "【公開】依頼内容と期限・担当者を誰でも閲覧できます。\n"
        : "【非公開】") +
        "techguide-jp/" +
        order.repo +
        " に開発Issueを作成します。\n担当者 @" +
        t.login +
        "\n" +
        order.title +
        "\n" +
        order.body +
        "\n期限 " +
        order.due +
        "\n開発報酬 " +
        yen(order.reward || 0) +
        "（税抜）"}
      done={() => (proposal = 0)}
    />
  </Modal>{/if}
