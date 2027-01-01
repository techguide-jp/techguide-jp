<script lang="ts">
  import Task from "$lib/reviews/Task.svelte";
  import type { PageProps } from "./$types";
  let { data }: PageProps = $props();
</script>

{#key data.task.id}<Task {data} />{/key}
