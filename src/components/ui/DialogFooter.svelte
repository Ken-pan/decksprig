<script lang="ts">
  import { insetFooter } from './dialog-gutter';
  import type { Snippet } from 'svelte';

  let {
    info, actions, children, placement = 'frame', stacked = false, class: className = ''
  }: {
    info?: Snippet; actions?: Snippet; children?: Snippet;
    placement?: 'frame' | 'inset' | 'flush';
    stacked?: boolean; class?: string;
  } = $props();
</script>

<footer
  use:insetFooter={placement === 'inset'}
  class="dialog-footer {className}"
  class:dialog-footer-inset={placement === 'inset'}
  class:dialog-footer-flush={placement === 'flush'}
  class:dialog-footer-stacked={stacked}
  class:dialog-footer-responsive={Boolean(info && actions)}
>
  {#if children}
    {@render children()}
  {:else}
    {#if info}<div class="dialog-footer-info">{@render info()}</div>{/if}
    {#if actions}<div class="dialog-footer-actions">{@render actions()}</div>{/if}
  {/if}
</footer>
