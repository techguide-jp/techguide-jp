<script lang="ts">
  import { enhance } from "$app/forms";
  import type { SubmitFunction } from "$app/forms";
  import ActionSubmit from "$lib/components/ActionSubmit.svelte";
  import InlineMarkdown from "$lib/components/InlineMarkdown.svelte";
  import MonthlyLetterImageField from "$lib/components/MonthlyLetterImageField.svelte";
  import { previewLetterImage } from "$lib/monthlyLetterImage";
  import MonthlyLetterTemplateField from "$lib/components/MonthlyLetterTemplateField.svelte";
  import { formatDateTime } from "$lib/format";
  import { markdownInline } from "$lib/markdownInline";
  import {
    monthlyLetterCutoffHour,
    monthlyLetterHistoryHref,
    monthlyLetterMaxLength,
    monthlyLetterSubjectMaxLength,
    monthlyLetterSubmissionStatuses,
    type MonthlyLetterSubmissionStatus,
  } from "$lib/monthlyLetter";
  import { formatMonthLabel } from "$lib/month";
  import { buildSettlementNotification } from "$lib/notifications/templates";
  import {
    defaultWorkerPartnerQuestion,
    defaultWorkerSurveyQuestions,
    partnerInterestOptions,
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
  let processingImage = $state(false);
  const initialLetter = () => ({
    image: data.letter?.image ? { ...data.letter.image } : null,
    savedImage: data.letter?.image ?? null,
    body: form?.body ?? data.letter?.body ?? "",
    sendMonth: form?.sendMonth ?? data.sendMonth,
    version:
      (form && "version" in form && typeof form.version === "number"
        ? form.version
        : undefined) ??
      data.letter?.version ??
      0,
  });
  const initialTemplates = () => ({
    ...data.templates,
    ...form?.templateInput,
    version: form?.templatesVersion ?? data.templates.version,
  });
  const initialSurvey = () => {
    const questions = data.survey?.questions ?? defaultWorkerSurveyQuestions;
    return {
      sendMonth: form?.surveyInput?.sendMonth ?? data.surveyMonth,
      version: form?.surveyInput?.version ?? data.survey?.version ?? 0,
      questions:
        form?.surveyInput?.questions.map((question) => ({ ...question })) ??
        questions
          .filter((question) => question.kind !== "partnerInterest")
          .map(({ label, hint, format, options, required }) => ({
            label,
            hint,
            format: format ?? "text",
            optionsText: options?.join("\n") ?? "",
            required: required ?? false,
          })),
      partnerQuestion: {
        ...(form?.surveyInput?.partnerQuestion ??
          questions.find((question) => question.kind === "partnerInterest") ??
          defaultWorkerPartnerQuestion),
      },
    };
  };
  let letterDraft = $state(initialLetter());
  const letterExpired = $derived(
    (form && "letterExpired" in form && form.letterExpired === true) ||
      letterDraft.sendMonth !== data.sendMonth,
  );
  let templatesDraft = $state(initialTemplates());
  let surveyDraft = $state(initialSurvey());
  const surveyExpired = $derived(
    (form && "surveyExpired" in form && form.surveyExpired === true) ||
      surveyDraft.sendMonth !== data.surveyMonth,
  );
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
        monthlyLetterImage: letterDraft.image
          ? { ...letterDraft.image, version: letterDraft.version }
          : undefined,
        monthlyLetterTemplates: templatesDraft,
        monthlySubmissionStatus: submissionStatus,
      },
      data.previewOrigin,
      data.previewHasReplyTo,
    ),
  );
  const previewHtml = $derived(
    previewLetterImage(
      preview.html,
      data.sendMonth,
      letterDraft.version,
      letterDraft.image,
    ).replace(/<a href="[^"]*"/g, '<a aria-disabled="true"'),
  );
  const submit =
    (actionName: string): SubmitFunction =>
    ({ cancel }) => {
      if (
        pendingAction ||
        (actionName === "save-letter" &&
          (letterExpired ||
            processingImage ||
            (letterDraft.image && !letterDraft.body.trim())))
      ) {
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
  <a
    class="button secondary"
    href={monthlyLetterHistoryHref}
    target="_blank"
    rel="noopener noreferrer"
    >過去の送信分を見る<span class="sr-only">（新しいタブで開く）</span>
    <svg
      class="ml-2"
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linejoin="round"
      stroke-linecap="round"
    >
      <path
        d="M14 4h6v6M20 4 10 14M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5"
      />
    </svg>
  </a>
</section>

<section class="panel audience">
  <h2>配信前の確認</h2>
  <p>
    対象 <strong>{data.audience.total}名</strong> メール登録済み
    <strong>{data.audience.synced}名</strong>
    未同期
    <strong class:bad={data.audience.total > data.audience.synced}
      >{data.audience.total - data.audience.synced}名</strong
    >
    申請案内付き
    <strong
      >{data.audience.required === null
        ? "確認できません"
        : data.audience.required + "名"}</strong
    >
  </p>
  <p>
    本文 {data.letter?.body
      ? "保存済み " + formatDateTime(data.letter.updatedAt)
      : "共通設定を使用"} ／ 設問 {data.survey
      ? "保存済み " + formatDateTime(data.survey.updatedAt)
      : "既定の設問"}
  </p>
  <p class="muted">
    {formatDateTime(
      data.audience.checkedAt,
    )}時点の見込みです。保存内容は配信日の午前{monthlyLetterCutoffHour}時（日本時間）に確定します。本文を保存したお手紙は、その時刻から新規登録者を含む全登録者がアプリで読めます。メールは9時台に自動配信されます。
  </p>
</section>
<div class="letter-layout">
  <div class="letter-editor">
    <section class="panel letter-panel">
      <h2>お手紙の本文</h2>
      <p>
        <strong
          >保存期限 {formatMonthLabel(letterDraft.sendMonth)}1日 午前{monthlyLetterCutoffHour}時</strong
        >
      </p>
      <p>
        登録者全員が対象です。メールアドレスが未同期の方への配信はスキップされます。アンケートへのリンクと、{formatMonthLabel(
          data.settlementMonth,
        )}分の申請状況に応じた案内がメールに入ります。
      </p>
      {#if data.letter}
        <p class="muted">
          最終更新 {formatDateTime(data.letter.updatedAt)} ／ {data.letter
            .updatedBy}
        </p>
      {/if}
      {#if letterExpired && !form?.message}
        <p class="form-error" role="status">
          編集できる配信月が変わりました。表示中の本文を控えて画面を再読み込みしてください。
        </p>
      {:else if form?.message}
        <p
          class={form.body === undefined ? "notice" : "form-error"}
          role="status"
        >
          {form.message}
        </p>
      {/if}
      <form
        method="POST"
        enctype="multipart/form-data"
        action="?/save"
        use:enhance={submit("save-letter")}
      >
        <input type="hidden" name="sendMonth" value={letterDraft.sendMonth} />
        <input type="hidden" name="version" value={letterDraft.version} />
        {#key letterDraft.version}
          <MonthlyLetterImageField
            bind:image={letterDraft.image}
            bind:processing={processingImage}
            saved={letterDraft.savedImage}
            disabled={letterExpired || pendingAction === "save-letter"}
          />
        {/key}
        <MonthlyLetterTemplateField
          label="本文"
          name="body"
          rows={10}
          maxLength={monthlyLetterMaxLength}
          describedBy="letter-fallback"
          readonly={letterExpired || pendingAction === "save-letter"}
          bind:value={letterDraft.body}
        />
        <p id="letter-fallback" class="muted">
          本文とデフォルト文では Markdown
          で太字・リンク・見出し・箇条書きを使えます。単独の行に
          <code>---</code> と書くと区切り線になります。{#if !letterDraft.image}
            空欄で保存すると、共通設定のデフォルト文で配信します。{/if}
        </p>
        {#if letterDraft.image && !letterDraft.body.trim()}
          <p class="form-error" role="status">
            画像を載せる場合は本文も入力してください。
          </p>
        {/if}
        <ActionSubmit
          actionName="save-letter"
          {pendingAction}
          label="お手紙を保存"
          pendingLabel="保存中..."
          disabled={letterExpired ||
            processingImage ||
            Boolean(letterDraft.image && !letterDraft.body.trim())}
        />
      </form>
    </section>

    <section class="panel letter-panel" aria-labelledby="templates-heading">
      <h2 id="templates-heading">月次メールの共通設定</h2>
      <p id="template-variables-hint">
        変数は配信時に宛先に合わせて置き換わります。<code>{"{名前}さん"}</code>
        は作業者の表示名、<code>{"{対象月}"}</code> は精算の対象月を使います。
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
        <MonthlyLetterTemplateField
          label="件名（未申請者向け）"
          name="requiredSubject"
          required
          maxLength={monthlyLetterSubjectMaxLength}
          describedBy="template-variables-hint"
          readonly={pendingAction === "save-templates"}
          bind:value={templatesDraft.requiredSubject}
        />
        <MonthlyLetterTemplateField
          label="件名（提出済み・承認済み・精算対象なし）"
          name="standardSubject"
          required
          maxLength={monthlyLetterSubjectMaxLength}
          describedBy="template-variables-hint"
          readonly={pendingAction === "save-templates"}
          bind:value={templatesDraft.standardSubject}
        />
        <MonthlyLetterTemplateField
          label="デフォルト文"
          name="defaultBody"
          rows={5}
          required
          maxLength={monthlyLetterMaxLength}
          describedBy="template-variables-hint letter-fallback"
          readonly={pendingAction === "save-templates"}
          bind:value={templatesDraft.defaultBody}
        />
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
      <a href="#survey-preview">
        {#if surveyDraft.sendMonth !== data.sendMonth}{formatMonthLabel(
            surveyDraft.sendMonth,
          )}配信分の{/if}希望アンケートの設問を見る
      </a>
    </div>
    <p class="preview-subject"><strong>件名</strong> {preview.subject}</p>
    <iframe
      title="月次メールの本文プレビュー"
      sandbox=""
      srcdoc={`<meta charset="utf-8"><style>body{overflow-wrap:anywhere}</style>${previewHtml}`}
    ></iframe>
    <p class="form-hint">件名・画像・本文はプレビューにすぐ反映されます。</p>
  </section>
</div>

<section
  class="panel letter-panel survey-preview"
  aria-labelledby="survey-preview"
>
  <h2 id="survey-preview">希望アンケートの設問</h2>
  <p class="survey-period">
    {#if surveyExpired}
      この設問は確定しました。入力を控えて画面を再読み込みしてください。
    {:else}
      ここで編集できるのは{formatMonthLabel(
        data.surveyMonth,
      )}配信分です。設問は配信月の1日午前{monthlyLetterCutoffHour}時（日本時間）に確定します。
    {/if}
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
      <p class="form-hint survey-markdown-hint">
        質問文と補足に <code>[資料を見る](https://example.com)</code>
        と入力すると、文字にリンクを付けられます。
      </p>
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
            <span>必須・任意</span>
            <select name="questionRequired" bind:value={question.required}>
              <option value={false}>任意</option>
              <option value={true}>必須</option>
            </select>
          </label>
          <label class="profile-field survey-field-wide">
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
      <fieldset
        class="survey-question"
        disabled={pendingAction === "save-survey"}
      >
        <legend>提携案件への参画希望</legend>
        <label class="profile-field survey-field-wide">
          <span>質問文</span>
          <input
            name="partnerQuestionLabel"
            required
            maxlength={surveyQuestionMaxLength}
            bind:value={surveyDraft.partnerQuestion.label}
          />
        </label>
        <label class="profile-field">
          <span>回答形式</span>
          <select disabled>
            <option value="single"
              >{surveyQuestionFormats.single}（固定）</option
            >
          </select>
        </label>
        <label class="profile-field">
          <span>必須・任意</span>
          <select
            name="partnerQuestionRequired"
            bind:value={surveyDraft.partnerQuestion.required}
          >
            <option value={false}>任意</option>
            <option value={true}>必須</option>
          </select>
        </label>
      </fieldset>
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
              required: false,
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
          disabled={pendingAction !== null || surveyExpired}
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
        <InlineMarkdown
          parts={markdownInline(question.label || "（質問文を入力）")}
        />
        <small class={question.required ? "form-required" : "form-optional"}
          >{surveyQuestionFormats[question.format]}・{question.required
            ? "必須"
            : "任意"}</small
        >
        {#if question.hint}
          <p class="form-hint">
            <InlineMarkdown parts={markdownInline(question.hint)} />
          </p>
        {/if}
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
      <InlineMarkdown
        parts={markdownInline(
          surveyDraft.partnerQuestion.label || "（質問文を入力）",
        )}
      />
      <small
        class={surveyDraft.partnerQuestion.required
          ? "form-required"
          : "form-optional"}
        >単一選択・{surveyDraft.partnerQuestion.required
          ? "必須"
          : "任意"}</small
      >
      <ul>
        {#each partnerInterestOptions as option (option.value)}
          <li>{option.label}</li>
        {/each}
        {#if !surveyDraft.partnerQuestion.required}<li>未回答</li>{/if}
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
  .letter-editor form {
    display: grid;
    gap: 0.75rem;
  }
  .letter-editor form p {
    margin: 0;
  }
  .letter-editor form :global(button[type="submit"]) {
    justify-self: start;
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
  .survey-markdown-hint {
    margin: 0;
    overflow-wrap: anywhere;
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
      grid-template-columns: repeat(2, minmax(0, 1fr));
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
