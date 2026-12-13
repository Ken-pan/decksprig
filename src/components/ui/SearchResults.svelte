<script lang="ts">
  import {
    ArrowRight, Bell, Blocks, ChartColumn, Circle, Command, Copy, EyeOff, FilePlus2, FileUp, FolderOpen,
    Grid2X2, Image, Keyboard, Layers, LayoutTemplate, Library, MousePointer2, Palette, PanelLeft, PanelRight,
    PanelsTopLeft, Play, RectangleHorizontal, Redo2, Search, Settings2, Shapes, Sparkles, Square, Table2, Type, Undo2
  } from '@lucide/svelte';
  import ListRow from './ListRow.svelte';
  import EmptyState from './EmptyState.svelte';
  import Button from './Button.svelte';
  import { searchResultCopy } from '../../search-result-copy';
  import type { SearchAction } from '../../search-actions';
  let {results, query='', onselect, empty = 'No matching results', description = 'Try another search or clear it to browse.', onreset, resetLabel = 'Clear search', compact = true}: {results: SearchAction[]; query?:string; onselect: (action: SearchAction) => void; empty?: string; description?: string; onreset?: () => void; resetLabel?: string; compact?: boolean} = $props();
  const icons: Record<string, typeof Command> = {
    'Slide sorter': Grid2X2, 'Recent notifications': Bell, 'Open document library': FolderOpen,
    'Create document from template': LayoutTemplate, 'Import document': FileUp, 'New slide': FilePlus2,
    'Layout suggestions': PanelsTopLeft, 'Insert blocks': Blocks, 'Document styles': Palette,
    'Insert text': Type, 'Insert image': Image, 'Browse photos, icons, and illustrations': Library,
    'Insert rectangle': Square, 'Insert ellipse': Circle, 'Insert table': Table2, 'Insert chart': ChartColumn,
    'Hide current slide': EyeOff, 'Duplicate current slide': Copy, Undo: Undo2, Redo: Redo2,
    'Create with AI': Sparkles, 'Open AI editor': Sparkles, 'Present document': Play,
    'Open font library': Type, 'Open layers': Layers, 'Open slides panel': PanelLeft,
    'Open editing panel': PanelRight, Settings: Settings2, 'Keyboard shortcuts': Keyboard
  };
  function iconFor(action: SearchAction) {
    if (action.kind === 'slide') return RectangleHorizontal;
    if (action.kind === 'object') return MousePointer2;
    if (action.id.startsWith('block:')) return Blocks;
    if (action.id.startsWith('selection:')) return Shapes;
    return icons[action.id.slice('command:'.length)] ?? Command;
  }
</script>

{#snippet line(part: ReturnType<typeof searchResultCopy>['title'])}
  {part.before}{#if part.match}<mark>{part.match}</mark>{/if}{part.after}
{/snippet}

<div class="ui-command-results" class:compact>
  {#each results as action (action.id)}
    {@const copy = searchResultCopy(action,query,compact)}
    {@const Icon = iconFor(action)}
    <ListRow disabled={action.disabled} data-search-kind={action.kind} onclick={() => onselect(action)}>
      <Icon size={16} aria-hidden="true"/>
      <span class="search-result-copy">
        <span>{@render line(copy.title)}</span>
        {#if copy.detail.before || copy.detail.match}<small>{@render line(copy.detail)}</small>{/if}
      </span>
      {#if action.key}<kbd>{action.key}</kbd>{:else if action.kind !== 'command'}<ArrowRight size={14} aria-hidden="true" />{/if}
    </ListRow>
  {:else}<EmptyState icon={compact ? undefined : Search} title={empty} {description} density={compact ? "compact" : "roomy"}>{#if onreset}<Button variant="secondary" onclick={onreset}>{resetLabel}</Button>{/if}</EmptyState>{/each}
</div>

<style>
  .ui-command-results { min-height: 0; overflow: auto; overscroll-behavior: contain; }
  .ui-command-results > :global(.ui-list-row) {
    gap: var(--ui-group-gap);
    padding: var(--space-2) var(--space-3);
    min-height: var(--control-lg);
    border-radius: var(--r-control);
  }
  .compact > :global(.ui-list-row) { padding-inline: var(--space-2); gap: var(--ui-field-gap); }
  .ui-command-results > :global(.ui-list-row > svg), small, kbd { flex: none; color: var(--text-secondary); }
  .ui-command-results > :global(.ui-list-row:disabled > *) { color: inherit; }
  .search-result-copy { display: grid; flex: 1; min-width: 0; gap: 2px; overflow-wrap: anywhere; }
  small { font-size: var(--ui-label); line-height: var(--ui-line-body); }
  mark { background: var(--state-selected); color: inherit; font-weight: var(--ui-weight-medium); border-radius: var(--r-item); }
  @media (forced-colors: active) { mark { text-decoration: underline; } }
</style>
