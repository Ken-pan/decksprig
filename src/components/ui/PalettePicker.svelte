<script lang="ts">
  import { Check } from '@lucide/svelte';
  import { choiceTabStop, navigateChoice } from './exclusive-choice';
  import { palettes } from './palettes';

  let { value = $bindable(''), compact = false, onchange }: {
    value?: string; compact?: boolean; onchange?: (id: string) => void;
  } = $props();
  const options = palettes.map(({ id, ...rest }) => ({ value: id, ...rest }));
  const tabStop = $derived(choiceTabStop(options, value));
  function choose(id: string) {
    if (value === id) return;
    value = id;
    onchange?.(id);
  }
</script>

<div class="ui-palette" class:compact role="radiogroup" aria-label="Accent color">
  {#each options as option (option.value)}
    <button type="button" role="radio" aria-label={option.label} aria-checked={value === option.value}
      tabindex={tabStop === option.value ? 0 : -1} title={compact ? option.label : undefined}
      onkeydown={navigateChoice} onclick={() => choose(option.value)}>
      <span class="swatch" style:background={option.color} aria-hidden="true">
        {#if value === option.value}<Check data-ui-marker size={14} strokeWidth={2.5} />{/if}
      </span>
      {#if !compact}<span>{option.label}</span>{/if}
    </button>
  {/each}
</div>

<style>
  .ui-palette {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 4rem), 1fr));
    gap: var(--space-1);
  }
  button {
    display: flex;
    align-items: center;
    flex-direction: column;
    min-width: 0;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-1);
    color: var(--text-secondary);
    border-radius: var(--r-control);
    font-size: var(--ui-label);
    line-height: var(--ui-line-body);
    overflow-wrap: anywhere;
  }
  .swatch {
    display: grid;
    place-items: center;
    width: var(--space-6);
    height: var(--space-6);
    border-radius: 50%;
    color: white;
    box-shadow: inset 0 0 0 1px var(--palette-swatch-edge);
  }
  button[aria-checked="true"] { color: var(--text-primary); font-weight: var(--ui-weight-medium); }
  button[aria-checked="true"] .swatch { outline: 1px solid var(--text-primary); outline-offset: 3px; }
  button:hover { background: var(--state-hover); }
  button:active { background: var(--state-active); }
  .compact { grid-template-columns: repeat(auto-fit, minmax(min(100%, 2rem), 1fr)); }
  .compact button { padding: var(--space-1); min-height: max(36px, var(--control-md)); }
  @media (forced-colors: active) {
    .swatch { forced-color-adjust: none; --palette-swatch-edge: CanvasText; }
    button[aria-checked="true"] .swatch { outline-color: Highlight; }
  }
</style>
