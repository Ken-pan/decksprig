<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';
  import type { PanelLeft } from '@lucide/svelte';
  type Props = Omit<HTMLInputAttributes, 'type' | 'checked'> & {
    label: string; checked?: boolean; mixed?: boolean; icon?: typeof PanelLeft; trailing?: boolean;
  };
  let { label, checked = $bindable(false), mixed = false, icon: Glyph, trailing = false, ...attributes }: Props = $props();
</script>

<label class="ui-property-check" class:trailing>
  <input {...attributes} type="checkbox" bind:checked indeterminate={mixed} />
  <span>{#if Glyph}<Glyph size={16} aria-hidden="true" />{/if}{label}</span>
</label>

<style>
  .trailing input { order: 1; }
  span { display: flex; align-items: center; gap: var(--space-2); min-width: 0; overflow-wrap: anywhere; }
  label:has(input:disabled) { cursor: default; color: var(--text-secondary); }
</style>
