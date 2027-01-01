<script lang="ts">
  import { enhance, type SubmitFunction } from "$app/forms";
  import { invalidateAll } from "$app/navigation";
  import { onMount, type Snippet } from "svelte";
  import Modal from "./Modal.svelte";
  import Icon from "./Icon.svelte";
  let {
    intent,
    label,
    fields = {},
    data,
    children,
    confirm,
    disabled = false,
    variant = "",
    done,
    icon,
    pressed,
    quiet = false,
    pending = "処理中…",
  }: {
    intent: string;
    label: string;
    fields?: Record<string, string | number>;
    data?: unknown;
    children?: Snippet;
    confirm?: string;
    disabled?: boolean;
    variant?: string;
    done?: () => void;
    icon?: string;
    pressed?: boolean;
    quiet?: boolean;
    pending?: string;
  } = $props();
  let ready = $state(false);
  onMount(() => {
    ready = true;
  });
  let busy = $state(false),
    asking = $state(false),
    failure = $state(""),
    success = $state("");
  let form: Parameters<SubmitFunction>[0]["formElement"];
  const submit: SubmitFunction = ({ cancel, formData }) => {
    if (busy || disabled) {
      cancel();
      return;
    }
    if (confirm && !asking) {
      cancel();
      asking = true;
      return;
    }
    if (data !== undefined) formData.set("data", JSON.stringify(data));
    busy = true;
    failure = "";
    success = "";
    return async ({ result, update }) => {
      try {
        if (result.type === "redirect") await update();
        else if (result.type === "success") {
          await invalidateAll();
          success = String(result.data?.message ?? "保存しました。");
          if (done) done();
          else form?.reset();
        } else
          failure =
            result.type === "failure"
              ? String(result.data?.message ?? "入力内容をご確認ください。")
              : "処理に失敗しました。再読み込みしてご確認ください。";
      } catch {
        failure = "更新結果を確認できません。再読み込みしてください。";
      } finally {
        asking = false;
        busy = false;
      }
    };
  };
</script>

<form
  method="POST"
  enctype="multipart/form-data"
  use:enhance={submit}
  bind:this={form}
  class="tg-action"
>
  <input type="hidden" name="intent" value={intent} />
  {#each Object.entries(fields) as [key, value] (key)}<input
      type="hidden"
      name={key}
      {value}
    />{/each}
  {#if children}{@render children()}{/if}
  <button
    class={"btn " + variant}
    disabled={!ready || disabled || busy}
    aria-busy={busy}
    aria-pressed={pressed}
    type="submit"
    >{#if icon}<Icon name={icon} />{/if}{busy ? pending : label}</button
  >
  {#if failure}<p class="bad" role="alert">
      {failure}
    </p>{:else if success && !quiet}<p class="ok" role="status">
      {success}
    </p>{/if}
</form>
{#if asking && confirm}
  <Modal title={label} close={() => (asking = false)} locked={busy}
    ><p class="copy">{confirm}</p>
    <div class="row">
      <button
        class="btn alt"
        type="button"
        disabled={busy}
        onclick={() => (asking = false)}>キャンセル</button
      >
      <button
        class="btn"
        disabled={busy}
        type="button"
        onclick={() => form.requestSubmit()}>{busy ? pending : label}</button
      >
    </div></Modal
  >
{/if}
