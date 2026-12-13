<script lang="ts">
  import type { Snippet } from 'svelte';
  let { label, children, align = 'start' }: {
    label: string; children: Snippet; align?: 'start' | 'end' | 'between';
  } = $props();
</script>

<div class="ui-button-group" role="group" aria-label={label} data-align={align}>
  {@render children()}
</div>

<style>
  .ui-button-group { display: flex; flex-wrap: wrap; align-items: center; min-width: 0; gap: var(--control-gap); }
  [data-align="end"] { justify-content: flex-end; }
  [data-align="between"] { justify-content: space-between; }
</style>
