<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { countLabel } from '../../core/ui-copy';
  import { Search, X } from '@lucide/svelte';
  import type { HTMLInputAttributes } from 'svelte/elements';
  import IconButton from './IconButton.svelte';

  type Props = Omit<HTMLInputAttributes, 'value' | 'type'> & {
    label: string; value?: string; count?: number; input?: HTMLInputElement;
    inputClass?: string; onready?: (node: HTMLInputElement) => void;
    onclear?: () => void; clearOnEscape?: boolean; clearLabel?: string; trailing?: Snippet;
    type?: 'text' | 'search';
  };
  let {
    label, value = $bindable(''), count, input = $bindable(), inputClass = '',
    class: className = '', type = 'search', onready, onclear, clearOnEscape = false, onkeydown,
    clearLabel = 'Clear search', trailing, ...attributes
  }: Props = $props();
  function key(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    onkeydown?.(event);
    if (!clearOnEscape || !onclear || !value || event.key !== 'Escape' || event.defaultPrevented ||
        event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    event.stopPropagation();
    onclear();
  }
  onMount(() => { if (input) onready?.(input); });
</script>

<div class="ui-search-field {className}" class:custom-clear={!!onclear}>
  <Search size={16} aria-hidden="true" />
  <input {...attributes} onkeydown={key} {type} class={inputClass} aria-label={label} bind:this={input}
    bind:value autocomplete={attributes.autocomplete ?? 'off'} />
  {#if onclear && value}
    <IconButton label={clearLabel} size="sm" disabled={attributes.disabled} onclick={onclear}><X size={14}/></IconButton>
  {/if}
  {#if count !== undefined}<span class="ui-search-count" aria-label={countLabel(count, 'result')}>{count}</span>{/if}
  {@render trailing?.()}
</div>

<style>
  .custom-clear input::-webkit-search-cancel-button { appearance: none; }
</style>
