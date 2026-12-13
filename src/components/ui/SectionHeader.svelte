<script lang="ts">
  import type { Snippet } from 'svelte';
  let { title, detail, actions, id }: {
    title: string; detail?: string; actions?: Snippet; id?: string;
  } = $props();
</script>

<div class="ui-section-header">
  <h3 {id}>{title}</h3>
  {#if detail}<span>{detail}</span>{/if}
  {@render actions?.()}
</div>

<style>
  .ui-section-header { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1) var(--space-3); }
  h3 { margin: 0; font-size: var(--ui-text); font-weight: var(--ui-weight-semibold); }
  h3, span { min-width: 0; overflow-wrap: anywhere; }
  span { margin-inline-start: auto; color: var(--text-secondary); font-size: var(--ui-label); line-height: var(--ui-line-body); }
</style>
