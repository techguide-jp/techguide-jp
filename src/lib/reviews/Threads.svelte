<script lang="ts">
  import type { homeThreads } from "$lib/server/db/schema";
  import Action from "./Action.svelte";
  import Messages from "./Messages.svelte";
  let {
    entries,
    admin = false,
  }: { entries: (typeof homeThreads.$inferSelect)[]; admin?: boolean } =
    $props();
  const threads = $derived(entries.filter((e) => !e.reaction));
  const reactions = $derived(entries.filter((e) => e.reaction));
  const role = $derived(admin ? "admin" : "member");
  let only = $state(false);
</script>

<section id="threads" class="box stack">
  <div class="spread">
    <h2>{admin ? "届いた相談・提案" : "あなたの相談・提案"}</h2>
    {#if threads.length}<button
        class="pill"
        aria-pressed={only}
        onclick={() => (only = !only)}
        >未読 {threads.filter((e) => e.unreadBy === role).length}</button
      >{/if}
  </div>
  {#each threads.filter((e) => !only || e.unreadBy === role) as t (t.id)}
    <details class="line">
      <summary
        >{admin ? "@" + t.login + " " : ""}{t.subject}
        {#if t.unreadBy === role}<span class="tag"
            >{admin ? "未読" : "返信あり"}</span
          >{:else if !admin && t.messages.at(-1)?.admin === false}<small
            >確認中</small
          >{/if}</summary
      >
      <div class="stack">
        <small>{t.topic}</small>
        <Messages messages={t.messages} {admin} />
        {#if t.unreadBy === role}<Action
            intent="read"
            label="既読にする"
            variant="link"
            fields={{ id: t.id, version: t.version }}
          />{/if}
        <Action
          intent="reply"
          label="返信する"
          pending="返信中…"
          fields={{ id: t.id, version: t.version }}
        >
          <label
            >返信<textarea name="body" required maxlength="3000" rows="3"
            ></textarea></label
          ></Action
        >
      </div>
    </details>
  {:else}<p class="sub">
      {only
        ? "未読はありません。"
        : "相談や提案のやり取りがここに表示されます。"}
    </p>{/each}
  {#if admin}<details class="line">
      <summary>届いたリアクション {reactions.length}件</summary
      >{#each reactions as r (r.id)}<p class="line">
          {r.topic} ・ {r.reaction} <small>@{r.login}</small>
        </p>{/each}
    </details>
  {:else}<small>ご本人と管理者だけが読めます。</small>{/if}
</section>
