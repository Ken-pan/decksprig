<script lang="ts">
  import type { Snippet } from 'svelte';
  import { X } from '@lucide/svelte';
  import IconButton from './IconButton.svelte';

  let {
    title, headerActions, subtitle, titleId, closeLabel = 'Close', onclose,
    heading = $bindable(), hidden = false, compact = false, class: className = ''
  }: {
    title: string; headerActions?: Snippet; subtitle?: string; titleId?: string;
    closeLabel?: string; onclose: () => void; heading?: HTMLHeadingElement;
    hidden?: boolean; compact?: boolean; class?: string;
  } = $props();
</script>

<header class="{compact ? 'ui-popover-head' : 'modal-head ui-dialog-header'} {className}" {hidden}>
  <div class="dialog-heading">
    <h2 id={titleId} bind:this={heading} tabindex="-1">{title}</h2>
    {#if subtitle}<p class="dialog-subtitle">{subtitle}</p>{/if}
  </div>
  <div class="dialog-header-actions" class:ui-popover-head-actions={compact}>
    {@render headerActions?.()}
    <IconButton label={closeLabel} size={compact ? 'sm' : 'lg'} onclick={onclose}>
      <X size={16} aria-hidden="true" />
    </IconButton>
  </div>
</header>
