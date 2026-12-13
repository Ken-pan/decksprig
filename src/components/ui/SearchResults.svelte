<script lang="ts">
  import { ArrowRight, MousePointer2, RectangleHorizontal, Command, Search } from '@lucide/svelte';
  import ListRow from './ListRow.svelte';
  import EmptyState from './EmptyState.svelte';
  import Button from './Button.svelte';
  import { searchResultCopy } from '../../search-result-copy';
  import type { SearchAction } from '../../search-actions';
  let {results, query='', onselect, empty = 'No matching results', description = 'Try another search or clear it to browse.', onreset, resetLabel = 'Clear search', compact = true}: {results: SearchAction[]; query?:string; onselect: (action: SearchAction) => void; empty?: string; description?: string; onreset?: () => void; resetLabel?: string; compact?: boolean} = $props();
</script>

{#snippet line(part: ReturnType<typeof searchResultCopy>['title'])}
  {part.before}{#if part.match}<mark>{part.match}</mark>{/if}{part.after}
{/snippet}

<div class="ui-command-results">
  {#each results as action (action.id)}
    {@const copy = searchResultCopy(action,query,compact)}
    {@const Icon = action.kind === 'slide' ? RectangleHorizontal : action.kind === 'object' ? MousePointer2 : Command}
    <ListRow disabled={action.disabled} data-search-kind={action.kind} onclick={() => onselect(action)}>
      <Icon size={15} aria-hidden="true" /><span class="search-result-copy"><span>{@render line(copy.title)}</span>{#if copy.detail.before || copy.detail.match}<small>{@render line(copy.detail)}</small>{/if}</span>
      {#if action.key}<kbd>{action.key}</kbd>{:else if action.kind !== 'command'}<ArrowRight size={14} aria-hidden="true" />{/if}
    </ListRow>
  {:else}<EmptyState icon={compact ? undefined : Search} title={empty} {description} density={compact ? "compact" : "roomy"}>{#if onreset}<Button variant="secondary" onclick={onreset}>{resetLabel}</Button>{/if}</EmptyState>{/each}
</div>

<style>
  mark {
    background:var(--state-selected);
    color:var(--text-primary);
    font-weight:var(--ui-weight-medium);
    border-radius:3px;
  }
  @media (forced-colors: active) { mark { text-decoration: underline; } }
</style>
