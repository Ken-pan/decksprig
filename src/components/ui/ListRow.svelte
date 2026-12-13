<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  let { children, class: className = '', ...attributes }: HTMLButtonAttributes & { children: Snippet } = $props();
</script>

<button {...attributes} type="button" class="ui-list-row {className}">
  {@render children()}
</button>

<style>
  .ui-list-row {
    min-width: 0; width: 100%; display: flex; align-items: center; gap: var(--space-2);
    justify-content: space-between; text-align: start; overflow-wrap: anywhere;
    min-height: var(--control-lg); padding: var(--space-2); border: 0;
    border-radius: var(--r-control); background: transparent; color: var(--text-primary);
    font-size: var(--ui-text); line-height: var(--ui-line-body);
  }
  .ui-list-row:not(:disabled,[aria-disabled="true"]):hover { background: var(--state-hover); }
  .ui-list-row:is([aria-selected="true"],[aria-pressed="true"]) {
    background: var(--fill-subtle); box-shadow: inset 0 0 0 1px var(--control-selected-border);
  }
  .ui-list-row:focus-visible { outline: 2px solid var(--accent-line); outline-offset: -2px; box-shadow: none; }
  @media(forced-colors:active) {
    .ui-list-row:is([aria-selected="true"],[aria-pressed="true"]) { outline: 1px solid Highlight; outline-offset: -1px; }
    .ui-list-row:focus-visible { outline: 2px solid Highlight; outline-offset: -2px; }
  }
</style>
