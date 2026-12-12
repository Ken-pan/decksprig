<script module lang="ts">
  declare const __DECK_STATIC_WELCOME_COVERS__: boolean;
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { ArrowRight, ArrowUpRight, BookOpen, History, LayoutTemplate, Plus, Upload, Sparkles } from '@lucide/svelte';
  import { readActiveDocument } from '../core/runtime';
  import { Button } from './ui';
  import type { Deck } from '../core/model';
  import type { CollectionId } from '../core/template-collections';
  import editorialCover from '../assets/welcome/portfolio.webp?url';
  import studioCover from '../assets/welcome/review.webp?url';
  import signalCover from '../assets/welcome/pitch.webp?url';
  import minimalistCover from '../assets/welcome/minimal.webp?url';

  let { ontemplates, onblank, onimport, onlibrary, onresume, onai, aiReady = false }: {
    ontemplates: (collection?: CollectionId) => void;
    onblank: () => Promise<void>;
    onimport: () => void;
    onlibrary: () => void;
    onresume: (id: string) => Promise<void>;
    onai: () => void;
    aiReady?: boolean;
  } = $props();

  onMount(() => {
    const url = new URL(location.href);
    const template = url.searchParams.get('template') as CollectionId | null;
    if (!template || url.searchParams.has('document')) return;
    url.searchParams.delete('template');
    history.replaceState(null, '', url);
    ontemplates(template);
  });

  const starters = [
    { id: 'portfolio', name: 'Editorial', category: 'Portfolio', cover: editorialCover },
    { id: 'review', name: 'Studio', category: 'Project review', cover: studioCover },
    { id: 'pitch', name: 'Signal', category: 'Pitch deck', cover: signalCover },
    { id: 'minimal', name: 'Minimalist', category: 'General presentation', cover: minimalistCover },
  ] as const;
  let live = $state(!__DECK_STATIC_WELCOME_COVERS__);
  let SlideCanvas = $state<typeof import('./SlideCanvas.svelte').default>();
  let previews = $state.raw<Deck[]>([]);
  // Reopening is a deliberate action. Keep the chooser independent of a library scan.
  const lastId = readActiveDocument();
  const previous = lastId && /^[a-zA-Z0-9_.:-]{1,120}$/.test(lastId) ? lastId : null;
  let pending = $state<'blank' | 'resume' | null>(null);
  $effect(() => {
    if (!live) return;
    let disposed = false;
    // Development, changed template data and failed image requests can still
    // display the canonical editable-renderer previews.
    void Promise.all([import('../core/template-covers.json'), import('../core/font-loading'), import('./SlideCanvas.svelte')]).then(async ([covers, fonts, renderer]) => {
      const decks = covers.default as Deck[];
      await fonts.loadLibraryTypography(decks.map(deck => deck.slides[0]));
      if (!disposed) {
        SlideCanvas = renderer.default;
        previews = decks;
      }
    }).catch(() => {}); // Starting a document remains available without previews.
    return () => { disposed = true; };
  });
  async function start(action: 'blank' | 'resume') {
    if (pending) return;
    pending = action;
    try {
      if (action === 'blank') await onblank();
      else if (previous) await onresume(previous);
    } finally { pending = null; }
  }
</script>

<section class="workspace-welcome" aria-labelledby="welcome-title">
  <div class="welcome-intro">
    <h1 id="welcome-title">Start a document</h1>
    <div class="welcome-actions">
      <Button variant="secondary" size="lg" disabled={!!pending} onclick={onimport}><Upload size={16} />Import document</Button>
      <Button variant={aiReady ? 'primary' : 'secondary'} size="lg" disabled={!!pending} onclick={onai}><Sparkles size={16} />Create with AI</Button>
      <Button variant={aiReady ? 'secondary' : 'primary'} size="lg" busy={pending === 'blank'} disabled={pending === 'resume'} onclick={() => start('blank')}><Plus size={16} />Start blank</Button>
    </div>
  </div>

  <div class="welcome-section">
    <h2 id="featured-templates">Featured templates</h2>
    <Button disabled={!!pending} onclick={() => ontemplates()}>Browse all templates<ArrowRight size={16} /></Button>
  </div>
  <div class="welcome-templates" role="group" aria-labelledby="featured-templates">
    {#each starters as starter, index}
      <button class="welcome-template" disabled={!!pending} onclick={() => ontemplates(starter.id)}>
        <span class="sr-only">Preview template</span>
        <div class="welcome-cover" aria-hidden="true">
          {#if !live}<img src={starter.cover} alt="" onerror={() => { live = true; }} />
          {:else if SlideCanvas && previews[index]}<SlideCanvas deck={previews[index]} slide={previews[index].slides[0]} />
          {:else}<div class="welcome-cover-placeholder"><LayoutTemplate size={24} /></div>{/if}
        </div>
        <span class="welcome-template-meta">
          <strong>{starter.name}</strong>
          <span class="welcome-category">{starter.category}</span>
          <ArrowUpRight size={16} aria-hidden="true" />
        </span>
      </button>
    {/each}
  </div>

  <div class="welcome-existing">
    <Button disabled={!!pending} onclick={onlibrary}><BookOpen size={16} />Open document library</Button>
    {#if previous}
      <Button busy={pending === 'resume'} disabled={pending === 'blank'} onclick={() => start('resume')}><History size={16} />Reopen last document</Button>
    {/if}
  </div>
</section>

<style>
  .workspace-welcome {
    width: min(100%, 1152px);
    padding: 12px 8px;
    margin-block: auto;
    text-align: left;
    container: welcome / inline-size;
  }
  .welcome-intro, .welcome-actions, .welcome-section, .welcome-existing {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }
  .welcome-intro, .welcome-section { justify-content: space-between; }
  .welcome-intro { gap: var(--space-4); margin-bottom: clamp(24px, 6vh, 56px); }
  h1 { margin: 0; font: 600 clamp(1.75rem, 3vw, 2.25rem)/1.2 var(--font-brand); letter-spacing: -.04em; }
  h2 { margin: 0; font-size: var(--ui-body); font-weight: var(--ui-weight-semibold); line-height: var(--ui-line-body); }
  .welcome-actions :global(.ui-button) { min-height: 40px; padding-inline: var(--space-4); }
  .welcome-actions :global(.ui-button.ghost) { background: var(--surface-chrome); border-color: var(--border-default); }
  .welcome-actions :global(.ui-button.ghost:enabled:hover) { background: var(--state-hover); }
  .welcome-actions :global(.ui-button.ghost:enabled:active) { background: var(--state-active); }
  .welcome-section { margin-bottom: 12px; }
  .welcome-section :global(.ui-button), .welcome-existing :global(.ui-button) { color: var(--text-secondary); }
  .welcome-templates { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--space-2); margin: -8px; }
  .welcome-template {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-3);
    min-width: 0;
    text-align: left;
    padding: var(--space-2);
    border-radius: var(--r-panel);
    background: transparent;
    transition: background var(--dur-fast) var(--ui-ease-out);
  }
  .welcome-cover { position: relative; aspect-ratio: 16 / 9; width: 100%; overflow: hidden; border-radius: var(--r-control); background: var(--surface-chrome); }
  .welcome-cover::after { content: ''; position: absolute; inset: 0; border: 1px solid var(--border-subtle); border-radius: inherit; pointer-events: none; }
  .welcome-cover :global(.canvas-wrap) { width: 100%; }
  .welcome-cover > img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .welcome-cover-placeholder { height: 100%; display: grid; place-items: center; color: var(--text-secondary); }
  .welcome-template-meta { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 2px 8px; }
  .welcome-template-meta strong { font-size: var(--ui-body); font-weight: var(--ui-weight-medium); color: var(--text-primary); }
  .welcome-category { font-size: var(--ui-label); color: var(--text-secondary); line-height: var(--ui-line-body); }
  .welcome-template-meta > :global(svg) { grid-column: 2; grid-row: 1 / 3; color: var(--text-secondary); }
  .welcome-template:focus-visible { outline: 2px solid var(--accent-line); outline-offset: 2px; }
  .welcome-existing { border-top: 1px solid var(--border-subtle); margin-top: 32px; padding-top: 16px; }
  @media(min-width:1101px) and (hover:hover) and (pointer:fine) {
    .workspace-welcome {width:min(100%,clamp(1152px,80vw,1296px))}
    .welcome-intro {margin-bottom:40px}
    .welcome-section :global(.ui-button) {margin-right:-12px}
    .welcome-template-meta {row-gap:4px}
    .welcome-existing {margin-top:24px;padding-top:20px;border:0}
  }
  .welcome-existing :global(.ui-button:first-child) { margin-left: -12px; color: var(--text-primary); }
  @media (hover: hover) and (pointer: fine) {
    .welcome-template:hover:not(:disabled) { background: var(--state-hover); }
    .welcome-template-meta > :global(svg) { opacity: 0; }
    .welcome-template:is(:hover,:focus-visible) .welcome-template-meta > :global(svg) { opacity: 1; }
  }
  @container welcome (max-width: 53rem) {
    .welcome-intro { gap: 12px; margin-bottom: 24px; }
    .welcome-actions :global(.ui-button) { padding-inline: 12px; }
    .welcome-templates { column-gap: 0; }
  }
  @container welcome (max-width: 42rem) {
    .welcome-templates { grid-template-columns: repeat(2,minmax(0,1fr)); }
  }
  @container welcome (max-width: 28rem) {
    .welcome-templates { grid-template-columns: minmax(0, 1fr); }
  }
</style>
