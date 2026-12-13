<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ChevronDown } from '@lucide/svelte';
  import { uiDisclosure } from '../../ui-motion';
  let { label, note, summary = $bindable(), class: className = '', open = $bindable(false), children, divided = false }: {
    label: string; note?: string; summary?: HTMLElement; class?: string; open?: boolean; children: Snippet; divided?: boolean;
  } = $props();
</script>

<details class="ui-disclosure {className}" class:divided bind:open use:uiDisclosure={value => open = value}>
  <summary bind:this={summary}>
    <span>{label}</span>
    {#if note}<small>{note}</small>{/if}
    <ChevronDown size={14} aria-hidden="true" />
  </summary>
  <div class="ui-disclosure-body">{@render children()}</div>
</details>

<style>
  .ui-disclosure { min-width: 0; }
  .divided { border-top: 1px solid var(--border-subtle); padding-top: var(--space-2); }
  summary { display: flex; align-items: center; gap: var(--space-2); list-style: none; cursor: pointer; border-radius: var(--r-control); color: var(--text-primary); min-height: var(--control-md); padding: var(--space-2); margin-inline: calc(-1 * var(--space-2)); font-size: var(--ui-text); line-height: var(--ui-line-control); }
  summary::-webkit-details-marker { display: none; }
  summary span { flex: 1; overflow-wrap: anywhere; }
  summary small { color: var(--text-secondary); font-size: var(--ui-label); }
  summary :global(svg) { flex: none; color: var(--text-secondary); transition: transform var(--dur-fast); }
  details[open] > summary:not([aria-expanded="false"]) :global(svg) { transform: rotate(180deg); }
  summary:hover { background: var(--state-hover); }
  summary:focus-visible { outline: 2px solid var(--accent-line); outline-offset: -2px; }
  .ui-disclosure-body { display: flex; flex-direction: column; min-width: 0; gap: var(--ui-group-gap, var(--space-3)); padding-block: var(--space-2); }
  :global([data-ui-motion="reduced"]) summary :global(svg) { transition: none; }
  @media(prefers-reduced-motion:reduce) { summary :global(svg) { transition: none; } }
</style>
