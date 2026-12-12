<script lang="ts">
  import {Check, ChevronLeft, ChevronRight, History, ScanSearch} from '@lucide/svelte';
  import {tick} from 'svelte';
  import {editor, api} from '../core/editor.svelte';
  import {copyDeck} from '../core/workspace-view';
  import {countLabel, workspaceOpenError} from '../core/ui-copy';
  import {slideSearchText} from '../core/slide-label';
  import type {Deck} from '../core/model';
  import type {HistorySummary} from '../core/history-summary';
  import {Button, DialogFooter, EmptyState, IconButton, SegmentedControl} from './ui';
  import Notice from './ui/Notice.svelte';
  import FeedbackState from './FeedbackState.svelte';
  import SlideThumbnail from './SlideThumbnail.svelte';

  let {deckId,onrestored,onclose}:{deckId:string;onrestored:(id:string)=>void;onclose:()=>void}=$props();
  const date = new Intl.DateTimeFormat('en-US', {month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
  let versions = $state.raw<HistorySummary[]>([]);
  let selected = $state.raw<HistorySummary>();
  let saved = $state.raw<Deck>();
  let loading = $state(true), restoring = $state(false);
  let loadError = $state(''), previewError = $state(''), restoreError = $state('');
  let view = $state('saved'), anchor = $state('');
  let content: HTMLDivElement, active: AbortController | undefined;

  const current = $derived(editor.deck?.id === deckId ? editor.deck : undefined);
  // Keep the chosen slide across revisions, even when an intermediate version lacks it.
  const match = $derived(saved?.slides.findIndex(s => s.id === anchor) ?? -1);
  const index = $derived(Math.max(0,match));
  const savedSlide = $derived(saved?.slides[index]);
  const currentIndex = $derived(current?.slides.findIndex(s => s.id === savedSlide?.id) ?? -1);
  const comparing = $derived(view === 'current');
  const shown = $derived(comparing ? current : saved);
  const shownIndex = $derived(comparing ? currentIndex : index);
  const slide = $derived(shown?.slides[shownIndex]);
  const moved = $derived(comparing && (currentIndex !== index || current?.slides.length !== saved?.slides.length));
  const canRestore = $derived(!!current && !!savedSlide && saved?.revision === selected?.revision && !previewError);

  function begin() {
    active?.abort();
    active = new AbortController();
    return active.signal;
  }

  async function load(id:string, retry=false) {
    const signal = begin();
    loading = true;
    versions = [];
    saved = undefined;
    selected = undefined;
    previewError = restoreError = loadError = '';
    restoring = false;
    try {
      const items = await api<HistorySummary[]>('/api/decks/' + id + '/history','GET',undefined,signal);
      if (signal.aborted || !current) return;
      versions = items;
      anchor = editor.activeId;
    } catch (failure) {
      if (!signal.aborted) loadError = workspaceOpenError(failure);
    } finally {
      if (!signal.aborted) {
        loading = false;
        if (versions.length) void preview(versions[0]);
        if (retry) {
          await tick();
          content?.querySelector<HTMLButtonElement>('button')?.focus();
        }
      }
    }
  }

  $effect(() => {
    void load(deckId);
    return () => active?.abort();
  });

  async function preview(version:HistorySummary) {
    if (restoring || !current) return;
    const signal = begin();
    selected = version;
    view = 'saved';
    saved = undefined;
    previewError = restoreError = '';
    try {
      const deck = await api<Deck>('/api/decks/' + deckId + '/history/' + version.revision,'GET',undefined,signal);
      if (signal.aborted || !current) return;
      if (deck.id !== deckId || deck.revision !== version.revision || !deck.slides?.length) {
        throw new Error('This version is unavailable. Try again or select a different version.');
      }
      saved = deck;
    } catch (failure) {
      if (!signal.aborted && current) previewError = workspaceOpenError(failure);
    }
  }

  function browse(to:number) {
    if (!restoring && saved?.slides[to]) anchor = saved.slides[to].id;
  }

  function keys(event:KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        restoring || !selected || !(event.target instanceof Element) || !content?.closest('dialog[open]')?.contains(event.target)) return;
    const key = event.key;
    const option = event.target.closest('.version-option');
    if (option && ['ArrowUp','ArrowDown','Home','End'].includes(key)) {
      event.preventDefault();
      const next = key === 'Home' ? 0 : key === 'End' ? versions.length - 1 : versions.indexOf(selected) + (key === 'ArrowUp' ? -1 : 1);
      const choice = content.querySelectorAll<HTMLButtonElement>('.version-option')[next];
      if (choice && choice !== option) { choice.focus(); choice.click(); }
      return;
    }
    if (event.target.closest('.ui-segmented') && key.startsWith('Arrow')) return;
    if (saved && ['ArrowLeft','ArrowRight','PageDown','PageUp'].includes(key)) {
      event.preventDefault();
      browse(index + (key === 'ArrowLeft' || key === 'PageUp' ? -1 : 1));
    }
  }

  async function restore() {
    if (restoring || !canRestore || !saved) return;
    const signal = active?.signal;
    restoring = true;
    restoreError = '';
    try {
      // Create from the exact reviewed snapshot. Never fetch a different version on confirmation.
      const copy = copyDeck(saved, saved.title + ' · Restored copy');
      await editor.create(copy);
      onrestored(copy.id);
    } catch (failure) {
      if (!signal?.aborted && current) {
        restoreError = workspaceOpenError(failure);
        await tick();
        content?.querySelector('[role="alert"]')?.scrollIntoView({block:'nearest',behavior:'instant'});
      }
    } finally {
      if (!signal?.aborted) restoring = false;
    }
  }
</script>

<svelte:window onkeydown={keys} />

<div class="history-content" bind:this={content} data-modal-tabs>
  {#if loading}
    <FeedbackState state="loading" title="Loading versions…" density="compact" />
  {:else if loadError}
    <FeedbackState state="error" title="Version history unavailable" description={loadError} density="compact">
      <Button variant="secondary" onclick={() => void load(deckId,true)}>Retry</Button>
    </FeedbackState>
  {:else if selected}
    {@const revision = selected.revision}
    <div class="history-review">
      <div class="version-pane">
        <h3>Saved versions</h3>
        <div class="version-list" role="listbox" aria-label="Saved versions" aria-orientation="vertical">
          {#each versions as item (item.revision)}
            {@const chosen = revision === item.revision}
            <button type="button" class="version-option" role="option" aria-selected={chosen} aria-disabled={restoring || undefined}
              tabindex={chosen ? 0 : -1} title={item.title}
              onclick={event => {event.currentTarget.focus(); if (!chosen) void preview(item);}}>
              <span class="version-name"><span>Version {item.revision} <span class="version-meta">· {countLabel(item.count,'slide')}</span></span>{#if chosen}<Check size={16} aria-hidden="true" />{/if}</span>
              <span class="version-date">{date.format(new Date(item.updatedAt))}</span>
            </button>
          {/each}
        </div>
      </div>

      <div class="version-preview">
        <div class="preview-toolbar">
          <SegmentedControl class="history-view" label="Preview content" disabled={!saved || restoring}
            options={[{value:'saved',label:'Version ' + revision},{value:'current',label:'Current document'}]} bind:value={view} />
          <div class="slide-navigation" role="group" aria-label={'Slides in version ' + revision}>
            <IconButton label="Previous slide" aria-keyshortcuts="PageUp ArrowLeft" aria-disabled={!saved || restoring || index === 0} onclick={() => browse(index-1)}><ChevronLeft size={16}/></IconButton>
            <span>{moved ? 'Saved ' : ''}{saved ? index + 1 : '–'} / {selected.count}</span>
            <IconButton label="Next slide" aria-keyshortcuts="PageDown ArrowRight" aria-disabled={!saved || restoring || index >= selected.count - 1} onclick={() => browse(index+1)}><ChevronRight size={16}/></IconButton>
          </div>
        </div>

        {#if previewError}
          <div class="preview-state">
            <FeedbackState state="error" title={'Could not load version ' + revision} description={previewError} density="compact">
              <Button variant="secondary" onclick={() => {
                content.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
                if (selected) void preview(selected);
              }}>Retry preview</Button>
            </FeedbackState>
          </div>
        {:else if !saved}
          <div class="preview-state">
            <FeedbackState state="loading" title={'Loading version ' + revision + '…'} density="compact" />
          </div>
        {:else if shown && slide}
          <div class="preview-stage">
            <div class="preview-artwork" style:--ratio={shown.width / shown.height}
              role="img" aria-label={slideSearchText(slide,shownIndex).slice(0,220)}>
              <SlideThumbnail deck={shown} {slide} active />
            </div>
          </div>
        {:else}
          <div class="preview-state">
            <EmptyState icon={ScanSearch} density="compact" title="This slide isn’t in the current document" description="Choose another slide or return to the saved version." />
          </div>
        {/if}

        <div class="preview-caption" aria-live="polite" aria-atomic="true">
          <span class="preview-title" title={shown?.title ?? selected.title}>{shown?.title ?? selected.title}</span>
          {#if slide && shown}
            <span class="sr-only">{comparing ? 'Current document' : 'Version ' + revision} · Slide {shownIndex + 1} of {shown.slides.length}</span>
            {#if moved}<span aria-hidden="true">Current slide {shownIndex + 1} of {shown.slides.length}</span>{/if}
            {#if slide.hidden}<span>Hidden slide</span>{/if}
          {:else if saved && comparing}
            <span>No matching slide</span>
          {:else}
            <span>{countLabel(selected.count,'slide')}</span>
          {/if}
        </div>
        {#if saved && match < 0}
          <p class="version-note" role="status">The selected slide isn’t in this version. Showing the first slide instead.</p>
        {/if}
      </div>
    </div>
    {#if restoreError}
      <Notice tone="error" title="Could not restore this version" message={restoreError} />
    {/if}
    <DialogFooter inset>
      {#snippet info()}
        <span role="status">{restoring ? 'Creating a copy…' : 'Your current document stays unchanged.'}</span>
      {/snippet}
      {#snippet actions()}
        <Button variant="primary" busy={restoring} disabled={!canRestore} onclick={restore}>
          {restoreError ? 'Retry restore' : 'Restore version ' + revision + ' as a copy'}
        </Button>
      {/snippet}
    </DialogFooter>
  {:else}
    <EmptyState icon={History} title="No previous versions yet" description="Earlier versions appear here after you edit and save this document.">
      <Button variant="secondary" onclick={onclose}>Back to editor</Button>
    </EmptyState>
  {/if}
</div>

<style>
  .history-content {
    --preview-height: clamp(126px, calc(var(--ui-viewport-height, 100dvh) - 190px - 8.625rem), 308px);
    min-width: 0;
  }
  .history-review { display: grid; grid-template-columns: minmax(180px,26%) minmax(0,1fr); gap: 24px; }
  .version-pane, .version-preview { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .version-pane h3 { display: flex; align-items: center; min-height: var(--control-md); margin: 0; }
  .version-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex: 1 1 0;
    height: 0;
    min-height: 0;
    overflow: auto;
    scroll-padding: 4px;
    overscroll-behavior: contain;
  }
  .version-option {
    display: grid;
    gap: 2px;
    justify-content: stretch;
    flex: none;
    padding: 12px;
    text-align: left;
    border: 0;
    border-radius: var(--radius-md);
    background: transparent;
    color: var(--text-primary);
    font-size: var(--ui-body);
    line-height: var(--ui-line-body);
    overflow-wrap: anywhere;
  }
  .version-option:not([aria-disabled]):hover { background: var(--fill-subtle); }
  .version-option[aria-selected="true"] { background: var(--fill-subtle); box-shadow: inset 0 0 0 1px var(--control-selected-border); }
  .version-option:focus-visible { outline: 2px solid var(--accent-line); outline-offset: -2px; box-shadow: none; }
  .version-name { display: flex; align-items: center; justify-content: space-between; gap: 4px; font-weight: var(--ui-weight-medium); }
  .version-meta { font-weight: var(--ui-weight-normal); }
  .version-meta, .version-date, .preview-caption, .version-note { font-size: var(--ui-meta); color: var(--text-secondary); }
  .preview-toolbar, .preview-caption { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px; }
  .preview-toolbar :global(.history-view) { max-width: 100%; }
  .preview-toolbar :global(.history-view > button) { height: auto; min-height: 32px; padding-inline: 12px; white-space: normal; line-height: var(--ui-line-control); }
  .slide-navigation { display: flex; align-items: center; gap: 4px; margin-left: auto; }
  .slide-navigation span { min-width: 3.5rem; text-align: center; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .preview-stage, .preview-state {
    display: grid;
    place-items: center;
    min-height: var(--preview-height);
    border-radius: var(--radius-md);
    background: var(--surface-sunken);
  }
  .preview-state { padding: 16px; }
  .preview-stage { height: var(--preview-height); container-type: size; overflow: hidden; }
  .preview-artwork {
    width: min(100cqw, calc(100cqh * var(--ratio)));
    aspect-ratio: var(--ratio);
    pointer-events: none;
  }
  .preview-title { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .version-note { margin: 0; }
  .history-review:has(.version-note) { --preview-height: clamp(126px, calc(var(--ui-viewport-height, 100dvh) - 208px - 9.625rem), 308px); }
  .history-content :global(.ui-notice) { margin-top: 16px; scroll-margin-bottom: 80px; }
  .history-content :global(.dialog-footer-actions > .text-btn) { white-space: normal; }
  @media (max-width: 44rem) {
    .history-review { grid-template-columns: minmax(0,1fr); gap: 16px; }
    .version-pane { gap: 4px; }
    .version-pane h3 { min-height: 0; }
    .version-list { flex: none; height: 7.5rem; }
    .version-option { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px 12px; padding: 8px 12px; }
  }
  @media (forced-colors: active) {
    .preview-stage { outline: 1px solid CanvasText; outline-offset: -1px; }
    .version-option[aria-selected="true"] { outline: 1px solid Highlight; outline-offset: -1px; }
    .version-option:focus-visible { outline: 2px solid Highlight; outline-offset: -2px; }
  }
</style>
