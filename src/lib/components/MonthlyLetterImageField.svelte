<script lang="ts">
  /* global HTMLInputElement, HTMLButtonElement, File, DOMException */
  import { onMount } from "svelte";
  import {
    letterImageSrc,
    maxLetterImageAlt,
    type MonthlyLetterImage,
  } from "$lib/monthlyLetterImage";
  import {
    letterImageLimitMB,
    letterImageTypes,
    prepareLetterImage,
  } from "./prepareLetterImage";

  let {
    image = $bindable(),
    processing = $bindable(),
    saved,
    disabled,
  }: {
    image: MonthlyLetterImage | null;
    processing: boolean;
    saved: MonthlyLetterImage | null;
    disabled: boolean;
  } = $props();
  let fileInput = $state<HTMLInputElement>();
  let selectButton = $state<HTMLButtonElement>();
  let ready = $state(false);
  let error = $state("");
  const action = $derived(
    !image
      ? saved
        ? "remove"
        : "keep"
      : image.data === saved?.data
        ? "keep"
        : "replace",
  );
  const changed = $derived(action !== "keep" || image?.alt !== saved?.alt);
  onMount(() => {
    ready = true;
  });

  const select = async (file?: File) => {
    if (!fileInput || !file || processing || disabled) return;
    fileInput.value = "";
    processing = true;
    error = "";
    try {
      image = { data: await prepareLetterImage(file), alt: "" };
    } catch (e) {
      error =
        e instanceof Error && !(e instanceof DOMException) && e.message
          ? e.message
          : "画像を読み込めませんでした。別の画像を選んでください。";
    } finally {
      processing = false;
    }
  };

  const setImage = (value: MonthlyLetterImage | null) => {
    image = value ? { ...value } : null;
    error = "";
    selectButton?.focus();
  };
</script>

<fieldset class="mt-4 grid min-w-0 gap-2 border-b border-stone-200 pb-4">
  <legend class="profile-field-label mb-2"
    >冒頭の画像 <span class="form-optional">任意・1枚</span></legend
  >
  <input type="hidden" name="imageAction" value={action} />
  {#if image && action === "replace"}
    <input type="hidden" name="imageData" value={image.data} />
  {/if}
  <div class="flex flex-wrap items-center gap-3">
    {#if image}
      <img
        class="h-20 w-32 rounded-md border border-stone-200 bg-stone-50 object-contain"
        src={letterImageSrc(image)}
        alt={image.alt}
      />
    {/if}
    {#if ready}
      <input
        type="file"
        hidden
        aria-label="冒頭の画像ファイル"
        accept={letterImageTypes.join(",")}
        bind:this={fileInput}
        onchange={() => select(fileInput?.files?.[0])}
      />
      <div class="flex min-w-36 flex-1 flex-wrap gap-2">
        <button
          type="button"
          class="button ghost min-h-11"
          disabled={disabled || processing}
          aria-describedby="letter-image-hint"
          aria-busy={processing}
          bind:this={selectButton}
          onclick={() => fileInput?.click()}
        >
          <svg
            class="mr-2"
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linejoin="round"
          >
            <rect x="3" y="3" width="18" height="18" rx="3" /><circle
              cx="8.5"
              cy="8.5"
              r="1.5"
            /><path d="m3 17 5-4 3 2 5-6 5 6" />
          </svg>
          {processing ? "画像を処理中…" : image ? "差し替える" : "画像を選ぶ"}
        </button>
        {#if image}
          <button
            type="button"
            class="button danger ghost min-h-11"
            disabled={disabled || processing}
            onclick={() => setImage(null)}>画像を外す</button
          >
        {:else if saved}
          <button
            type="button"
            class="button ghost min-h-11"
            disabled={disabled || processing}
            onclick={() => setImage(saved)}>元に戻す</button
          >
        {/if}
      </div>
    {/if}
  </div>
  <p class="form-hint" id="letter-image-hint">
    JPEG・PNG・WebP（{letterImageLimitMB}MBまで）。メールとアプリに同じ画像を載せます。
  </p>
  {#if error}<p role="alert" class="form-error">{error}</p>{/if}
  {#if image}
    <label class="profile-field min-w-0">
      <span>画像の説明 <small class="form-optional">任意</small></span>
      <input
        class="min-w-0"
        name="imageAlt"
        type="text"
        bind:value={image.alt}
        maxlength={maxLetterImageAlt}
        aria-describedby="image-alt-help"
        readonly={disabled || processing}
      />
    </label>
    <p id="image-alt-help" class="form-hint">
      画像を見られない方のために、内容を短く説明できます。
    </p>
  {/if}
  <div
    aria-live="polite"
    class="empty:hidden text-sm font-semibold text-teal-800"
  >
    {#if changed}{action === "remove"
        ? "保存すると画像が外れます。"
        : "画像の変更は「お手紙を保存」で反映されます。"}{/if}
  </div>
  {#if image}
    <a
      class="w-fit py-2 text-sm font-semibold text-teal-800 underline underline-offset-4 min-[960px]:hidden"
      href="#letter-preview-heading">メールプレビューを見る</a
    >
  {/if}
</fieldset>
