<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { Button, SearchField, SegmentedControl } from './ui';
  import {searchSelection} from '../search-result-copy';
  import SearchResults from './ui/SearchResults.svelte';
  import { findSearchActions, type SearchAction, type SearchScope } from '../search-actions';
  let {actions, initialQuery = '', initialScope = 'all', onselect}: {actions: SearchAction[]; initialQuery?: string; initialScope?: SearchScope; onselect: (action: SearchAction) => void} = $props();
  let query = $state(untrack(() => initialQuery)), scope = $state<SearchScope>(untrack(() => initialScope)), limit = $state(60);
  const results = $derived(findSearchActions(actions, query, scope));
  const visible = $derived(results.slice(0, limit));
  let input = $state<HTMLDivElement>(), root = $state<HTMLDivElement>();
  const searchInput = () => input?.querySelector('input');
  const resultButtons = () => Array.from(root?.querySelectorAll<HTMLButtonElement>('.ui-command-results > button') ?? []);
  onMount(() => { searchInput()?.focus({preventScroll: true}); });
  $effect(() => { query; scope; limit = 60; root?.querySelector('.ui-command-results')?.scrollTo(0, 0); });
  function run(action: SearchAction) { if (!action.disabled) onselect(searchSelection(action,query)); }
  function reset() {
    if (query.trim()) query = '';
    else scope = 'all';
    searchInput()?.focus();
  }
  async function showMore() {
    const from = limit;
    limit += 60;
    await tick();
    const buttons = resultButtons();
    const next = buttons.slice(from).find(button => !button.disabled);
    const more = root?.querySelector<HTMLButtonElement>('.search-more');
    (next ?? more ?? buttons.filter(button => !button.disabled).at(-1) ?? searchInput())?.focus();
  }
  function key(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey || event.metaKey || event.ctrlKey) return;
    const search = searchInput(), buttons = resultButtons().filter(button => !button.disabled), index = buttons.indexOf(event.target as HTMLButtonElement);
    if (event.key === 'Enter' && event.target === search) { const first = visible.find(action => !action.disabled); if (first) { event.preventDefault(); run(first); } return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    if (event.target !== search && index < 0 || event.target === search && ['Home', 'End'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    if (event.key==='ArrowDown' && index>=0 && index===buttons.length-1 && limit<results.length) {
      void showMore(); return;
    }
    if (event.target === search) buttons[event.key === 'ArrowDown' ? 0 : buttons.length - 1]?.focus();
    else if (event.key === 'Home' || event.key === 'End') buttons[event.key === 'Home' ? 0 : buttons.length - 1]?.focus();
    else if (event.key === 'ArrowUp' && index === 0 || event.key === 'ArrowDown' && index === buttons.length - 1) search?.focus();
    else buttons[index + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="search-workspace" bind:this={root} onkeydown={key}>
  <div bind:this={input}><SearchField label="Search slides, objects, and commands" bind:value={query} data-dialog-autofocus placeholder="Search this document or commands…" /></div>
  <SegmentedControl class="search-scopes" label="Search scope" options={[{value:'all',label:'All'},{value:'slide',label:'Slides'},{value:'object',label:'Objects'},{value:'command',label:'Commands'}]} value={scope} onchange={value => scope = value as SearchScope} />
  <div class="search-workspace-status" role="status">{#if results.length>limit}{limit} of {/if}{results.length} {results.length === 1 ? 'result' : 'results'}</div>
  <SearchResults {query} results={visible} onselect={run} compact={false} empty={query.trim() ? 'No matching results' : scope === 'object' ? 'No objects to search' : scope === 'slide' ? 'No slides to search' : 'No results in this scope'} description={query.trim() ? 'Try another search or choose All to expand the scope.' : 'Choose All to browse the available document content and commands.'} resetLabel={query.trim() ? 'Clear search' : 'Search all'} onreset={reset} />
  {#if results.length > limit}<Button variant="quiet" class="search-more" onclick={showMore}>Show more results</Button>{/if}
</div>

<style>
  @media (min-width: 1024px) {
    :global(.modal.wide:has(.search-workspace)) { width:clamp(820px,52rem,1240px); }
    .search-workspace > :global(.ui-command-results) {
      max-height:clamp(280px, min(52dvh, calc(100dvh - 12rem - 120px)), 880px);
      scroll-padding:4px;
    }
    .search-workspace :global(.search-scopes > button) { min-height:32px; font-size:var(--ui-text); }
  }
</style>
