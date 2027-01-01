<script lang="ts">
  import type { Snippet } from "svelte";
  import { onMount } from "svelte";
  let {
    title,
    children,
    close,
    locked = false,
  }: {
    title: string;
    children: Snippet;
    close: () => void;
    locked?: boolean;
  } = $props();
  let modal: HTMLDialogElement;
  onMount(() => {
    const trigger = globalThis.document.activeElement;
    modal.showModal();
    return () => {
      modal.close();
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus();
    };
  });
</script>

<dialog
  bind:this={modal}
  class="tg-dialog"
  aria-label={title}
  oncancel={(e) => {
    e.preventDefault();
    if (!locked) close();
  }}
>
  <div class="tg stack">
    <div class="spread">
      <h2>{title}</h2>
      <button
        type="button"
        disabled={locked}
        class="plain"
        aria-label="閉じる"
        onclick={close}>閉じる ×</button
      >
    </div>
    {@render children()}
  </div>
</dialog>
