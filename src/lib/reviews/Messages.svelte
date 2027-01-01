<script lang="ts">
  import type { Message } from "./model";
  let { messages, admin }: { messages: Message[]; admin: boolean } = $props();
</script>

{#each messages as m, i (i)}<div class="msg" class:mine={admin === m.admin}>
    <small
      >{m.admin ? "運営" : admin ? "参画者" : "あなた"}
      {new Date(m.at).toLocaleString("ja-JP", {
        timeZone: "Asia/Tokyo",
        dateStyle: "short",
        timeStyle: "short",
      })}</small
    >
    <p class="copy">{m.body}</p>
  </div>{/each}
