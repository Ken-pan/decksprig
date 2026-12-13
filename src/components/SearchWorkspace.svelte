<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { ArrowRight } from '@lucide/svelte';
  import { Button, SearchField, SegmentedControl } from './ui';
  import SearchResults from './ui/SearchResults.svelte';
  import { commandDestination } from './ui/command-navigation';
  import { countLabel } from '../core/ui-copy';
  import { searchSelection } from '../search-result-copy';
  import { findSearchActions, QUICK_SEARCH_LIMIT, type SearchAction, type SearchScope } from '../search-actions';

  let { actions, initialQuery = '', initialScope = 'all', onselect, onexpand, preview = false }: {
    actions: SearchAction[]; initialQuery?: string; initialScope?: SearchScope;
    onselect: (action: SearchAction) => void; onexpand?: (query: string) => void; preview?: boolean;
  } = $props();
  const scopes = [
    { value: 'all', label: 'All' }, { value: 'slide', label: 'Slides' },
    { value: 'object', label: 'Objects' }, { value: 'command', label: 'Commands' }
  ];
  const pageSize = 60;
  const compact = $derived(!!onexpand);
  let query = $state(untrack(() => initialQuery)), scope = $state(untrack(() => initialScope));
  let limit = $state(pageSize), input = $state<HTMLInputElement>();
  let root: HTMLDivElement;
  const results = $derived(findSearchActions(actions, query, scope, compact));
  const visible = $derived(results.slice(0, compact ? QUICK_SEARCH_LIMIT : limit));
  const hasMore = $derived(visible.length < results.length);
  const buttons = () => Array.from(root.querySelectorAll<HTMLButtonElement>('.ui-command-results > button'));
  const empty = $derived(query.trim() ? 'No matching results' : scope === 'object' ? 'No objects to search'
    : scope === 'slide' ? 'No slides to search' : 'No results in this scope');

  onMount(() => { if (!preview && !compact) input?.focus({ preventScroll: true }); });
  $effect(() => {
    query; scope;
    limit = pageSize;
    root.querySelector('.ui-command-results')?.scrollTo(0, 0);
  });
  function run(action: SearchAction) {
    if (!action.disabled) onselect(searchSelection(action, query));
  }
  function clear() {
    query = '';
    input?.focus({ preventScroll: true });
  }
  function reset() {
    if (!query.trim()) scope = 'all';
    clear();
  }
  async function showMore() {
    const from = limit;
    limit += pageSize;
    await tick();
    const rows = buttons();
    const next = rows.slice(from).find(row => !row.disabled);
    const more = root.querySelector<HTMLButtonElement>('.search-more');
    (next ?? more ?? rows.filter(row => !row.disabled).at(-1) ?? input)?.focus();
  }
  function key(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.target === input && event.key === 'Enter') {
      event.preventDefault();
      const first = visible.find(action => !action.disabled);
      if (first) run(first);
      return;
    }
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    const rows = buttons().filter(row => !row.disabled);
    const index = rows.indexOf(event.target as HTMLButtonElement);
    if (event.target !== input && index < 0) return;
    const next = commandDestination(event.key, index, rows.length, hasMore && !compact);
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    if (next === 'more') void showMore();
    else (next < 0 ? input : rows[next])?.focus();
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="command-browser" class:search-workspace={!compact} class:ui-command-body={compact}
  class:preview bind:this={root} onkeydown={key}>
  <SearchField label="Search slides, objects, and commands" bind:value={query} bind:input
    placeholder={compact ? 'Slides, objects, commands…' : 'Search this document or commands…'}
    data-popover-autofocus={compact || undefined} data-dialog-autofocus={!compact || undefined}
    clearOnEscape onclear={clear} clearLabel="Clear search text" spellcheck={false}/>
  {#if !compact}
    <SegmentedControl class="search-scopes" label="Search scope" options={scopes}
      value={scope} onchange={value => scope = value as SearchScope}/>
  {/if}
  <div class="result-info">
    <span role="status">{#if compact && !query.trim()}Suggested{:else}{#if hasMore}{visible.length} of {/if}{countLabel(results.length, 'result')}{/if}</span>
    {#if !compact && visible.length}
      <span class="key-guide"><kbd>↑</kbd><kbd>↓</kbd> Navigate <kbd>Enter</kbd> Select</span>
    {/if}
  </div>
  <SearchResults {query} {compact} results={visible} onselect={run} {empty}
    description={!query.trim() ? 'Choose All to browse other results.' : scope === 'all' ? 'Try a different name or command.' : 'Try a different search or choose All.'}
    resetLabel={query.trim() ? 'Clear search' : 'Search all'} onreset={reset}/>
  {#if onexpand}
    <div class="ui-command-more ui-popover-more">
      <Button onclick={() => onexpand?.(query)}>Expand search<ArrowRight size={14}/></Button>
    </div>
  {:else if hasMore}
    <Button class="search-more" onclick={showMore}>Show more results</Button>
  {/if}
</div>

<style>
  .command-browser { display: flex; flex-direction: column; min-width: 0; min-height: 0; gap: var(--ui-group-gap); }
  .command-browser > :global(:not(.ui-command-results)) { flex: none; }
  .command-browser > :global(.ui-command-results) { scroll-padding-block: var(--space-1); }
  .ui-command-body { flex: 1 1 auto; gap: var(--space-2); }
  .ui-command-body > :global(.ui-command-results) { max-height: min(20rem, 48dvh); }
  .result-info { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--space-2);
    color: var(--text-secondary); font-size: var(--ui-meta); font-variant-numeric: tabular-nums; }
  .ui-command-body .result-info { padding: var(--space-1) var(--space-2) 0; }
  .key-guide { display: inline-flex; align-items: center; gap: var(--space-1); }
  .key-guide kbd:last-child { margin-inline-start: var(--space-2); }
  .search-workspace > :global(.ui-command-results) { flex: 1; min-height: 6rem; }
  .search-workspace :global(.search-scopes > button) { min-height: 32px; font-size: var(--ui-text); }
  .preview { height: 25rem; }
  :global(.modal-body):has(.search-workspace) { height: min(40rem, 74dvh); }
  :global(.modal-body) .search-workspace { height: 100%; }
  @media (min-width: 1024px) {
    :global(.modal.wide):has(.search-workspace) { width: clamp(820px, 52rem, 1240px); }
  }
</style>
