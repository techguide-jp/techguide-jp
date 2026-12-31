<script lang="ts">
  import { onMount } from "svelte";
  import { enhance, type SubmitFunction } from "$app/forms";
  import { formatMonthLabel, todayJst } from "$lib/month";
  import { stages, type Stage } from "$lib/collaboration";
  import ActionSubmit from "./ActionSubmit.svelte";
  import type { loadWorkerDirectory } from "$lib/server/workers/collaborationService";
  type Worker = Awaited<
    ReturnType<typeof loadWorkerDirectory>
  >["workers"][number];
  let {
    worker,
    record,
    month,
    close,
  }: {
    worker: Worker;
    record?: Worker["records"][number];
    month: string;
    close: (saved: boolean) => void;
  } = $props();
  let dialog: HTMLDialogElement;
  const newId = globalThis.crypto.randomUUID();
  let pending = $state<string | null>(null);
  let error = $state("");
  let stage = $derived<Stage>(record?.stage ?? "contacted");
  onMount(() => dialog.showModal());
  const save: SubmitFunction = ({ cancel }) => {
    if (pending) {
      cancel();
      return;
    }
    pending = "save";
    error = "";
    return async ({ result, update }) => {
      try {
        if (result.type === "success") {
          await update({ reset: false });
          dialog.close();
          close(true);
        } else if (result.type === "failure")
          error = String(result.data?.message ?? "保存できませんでした。");
        else if (result.type === "redirect") await update();
        else
          error =
            "保存結果を確認できません。再読み込みして相談記録をご確認ください。";
      } finally {
        pending = null;
      }
    };
  };
</script>

<dialog
  class="modal"
  bind:this={dialog}
  aria-labelledby="case-title"
  oncancel={(event) => {
    event.preventDefault();
    if (!pending) {
      dialog.close();
      close(false);
    }
  }}
>
  <h2 id="case-title">{record ? "相談記録を編集" : "相談を記録"}</h2>
  <p>{worker.displayName} さん {formatMonthLabel(month)}配信分</p>
  <p class="muted">管理者だけが確認できます。本人への通知はありません。</p>
  <form method="POST" action="?/save" use:enhance={save}>
    <input type="hidden" name="workerLogin" value={worker.login} />
    <input type="hidden" name="sendMonth" value={month} />
    <input type="hidden" name="id" value={record?.id ?? newId} />
    <input type="hidden" name="version" value={record?.version ?? 0} />
    <label
      >相談内容<input
        name="title"
        required
        maxlength="120"
        value={record?.title ?? ""}
        placeholder="例 申込フォームの動作確認"
      /></label
    >
    <div class="fields">
      <label
        >進み具合<select name="stage" bind:value={stage}
          >{#each Object.entries(stages) as [key, label] (key)}<option
              value={key}>{label}</option
            >{/each}</select
        ></label
      >
      <label
        >次の連絡日（任意）<input
          name="followUpOn"
          type="date"
          value={record?.followUpOn ?? ""}
        /></label
      >
    </div>
    <label
      >依頼準備・説明・確認の合計時間（分、任意）<input
        type="number"
        name="coordinationMinutes"
        min="0"
        max="1000000"
        step="1"
        value={record?.coordinationMinutes ?? ""}
      /></label
    >
    {#if stage === "completed"}
      <fieldset>
        <legend>課題の解決を確認した場合のみ</legend>
        <p class="muted">
          同じ課題に複数人が参加した場合は、代表の1件だけに記録します。
        </p>
        <div class="fields">
          <label
            >課題の識別名<input
              name="resolutionKey"
              maxlength="100"
              value={record?.resolutionKey ?? ""}
              placeholder="例 申込時の入力漏れ"
            /></label
          >
          <label
            >解決日<input
              type="date"
              name="resolvedOn"
              max={todayJst()}
              value={record?.resolvedOn ?? ""}
            /></label
          >
        </div>
      </fieldset>
    {:else}
      {#if record?.resolvedOn}<p class="alert">
          このまま保存すると解決の記録も取り消されます。
        </p>{/if}
      <input type="hidden" name="resolutionKey" value="" /><input
        type="hidden"
        name="resolvedOn"
        value=""
      />
    {/if}
    {#if error}<p class="alert" role="alert">{error}</p>{/if}
    <div class="modal-actions">
      <button
        type="button"
        class="button secondary"
        disabled={!!pending}
        onclick={() => {
          dialog.close();
          close(false);
        }}>キャンセル</button
      >
      <ActionSubmit
        actionName="save"
        pendingAction={pending}
        label="相談記録を保存"
        pendingLabel="保存中…"
      />
    </div>
  </form>
</dialog>

<style>
  dialog {
    position: fixed;
    inset: 0;
    margin: auto;
    width: min(36rem, calc(100% - 2rem));
    color: inherit;
    padding: 1.25rem;
    overflow-wrap: anywhere;
  }
  dialog::backdrop {
    background: #0f172a80;
  }
  form,
  fieldset {
    display: grid;
    gap: 1rem;
    min-width: 0;
    margin-top: 1rem;
  }
  fieldset {
    margin: 0;
    padding: 1rem;
    border: 1px solid #cbd5e1;
    border-radius: 0.5rem;
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
    gap: 0.75rem;
  }
  label {
    display: grid;
    min-width: 0;
    gap: 0.375rem;
    font-weight: 600;
  }
  input,
  select {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    font-weight: 400;
  }
  .muted {
    font-size: 0.875rem;
    line-height: 1.6;
  }
</style>
