<script lang="ts">
  import { adminViewHref } from "$lib/adminViewHref";
  import { enhance } from "$app/forms";
  import type { SubmitFunction } from "$app/forms";
  import ActionSubmit from "$lib/components/ActionSubmit.svelte";
  import InlineMarkdown from "$lib/components/InlineMarkdown.svelte";
  import WorkerPreferencesFields from "$lib/components/WorkerPreferencesFields.svelte";
  import { formatDateTime } from "$lib/format";
  import { formatMonthLabel } from "$lib/month";
  import { markdownInline } from "$lib/markdownInline";
  import {
    partnerInterestOptions,
    workerPreferencesAnchor,
    type WorkerPreferencesInput,
    type WorkerPreferencesView,
  } from "$lib/workerPreferences";
  let {
    preferences,
    surveyMonths,
    hasLetter,
    canEdit,
    result,
  }: {
    preferences: WorkerPreferencesView | null;
    surveyMonths: string[];
    hasLetter: boolean;
    canEdit: boolean;
    result?: {
      scope?: string;
      message?: string;
      preferencesInput?: WorkerPreferencesInput;
    } | null;
  } = $props();
  let pending = $state<string | null>(null);
  const saved = $derived(preferences);
  const feedback = $derived(result?.scope === "preferences" ? result : null);
  const input = $derived(
    feedback?.preferencesInput?.month === saved?.month &&
      feedback?.preferencesInput?.surveyVersion === saved?.surveyVersion
      ? (feedback?.preferencesInput ?? saved)
      : saved,
  );
  const submit: SubmitFunction = () => {
    pending = "save-preferences";
    return async ({ update }) => {
      try {
        await update({ reset: false });
      } finally {
        pending = null;
      }
    };
  };
</script>

{#if saved && input}
  <section
    class="panel preferences-panel"
    aria-labelledby={workerPreferencesAnchor}
  >
    <h2 id={workerPreferencesAnchor}>現在の希望</h2>
    <p class="muted">
      {formatMonthLabel(
        saved.month,
      )}配信分のアンケートです。回答は本人と運営が確認できます。
    </p>
    {#if canEdit && hasLetter}
      <a class="letter-link" href={`/letters/${saved.month}`}
        >{formatMonthLabel(saved.month)}のお手紙を読む</a
      >
    {/if}
    {#if surveyMonths.length > 1}
      <nav aria-label="アンケートの配信月" class="survey-months">
        {#each surveyMonths as month (month)}
          <a
            href={canEdit
              ? `?surveyMonth=${month}#${workerPreferencesAnchor}`
              : adminViewHref(
                  `?surveyMonth=${month}#${workerPreferencesAnchor}`,
                )}
            aria-current={month === saved.month ? "page" : undefined}
            >{formatMonthLabel(month)}</a
          >
        {/each}
      </nav>
    {/if}
    {#if saved.updatedAt}<p class="muted">
        更新 {formatDateTime(saved.updatedAt)}
      </p>{/if}
    {#if feedback?.message}<p class="notice" role="status">
        {feedback.message}
      </p>{/if}
    {#if canEdit}
      <form
        method="POST"
        action={`?/savePreferences&surveyMonth=${saved.month}`}
        use:enhance={submit}
      >
        {#key JSON.stringify(input)}<WorkerPreferencesFields
            initial={input}
            partnerQuestion={saved.partnerQuestion}
            questions={saved.questions}
          />{/key}
        <ActionSubmit
          actionName="save-preferences"
          pendingAction={pending}
          label="希望を保存"
          pendingLabel="保存中..."
        />
        <p class="muted">
          希望を変更した場合はこのボタンで保存してください。月次確定申請は別の操作です。
        </p>
      </form>
    {:else}
      <dl>
        {#each saved.questions as question, index (question)}
          {@const answer = saved.answers[index]}
          <dt>
            <InlineMarkdown parts={markdownInline(question.label)} />
            {#if question.hint}
              <p class="form-hint">
                <InlineMarkdown parts={markdownInline(question.hint)} />
              </p>
            {/if}
          </dt>
          <dd>
            {(Array.isArray(answer) ? answer.join("\n") : answer) || "記載なし"}
          </dd>
        {/each}
        <dt>
          <InlineMarkdown parts={markdownInline(saved.partnerQuestion.label)} />
        </dt>
        <dd>
          {partnerInterestOptions.find(
            (option) => option.value === saved.partnerInterest,
          )?.label ?? "回答はまだ登録されていません"}
        </dd>
      </dl>
    {/if}
  </section>
{/if}

<style>
  form {
    display: grid;
    gap: 1.5rem;
    margin-top: 1.5rem;
    padding-top: 1.5rem;
    border-top: 1px solid #e2e8f0;
  }
  .preferences-panel {
    min-width: 0;
  }
  .survey-months {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
  }
  .survey-months [aria-current] {
    font-weight: 700;
  }
  dt .form-hint {
    margin: 0.25rem 0 0;
  }
  dd {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    margin: 0.4rem 0 1rem;
  }
</style>
