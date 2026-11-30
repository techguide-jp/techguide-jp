<script lang="ts">
  import type { MarkdownInline } from "$lib/markdownInline";

  let { parts }: { parts: MarkdownInline[] } = $props();
</script>

{#each parts as part, index (index)}
  {#if part.kind === "strong"}<strong>{part.text}</strong>
  {:else if part.kind === "code"}<code>{part.text}</code>
  {:else if part.kind === "link"}<a
      href={part.href}
      target="_blank"
      rel="noreferrer">{part.text}</a
    >
  {:else}{part.text}{/if}
{/each}

<style>
  a {
    color: #0f766e;
    text-decoration: underline;
    text-underline-offset: 0.2em;
    overflow-wrap: anywhere;
  }
  a:focus-visible {
    outline: 2px solid #0f766e;
    outline-offset: 2px;
  }
  code {
    border-radius: 0.25rem;
    background: #f1f5f9;
    padding-inline: 0.25rem;
    overflow-wrap: anywhere;
  }
</style>
