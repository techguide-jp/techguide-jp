<script lang="ts">
  /* global HTMLInputElement, HTMLTextAreaElement */
  import { onMount } from "svelte";
  import {
    monthlyLetterVariables,
    type MonthlyLetterVariable,
  } from "$lib/monthlyLetter";

  let {
    name,
    label,
    value = $bindable(),
    maxLength,
    rows,
    required = false,
    readonly = false,
    describedBy,
  }: {
    name: string;
    label: string;
    value: string;
    maxLength: number;
    rows?: number;
    required?: boolean;
    readonly?: boolean;
    describedBy?: string;
  } = $props();
  let control = $state<HTMLInputElement | HTMLTextAreaElement>();
  let variable = $state<MonthlyLetterVariable | "">("");
  let enhanced = $state(false);
  let hasFocused = false;
  let insertionError = $state(false);

  onMount(() => {
    enhanced = true;
  });

  const insertVariable = () => {
    if (!control || !variable || readonly) return;
    const token = `{${variable}}`;
    const start = hasFocused
      ? (control.selectionStart ?? value.length)
      : value.length;
    const end = hasFocused ? (control.selectionEnd ?? start) : start;
    if (value.length - (end - start) + token.length > maxLength) {
      insertionError = true;
      return;
    }
    control.setRangeText(token, start, end, "end");
    value = control.value;
    variable = "";
    insertionError = false;
    control.focus();
  };
</script>

<div class="template-field">
  <label class="profile-field">
    <span>{label}</span>
    {#if rows}
      <textarea
        {name}
        {rows}
        {required}
        {readonly}
        maxlength={maxLength}
        aria-describedby={describedBy}
        bind:this={control}
        bind:value
        onfocus={() => (hasFocused = true)}
        oninput={() => (insertionError = false)}></textarea>
    {:else}
      <input
        {name}
        type="text"
        {required}
        {readonly}
        maxlength={maxLength}
        aria-describedby={describedBy}
        bind:this={control}
        bind:value
        onfocus={() => (hasFocused = true)}
        oninput={() => (insertionError = false)}
      />
    {/if}
  </label>
  {#if enhanced}
    <div class="template-variables">
      <select
        aria-label={`${label}に挿入する変数`}
        disabled={readonly}
        bind:value={variable}
        onchange={() => (insertionError = false)}
      >
        <option value="">変数を選ぶ</option>
        {#each monthlyLetterVariables as key (key)}
          <option value={key}>{key}</option>
        {/each}
      </select>
      <button
        type="button"
        class="button secondary"
        aria-label={`${label}に変数を挿入`}
        disabled={readonly || !variable}
        onclick={insertVariable}>挿入</button
      >
    </div>
  {/if}
  {#if insertionError}
    <p class="form-error" role="status">
      変数を含めて{maxLength.toLocaleString("ja-JP")}文字以内に収めてください。
    </p>
  {/if}
</div>

<style>
  .template-field {
    display: grid;
    gap: 0.5rem;
    min-width: 0;
  }
  .template-variables {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
  }
  .template-variables select {
    width: auto;
    max-width: 100%;
    min-width: 10rem;
  }
  .form-error {
    margin: 0;
  }
</style>
