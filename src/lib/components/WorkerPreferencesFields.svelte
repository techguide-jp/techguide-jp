<script lang="ts">
  import {
    partnerInterestQuestion,
    preferenceAnswerMaxLength,
    partnerInterestOptions,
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
  let interest = $state(initialValue().partnerInterest);
  let answers = $state([...initialValue().answers]);
</script>

<input type="hidden" name="preferencesVersion" value={initial.version} />
<input type="hidden" name="surveyMonth" value={initial.month} />
<input type="hidden" name="surveyVersion" value={initial.surveyVersion} />
{#each questions as question, index (question)}
  {@const fieldId = `${id}-${index}`}
  <div class="answer-field">
    <label class="form-field-label" for={fieldId}>
      {question.label}
      <small class="form-optional">任意</small>
    </label>
    {#if question.hint}
      <p class="form-hint" id={`${fieldId}-hint`}>{question.hint}</p>
    {/if}
    <textarea
      id={fieldId}
      name="answer"
      rows="3"
      maxlength={preferenceAnswerMaxLength}
      aria-describedby={question.hint ? `${fieldId}-hint` : undefined}
      bind:value={answers[index]}></textarea>
  </div>
{/each}
<fieldset>
  <legend
    ><span class="form-field-label"
      >{partnerInterestQuestion}
      <small class="form-required">必須</small></span
    ></legend
  >
  <div class="choices">
    {#each partnerInterestOptions as option (option.value)}
      <label class="choice" class:selected={interest === option.value}
        ><input
          type="radio"
          name="partnerInterest"
          value={option.value}
          bind:group={interest}
          required
        />{option.label}</label
      >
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
  textarea {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }
  fieldset {
    min-width: 0;
  }
  legend {
    max-width: 100%;
  }
  .choices {
    display: grid;
    gap: 0.5rem;
    margin: 0.75rem 0;
  }
  .choice {
    display: flex;
    align-items: center;
    min-height: 3rem;
    padding: 0.75rem;
    border: 1px solid #94a3b8;
    border-radius: 0.375rem;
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
    width: 1rem;
  }
</style>
