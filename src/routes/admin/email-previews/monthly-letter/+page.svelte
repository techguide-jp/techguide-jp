<script lang="ts">
  import { enhance } from "$app/forms";
  import type { SubmitFunction } from "@sveltejs/kit";
  import ActionSubmit from "$lib/components/ActionSubmit.svelte";
  import { formatDateTime } from "$lib/format";
  import {
    monthlyLetterMaxLength,
    monthlyLetterSubjectMaxLength,
    monthlyLetterSubmissionStatuses,
    type MonthlyLetterSubmissionStatus,
  } from "$lib/monthlyLetter";
  import { formatMonthLabel } from "$lib/month";
  import { buildSettlementNotification } from "$lib/notifications/templates";
  import {
    defaultWorkerSurveyQuestions,
    partnerInterestOptions,
    partnerInterestQuestion,
    readSurveyOptions,
    surveyHintMaxLength,
    surveyOptionLimit,
    surveyOptionMaxLength,
    surveyQuestionFormats,
    surveyQuestionLimit,
    surveyQuestionMaxLength,
  } from "$lib/workerPreferences";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();
  let pendingAction = $state<string | null>(null);
  const initialLetter = () => ({
    body: form?.body ?? data.letter?.body ?? "",
    sendMonth: form?.sendMonth ?? data.sendMonth,
    version:
      (form && "version" in form ? form.version : undefined) ??
      data.letter?.version ??
      0,
  });
  const initialTemplates = () => ({
    ...data.templates,
    ...form?.templateInput,
    version: form?.templatesVersion ?? data.templates.version,
  });
  const initialSurvey = () => ({
    sendMonth: form?.surveyInput?.sendMonth ?? data.sendMonth,
    version: form?.surveyInput?.version ?? data.survey?.version ?? 0,
    questions:
      form?.surveyInput?.questions.map((question) => ({ ...question })) ??
      (data.survey?.questions ?? defaultWorkerSurveyQuestions).map(
        ({ label, hint, format, options }) => ({
          label,
          hint,
          format: format ?? "text",
          optionsText: options?.join("\n") ?? "",
        }),
      ),
  });
  let letterDraft = $state(initialLetter());
  let templatesDraft = $state(initialTemplates());
  let surveyDraft = $state(initialSurvey());
  const initiallyEditingSurvey = () => Boolean(form?.surveyMessage);
  let surveyEditorOpen = $state(initiallyEditingSurvey());
  let submissionStatus = $state<MonthlyLetterSubmissionStatus>("required");
  const preview = $derived(
    buildSettlementNotification(
      {
        type: "monthly_submission_reminder",
        operationId: "preview",
        month: data.settlementMonth,
        assigneeLogin: "sample-worker",
        workerDisplayName: "サンプル作業者",
        occurredAt: new Date(`${data.sendMonth}-01T00:00:00Z`),
        taxExcludedYen: 0,
        taxIncludedYen: 0,
        monthlyLetterBody: letterDraft.body,
        monthlyLetterTemplates: templatesDraft,
        monthlySubmissionStatus: submissionStatus,
      },
      data.previewOrigin,
      data.previewHasReplyTo,
    ),
  );
  const previewHtml = $derived(
    preview.html.replace(/<a href="[^"]*"/g, '<a aria-disabled="true"'),
  );
  const submit =
    (actionName: string): SubmitFunction =>
    ({ cancel }) => {
      if (pendingAction) {
        cancel();
        return;
      }
      pendingAction = actionName;
      return async ({ result, update }) => {
        try {
          await update({ reset: false });
          if (result.type === "success") {
            if (actionName === "save-letter") letterDraft = initialLetter();
            if (actionName === "save-templates")
              templatesDraft = initialTemplates();
            if (actionName === "save-survey") surveyDraft = initialSurvey();
          }
        } finally {
          pendingAction = null;
        }
      };
    };
</script>

<nav class="breadcrumb" aria-label="パンくず">
  <ol>
    <li><a href="/admin/email-previews">メール通知</a></li>
    <li><span aria-current="page">月次のお手紙</span></li>
  </ol>
</nav>

<section class="page-heading">
  <div>
    <h1>月次のお手紙</h1>
    <p>{formatMonthLabel(data.sendMonth)}1日 9時台（日本時間）に配信</p>
  </div>
</section>

<div class="letter-layout">
  <div class="letter-editor">
    <section class="panel letter-panel">
      <h2>翌月配信の本文</h2>
      <p>
        登録者一覧の全員に同じお手紙を送ります。アンケートへのリンクと、{formatMonthLabel(
          data.settlementMonth,
        )}分の申請状況に応じた案内がメールに入ります。
      </p>
      {#if data.letter}
        <p class="muted">
          最終更新 {formatDateTime(data.letter.updatedAt)} ／ {data.letter
            .updatedBy}
        </p>
      {/if}
      {#if form?.message}
        <p
          class={form.body === undefined ? "notice" : "form-error"}
          role="status"
        >
          {form.message}
        </p>
      {/if}
      <form method="POST" action="?/save" use:enhance={submit("save-letter")}>
        <input type="hidden" name="sendMonth" value={letterDraft.sendMonth} />
        <input type="hidden" name="version" value={letterDraft.version} />
        <label class="profile-field">
          本文
          <textarea
            name="body"
            rows="10"
            maxlength={monthlyLetterMaxLength}
            aria-describedby="letter-fallback"
            readonly={pendingAction === "save-letter"}
            bind:value={letterDraft.body}></textarea>
        </label>
        <p id="letter-fallback" class="muted">
          空欄で保存すると、共通設定のデフォルト文で配信します。
        </p>
        <ActionSubmit
          actionName="save-letter"
          {pendingAction}
          label="お手紙を保存"
          pendingLabel="保存中..."
          disabled={letterDraft.sendMonth !== data.sendMonth}
        />
      </form>
    </section>

    <section class="panel letter-panel" aria-labelledby="templates-heading">
      <h2 id="templates-heading">月次メールの共通設定</h2>
      <p id="target-month-hint">
        設定は毎月の配信に使われます。<code>{"{対象月}"}</code
        >は「{formatMonthLabel(
          data.settlementMonth,
        )}」のような精算対象月に置き換わります。
      </p>
      {#if form?.templatesMessage}
        <p class={form.templateInput ? "form-error" : "notice"} role="status">
          {form.templatesMessage}
        </p>
      {/if}
      <form
        method="POST"
        action="?/saveTemplates"
        use:enhance={submit("save-templates")}
      >
        <input
          type="hidden"
          name="templatesVersion"
          value={templatesDraft.version}
        />
        <label class="profile-field">
          件名（未申請者向け）
          <input
            name="requiredSubject"
            type="text"
            required
            maxlength={monthlyLetterSubjectMaxLength}
            aria-describedby="target-month-hint"
            readonly={pendingAction === "save-templates"}
            bind:value={templatesDraft.requiredSubject}
          />
        </label>
        <label class="profile-field">
          件名（提出済み・承認済み・精算対象なし）
          <input
            name="standardSubject"
            type="text"
            required
            maxlength={monthlyLetterSubjectMaxLength}
            aria-describedby="target-month-hint"
            readonly={pendingAction === "save-templates"}
            bind:value={templatesDraft.standardSubject}
          />
        </label>
        <label class="profile-field">
          デフォルト文
          <textarea
            name="defaultBody"
            rows="5"
            required
            maxlength={monthlyLetterMaxLength}
            aria-describedby="target-month-hint letter-fallback"
            readonly={pendingAction === "save-templates"}
            bind:value={templatesDraft.defaultBody}></textarea>
        </label>
        <ActionSubmit
          actionName="save-templates"
          {pendingAction}
          label="共通設定を保存"
          pendingLabel="保存中..."
        />
      </form>
    </section>
  </div>

  <section
    class="panel letter-panel preview-panel"
    aria-labelledby="letter-preview-heading"
  >
    <h2 id="letter-preview-heading">メールプレビュー</h2>
    <div class="preview-controls">
      <label for="letter-preview-status">申請状況</label>
      <select id="letter-preview-status" bind:value={submissionStatus}>
        {#each monthlyLetterSubmissionStatuses as status (status.value)}
          <option value={status.value}>{status.label}</option>
        {/each}
      </select>
      <a href="#survey-preview">希望アンケートの設問を見る</a>
    </div>
    <p class="preview-subject"><strong>件名</strong> {preview.subject}</p>
    <iframe
      title="月次メールの本文プレビュー"
      sandbox=""
      srcdoc={`<meta charset="utf-8"><style>body{overflow-wrap:anywhere}</style>${previewHtml}`}
    ></iframe>
    <p class="form-hint">入力した件名と本文はプレビューにすぐ反映されます。</p>
  </section>
</div>

<section
  class="panel letter-panel survey-preview"
  aria-labelledby="survey-preview"
>
  <h2 id="survey-preview">希望アンケートの設問</h2>
  <p class="survey-period">
    {formatMonthLabel(
      data.sendMonth,
    )}配信分です。設問は配信月に入ると確定します。
  </p>
  <details class="survey-editor" bind:open={surveyEditorOpen}>
    <summary>設問を編集</summary>
    <form
      method="POST"
      action="?/saveSurvey"
      use:enhance={submit("save-survey")}
    >
      <input type="hidden" name="surveyMonth" value={surveyDraft.sendMonth} />
      <input type="hidden" name="surveyVersion" value={surveyDraft.version} />
      {#each surveyDraft.questions as question, index (question)}
        <fieldset
          class="survey-question"
          disabled={pendingAction === "save-survey"}
        >
          <legend>設問 {index + 1}</legend>
          <label class="profile-field survey-field-wide">
            <span>質問文</span>
            <input
              name="question"
              required
              maxlength={surveyQuestionMaxLength}
              bind:value={question.label}
            />
          </label>
          <label class="profile-field">
            <span>回答形式</span>
            <select name="questionFormat" bind:value={question.format}>
              {#each Object.entries(surveyQuestionFormats) as [format, label] (format)}
                <option value={format}>{label}</option>
              {/each}
            </select>
          </label>
          <label class="profile-field">
            <span>補足（任意）</span>
            <input
              name="questionHint"
              maxlength={surveyHintMaxLength}
              bind:value={question.hint}
            />
          </label>
          {#if question.format === "text"}
            <input
              type="hidden"
              name="questionOptions"
              value={question.optionsText}
            />
          {:else}
            <label class="profile-field survey-field-wide">
              <span>選択肢（1行に1つ）</span>
              <textarea
                name="questionOptions"
                rows="4"
                maxlength={surveyOptionLimit * (surveyOptionMaxLength + 1)}
                required
                bind:value={question.optionsText}></textarea>
            </label>
          {/if}
          {#if surveyDraft.questions.length > 1}
            <button
              type="button"
              class="button ghost question-remove"
              onclick={() => surveyDraft.questions.splice(index, 1)}
              aria-label={`設問 ${index + 1} を外す`}>この設問を外す</button
            >
          {/if}
        </fieldset>
      {/each}
      <div class="survey-actions">
        <button
          type="button"
          class="button secondary"
          onclick={() =>
            surveyDraft.questions.push({
              label: "",
              hint: "",
              format: "text",
              optionsText: "",
            })}
          disabled={pendingAction !== null ||
            surveyDraft.questions.length >= surveyQuestionLimit}
        >
          設問を追加
        </button>
        <ActionSubmit
          actionName="save-survey"
          {pendingAction}
          label="設問を保存"
          pendingLabel="保存中..."
          disabled={pendingAction !== null ||
            surveyDraft.sendMonth !== data.sendMonth}
        />
      </div>
      {#if form?.surveyMessage}
        <p class={form.surveyInput ? "form-error" : "notice"} role="status">
          {form.surveyMessage}
        </p>
      {/if}
    </form>
  </details>
  <h3 class="survey-preview-heading">回答プレビュー</h3>
  <ol class="survey-question-list">
    {#each surveyDraft.questions as question (question)}
      <li>
        {question.label || "（質問文を入力）"}
        <small class="form-optional"
          >{surveyQuestionFormats[question.format]}・任意</small
        >
        {#if question.hint}<p class="form-hint">{question.hint}</p>{/if}
        {#if question.format !== "text"}
          <ul>
            {#each readSurveyOptions(question.optionsText) as option, index (index)}
              <li>{option}</li>
            {/each}
          </ul>
        {/if}
      </li>
    {/each}
    <li>
      {partnerInterestQuestion}
      <small class="form-required">必須</small>
      <ul>
        {#each partnerInterestOptions as option (option.value)}
          <li>{option.label}</li>
        {/each}
      </ul>
    </li>
  </ol>
</section>

<style>
  .letter-layout {
    display: grid;
    gap: 1rem;
    align-items: start;
  }
  .letter-panel {
    min-width: 0;
  }
  .letter-editor {
    display: grid;
    gap: 1rem;
    min-width: 0;
  }
  .letter-layout .letter-panel {
    margin-bottom: 0;
  }
  .preview-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
    margin-block: 0.75rem;
  }
  .preview-controls select {
    max-width: 100%;
  }
  .preview-controls a {
    color: #0f766e;
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .preview-subject {
    margin-block: 0.75rem;
    overflow-wrap: anywhere;
  }
  iframe {
    width: 100%;
    height: 31rem;
    border: 1px solid #cbd5e1;
    border-radius: 0.5rem;
    background: white;
  }
  .survey-preview {
    margin-top: 1rem;
    max-width: 48rem;
  }
  .survey-period {
    margin: 0 0 1rem;
    color: #475569;
  }
  .survey-editor {
    border: 1px solid #e2e8f0;
    border-radius: 0.75rem;
    background: #f8fafc;
  }
  .survey-editor summary {
    padding: 0.875rem 1rem;
    cursor: pointer;
    font-weight: 700;
  }
  .survey-editor form {
    display: grid;
    gap: 1rem;
    padding: 0 1rem 1rem;
  }
  .survey-question {
    min-width: 0;
    margin: 0;
    padding: 0.875rem 1rem 1rem;
    display: grid;
    gap: 0.875rem;
    border: 1px solid #cbd5e1;
    border-radius: 0.625rem;
    background: white;
  }
  .survey-question legend {
    padding-inline: 0.375rem;
    font-size: 0.875rem;
    font-weight: 700;
    color: #334155;
  }
  .survey-field-wide,
  .question-remove {
    grid-column: 1 / -1;
  }
  .question-remove {
    justify-self: end;
  }
  .survey-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
  }
  .survey-editor [role="status"] {
    margin: 0;
  }
  .survey-preview-heading {
    margin: 1.5rem 0 0.5rem;
    font-size: 1rem;
  }
  .survey-question-list {
    margin: 0;
    padding-inline-start: 1.5rem;
    list-style: decimal;
  }
  .survey-question-list ul {
    padding-inline-start: 1.5rem;
    list-style: disc;
    font-weight: normal;
    margin-block: 0.375rem 0;
  }
  .survey-question-list > li {
    padding-block: 0.75rem;
    overflow-wrap: anywhere;
  }
  .survey-question-list > li + li {
    border-top: 1px solid #e2e8f0;
  }
  .survey-question-list .form-hint {
    margin: 0.25rem 0 0;
  }
  @media (min-width: 640px) {
    .survey-question {
      grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
    }
  }
  @media (max-width: 639px) {
    .survey-actions > :global(.button) {
      flex: 1 1 8rem;
    }
  }
  @media (min-width: 960px) {
    .letter-layout {
      grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
    }
  }
  @media (min-width: 960px) and (min-height: 760px) {
    .preview-panel {
      position: sticky;
      top: 1rem;
    }
  }
</style>
