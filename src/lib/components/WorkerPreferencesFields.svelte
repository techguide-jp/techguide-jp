<script lang="ts">
  import {
    partnerInterestQuestion,
    preferenceAnswerMaxLength,
    partnerInterestOptions,
    surveyMultipleAnswerField,
    type WorkerPreferencesInput,
    type WorkerSurveyQuestion,
  } from "$lib/workerPreferences";
  let {
    initial,
    questions,
  }: {
    initial: WorkerPreferencesInput;
    questions: readonly WorkerSurveyQuestion[];
  } = $props();
  const id = $props.id();
  const initialValue = () => initial;
  const initialAnswers = () =>
    questions.map((_, index) => initial.answers[index] ?? "");
  let interest = $state(initialValue().partnerInterest);
  let answers = $state(
    initialAnswers().map((answer) =>
      typeof answer === "string" ? answer : "",
    ),
  );
  let choiceAnswers = $state(
    initialAnswers().map((answer) =>
      Array.isArray(answer) ? [...answer] : [],
    ),
  );
</script>

<input type="hidden" name="preferencesVersion" value={initial.version} />
<input type="hidden" name="surveyMonth" value={initial.month} />
<input type="hidden" name="surveyVersion" value={initial.surveyVersion} />
{#each questions as question, index (question)}
  {@const fieldId = `${id}-${index}`}
  {@const hintId = question.hint ? `${fieldId}-hint` : undefined}
  {#snippet label()}
    {question.label}
    <small class="form-optional">任意</small>
  {/snippet}
  {#snippet hint()}
    {#if question.hint}
      <p class="form-hint" id={hintId}>{question.hint}</p>
    {/if}
  {/snippet}
  {#if question.format === "multiple"}
    <fieldset class="answer-field answer-choices" aria-describedby={hintId}>
      <legend class="form-field-label question-label">{@render label()}</legend>
      {@render hint()}
      <!-- 未選択でも設問の位置と複数選択の形式を送信する。 -->
      <input type="hidden" name="answer" value="" />
      <input type="hidden" name={surveyMultipleAnswerField(index)} value="" />
      <div class="choices">
        {#each question.options as option (option)}
          <label
            class="choice"
            class:selected={choiceAnswers[index].includes(option)}
          >
            <input
              type="checkbox"
              name={surveyMultipleAnswerField(index)}
              value={option}
              bind:group={choiceAnswers[index]}
            />
            <span>{option}</span>
          </label>
        {/each}
      </div>
    </fieldset>
  {:else}
    <div class="answer-field">
      <label class="form-field-label question-label" for={fieldId}>
        {@render label()}
      </label>
      {@render hint()}
      {#if question.format === "single"}
        <select
          id={fieldId}
          name="answer"
          aria-describedby={hintId}
          bind:value={answers[index]}
        >
          <option value="">未回答</option>
          {#each question.options as option (option)}
            <option value={option}>{option}</option>
          {/each}
        </select>
      {:else}
        <textarea
          id={fieldId}
          name="answer"
          rows="3"
          maxlength={preferenceAnswerMaxLength}
          aria-describedby={hintId}
          bind:value={answers[index]}></textarea>
      {/if}
    </div>
  {/if}
{/each}
<fieldset class="answer-field answer-choices">
  <legend
    ><span class="form-field-label question-label"
      >{partnerInterestQuestion}
      <small class="form-required">必須</small></span
    ></legend
  >
  <div class="choices">
    {#each partnerInterestOptions as option (option.value)}
      <label class="choice" class:selected={interest === option.value}>
        <input
          type="radio"
          name="partnerInterest"
          value={option.value}
          bind:group={interest}
          required
        />
        <span>{option.label}</span>
      </label>
    {/each}
  </div>
  <p class="form-hint">回答は案件紹介や参画を確約するものではありません。</p>
</fieldset>

<style>
  .answer-field {
    display: grid;
    gap: 0.5rem;
  }
  .answer-field .form-hint {
    margin: 0;
  }
  .question-label {
    display: block;
    font-size: 1rem;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  .question-label small {
    margin-inline-start: 0.375rem;
    vertical-align: middle;
  }
  .answer-choices {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  .answer-choices legend {
    max-width: 100%;
    margin-block-end: 0.5rem;
    padding: 0;
  }
  textarea,
  select {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }
  .choices {
    display: grid;
    gap: 0.5rem;
  }
  .choice {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    min-height: 3rem;
    padding: 0.625rem 0.875rem;
    border: 1px solid #94a3b8;
    border-radius: 0.5rem;
    line-height: 1.5;
    cursor: pointer;
  }
  .choice:hover {
    background: #f8fafc;
  }
  .choice.selected {
    border-color: #0f766e;
    background: #f0fdfa;
  }
  .choice input {
    margin: 0;
  }
  .choice span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .choice:has(input:focus-visible) {
    outline: 2px solid #0f766e;
    outline-offset: 2px;
  }
</style>
