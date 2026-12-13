<script lang="ts">
  import type { Snippet } from 'svelte';
  let { label, columns = 1, children }: { label: string; columns?: 1 | 2; children: Snippet } = $props();
</script>

<div class="ui-checks" class:paired={columns === 2} role="group" aria-label={label}>
  {@render children()}
</div>

<style>
  .ui-checks { display: grid; min-width: 0; gap: var(--space-1) var(--space-3); }
  .paired { grid-template-columns: repeat(auto-fit, minmax(min(100%, max(9rem, 45%)), 1fr)); }
</style>
