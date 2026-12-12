<script lang="ts">
  import {onMount} from 'svelte';
  import {File, History, Hourglass, ImageOff} from '@lucide/svelte';
  import SlideThumbnail from './SlideThumbnail.svelte';
  import {observeThumbnail} from '../core/thumbnail-visibility';
  import {jsonRequest} from '../core/json-request';
  import type {LibraryDocument} from '../core/document-library-view';
  import type {LibraryPreview} from '../core/library-summary';
  import type {LibraryPreviewQueue} from '../core/library-preview-queue';

  let {document, queue}: {document: LibraryDocument; queue: LibraryPreviewQueue} = $props();
  const messages = {
    loading: {icon: Hourglass, label: 'Loading preview…', description: 'Loading preview.'},
    failed: {icon: ImageOff, label: 'Preview unavailable', description: 'Preview unavailable. Open the document to view it.'},
    stale: {icon: History, label: 'Document changed', description: 'Document changed. Refresh the library for a new preview.'},
    empty: {icon: File, label: 'No slide to preview', description: 'No slide to preview.'},
  };
  let host: HTMLSpanElement;
  let visible = $state(false);
  let preview = $state.raw<LibraryPreview | keyof typeof messages | 'idle'>('idle');
  let showLoading = $state(false);
  const message = $derived(typeof preview === 'string' && preview !== 'idle' && (preview !== 'loading' || showLoading)
    ? messages[preview] : undefined);

  onMount(() => observeThumbnail(host, value => {visible = value;}));
  $effect(() => {
    const target = document;
    showLoading = false;
    if (!visible) { preview = 'idle'; return; }
    preview = 'loading';
    const controller = new AbortController();
    const {signal} = controller;
    // Keep fast loads and scrolling quiet. A slow preview never disables opening.
    const delay = setTimeout(() => { showLoading = true; }, 300);
    const revision = target.revision === undefined ? '' : `?revision=${target.revision}`;
    void queue.run(() => jsonRequest<LibraryPreview>(`/api/decks/${target.id}/preview${revision}`, 'GET', undefined,
      (input, init) => fetch(input, {...init, signal})), signal)
      .then(result => {
        if (signal.aborted) return;
        if (result.id !== target.id || (target.revision !== undefined && result.revision !== target.revision)) {
          preview = 'stale';
        } else preview = result.firstSlide ? result : 'empty';
      }).catch(error => {
        if (!signal.aborted) preview = error?.status === 409 ? 'stale' : 'failed';
      }).finally(() => clearTimeout(delay));
    return () => { clearTimeout(delay); controller.abort(); };
  });
</script>

<span class="doc-library-cover" aria-hidden="true" bind:this={host} data-preview-state={typeof preview === 'string' ? preview : 'ready'}>
  {#if typeof preview !== 'string' && preview.firstSlide}
    <div class="doc-library-preview" style:aspect-ratio={`${preview.width} / ${preview.height}`} style:width={`${Math.min(100, (preview.width / preview.height) / (16 / 9) * 100)}%`}>
      <SlideThumbnail deck={preview} slide={preview.firstSlide} original={Boolean(preview.firstSlide.source?.render)} />
    </div>
  {:else if message}
    <span class="preview-message">
      <message.icon size={18} strokeWidth={1.5} />
      <span class="preview-label">{message.label}</span>
    </span>
  {/if}
</span>
{#if message}<span class="sr-only">{message.description}</span>{/if}

<style>
  .preview-message {
    display: grid;
    justify-items: center;
    gap: 8px;
    padding: 8px;
    text-align: center;
    color: var(--text-secondary);
    font-size: var(--ui-meta);
    line-height: var(--ui-line-body);
    white-space: normal;
  }
  :global(.doc-library-files[data-view='list']) .preview-label { display: none; }
</style>
