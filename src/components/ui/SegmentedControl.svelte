<script lang="ts">
  import { uiIndicator } from '../../ui-motion';
  import { choiceTabStop, navigateChoice } from './exclusive-choice';
  type Option = {value: string; label: string; disabled?: boolean; title?: string; ariaLabel?: string};
  let {label, options, value = $bindable(''), disabled = false, onchange, class: className = ''}: {label: string; options: readonly Option[]; value?: string; disabled?: boolean; onchange?: (value: string) => void; class?: string} = $props();
  const tabStop = $derived(choiceTabStop(options, value));
  function choose(next: string) {
    if (disabled || value === next) return;
    value = next;
    onchange?.(next);
  }
</script>

<div class="seg ui-segmented {className}" role="radiogroup" aria-label={label} aria-disabled={disabled || undefined} use:uiIndicator>
  {#each options as option (option.value)}<button type="button" role="radio" disabled={disabled || option.disabled} title={option.title} aria-label={option.ariaLabel} aria-checked={value === option.value} tabindex={tabStop === option.value ? 0 : -1} onclick={() => choose(option.value)} onkeydown={navigateChoice}>{option.label}</button>{/each}
</div>
