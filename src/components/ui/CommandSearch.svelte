<script lang="ts">
  import { Search } from '@lucide/svelte';
  import Button from './Button.svelte';
  import PopoverPanel from './PopoverPanel.svelte';
  import SearchWorkspace from '../SearchWorkspace.svelte';
  import type { SearchAction } from '../../search-actions';

  let {actions, onexpand, class: className = ''}: {actions: SearchAction[]; onexpand: (query: string) => void; class?: string} = $props();
  const id = $props.id();
  let trigger = $state<HTMLDivElement>();
  let panel = $state<{toggle: () => void; show: () => void; close: () => void}>();
  let open = $state(false);
  export function toggle() { panel?.toggle(); }
  export function close() { panel?.close(); }
  export function focus() { trigger?.querySelector('button')?.focus({preventScroll: true}); }
  function dismiss() { close(); focus(); }
  function expand(query: string) { dismiss(); onexpand(query); }
  function select(action: SearchAction) { dismiss(); action.run(); }
</script>

<div class="ui-command-trigger {className}" bind:this={trigger}>
  <Button kind="icon" aria-label="Search" title="Search · ⌘K" aria-haspopup="dialog" aria-controls={id} aria-expanded={open} popovertarget={id} onkeydown={event => { if (!event.isComposing && event.keyCode !== 229 && !event.altKey && !event.ctrlKey && !event.metaKey && event.key === 'ArrowDown') { event.preventDefault(); panel?.show(); } }}><Search size={16} aria-hidden="true" /></Button>
</div>
<PopoverPanel bind:this={panel} bind:open anchor={trigger} {id} title="Search" class="ui-command-popover" width={340} height={856} autoHeight>
  <SearchWorkspace {actions} onselect={select} onexpand={expand}/>
</PopoverPanel>

<style>
  @media (min-width: 1024px) {
    :global(.ui-popover-panel.ui-command-popover) { width: clamp(384px, 24rem, 640px); }
  }
</style>
