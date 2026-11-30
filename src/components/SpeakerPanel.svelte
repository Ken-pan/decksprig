<script lang="ts">
  import { Button, EmptyState } from './ui';
  import Notice from './ui/Notice.svelte';
  import { FileText, ArrowLeft, ArrowRight, Pause, Play, RotateCcw, Minus, Plus, ExternalLink, X } from '@lucide/svelte';
  import SlideThumbnail from './SlideThumbnail.svelte';
  import type { SpeakerSession } from '../core/presentation-session';
  import { adjacentVisibleSlide } from '../core/slide-visibility';

  let { session, detached = false, opening = false, error = '', onadvance, onclock, onreset, onresize, ondetach, onclose }:
    { session: SpeakerSession; detached?: boolean; opening?: boolean; error?: string; onadvance: (direction: number) => void; onclock: () => void; onreset: () => void; onresize: (delta: number) => void; ondetach?: () => void; onclose?: () => void } = $props();
  const notesTitle = $props.id();
  let notesNode = $state<HTMLDivElement>();
  $effect(() => {
    session.index;
    if (notesNode) notesNode.scrollTop = 0;
  });
  let slide = $derived(session.deck.slides[session.index]);
  let nextIndex = $derived(adjacentVisibleSlide(session.deck.slides, session.index, 1));
  let previousIndex = $derived(adjacentVisibleSlide(session.deck.slides, session.index, -1));
  let next = $derived(nextIndex === null ? undefined : session.deck.slides[nextIndex]);
  let hasBuild = $derived(session.step < session.steps);
</script>

<section class="speaker-panel" class:detached aria-label="Speaker view" tabindex="-1">
  <div class="speaker-top">
    <header class="speaker-heading">
      <h2>Speaker view</h2>
      {#if ondetach}
        <Button kind="icon" class="player-button" busy={opening} onclick={ondetach} aria-label="Open speaker window" title="Open speaker window">{#if !opening}<ExternalLink size={18}/>{/if}</Button>
      {/if}
      {#if onclose}
        <button class="player-button" onclick={onclose} aria-label={detached ? 'Close speaker window' : 'Close speaker view'}><X size={18}/></button>
      {/if}
    </header>
    <p class="speaker-sharing-hint">{detached ? 'Share the presentation window with your audience.' : 'Open a separate speaker window to keep notes private while sharing.'}</p>
    <div class="speaker-timing">
      <div><span class="player-label">Elapsed</span><strong class="speaker-time">{session.elapsed}</strong></div>
      <button class="player-button" onclick={onclock} aria-label={session.timerRunning ? 'Pause timer' : 'Resume timer'} title={session.timerRunning ? 'Pause timer' : 'Resume timer'}>{#if session.timerRunning}<Pause size={18}/>{:else}<Play size={18}/>{/if}</button>
      <button class="player-button" onclick={onreset} aria-label="Reset timer" title="Reset timer"><RotateCcw size={18}/></button>
    </div>
    {#if error}<Notice tone="warning" title="Speaker window unavailable" message={error}/>{/if}
  </div>

  <div class="speaker-content">
    <div class="speaker-previews" style:--speaker-ratio={session.deck.width / session.deck.height}>
      {#if detached}
        <div class="speaker-current">
          <div class="speaker-section-heading"><h3>Current slide</h3><span>{session.index + 1} / {session.deck.slides.length}</span></div>
          <div class="speaker-preview-frame"><SlideThumbnail deck={session.deck} {slide} original={session.original} active /></div>
        </div>
      {/if}
      <div class="speaker-next">
        <div class="speaker-section-heading"><h3>Up next</h3>{#if next}<span>Slide {nextIndex! + 1}</span>{/if}</div>
        {#if next}
          <div class="speaker-preview-frame"><SlideThumbnail deck={session.deck} slide={next} original={session.original} active /></div>
        {:else}
          <p class="speaker-end">{hasBuild ? 'Builds remain on this slide.' : 'You have reached the last slide.'}</p>
        {/if}
      </div>
    </div>

    <section class="speaker-notes-pane" aria-labelledby={notesTitle}>
      <div class="speaker-section-heading speaker-notes-heading">
        <h3 id={notesTitle}>Speaker notes</h3>
        <div class="speaker-type-controls">
          <Button kind="icon" class="player-button" onclick={() => onresize(-2)} aria-disabled={session.notesSize === 14} aria-label="Smaller notes"><Minus size={16}/></Button>
          <Button kind="icon" class="player-button" onclick={() => onresize(2)} aria-disabled={session.notesSize === 32} aria-label="Larger notes"><Plus size={16}/></Button>
        </div>
      </div>
      <!-- Scrollable notes need a keyboard stop before the fixed navigation. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="speaker-notes" bind:this={notesNode} style:font-size="{session.notesSize}px" tabindex="0" role="region" aria-label="Notes for current slide">{#if slide.notes}{slide.notes}{:else}<EmptyState density="inline" icon={FileText} title="No speaker notes" description="Add talking points in the editor before presenting." />{/if}</div>
    </section>
  </div>

  <footer class="speaker-navigation" role="group" aria-label="Speaker navigation">
    <Button kind="icon" class="player-button" onclick={() => onadvance(-1)} aria-disabled={previousIndex === null && session.step === 0 && !session.blackout} aria-label="Previous slide or step"><ArrowLeft size={20}/></Button>
    <div class="speaker-position" aria-live="polite" aria-atomic="true">
      <span>{session.index + 1} / {session.deck.slides.length}</span>
      {#if session.blackout}<small>Audience screen is black</small>
      {:else if session.steps}<small>Step {session.step} of {session.steps}</small>{/if}
    </div>
    <Button kind="icon" class="player-button" onclick={() => onadvance(1)} aria-disabled={!next && !hasBuild && !session.blackout} aria-label="Next slide or step"><ArrowRight size={20}/></Button>
  </footer>
</section>

<style>
  .speaker-panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
    scrollbar-gutter: stable;
    padding: 16px;
    border-left: 1px solid var(--player-border);
    background: var(--player-surface);
    color: var(--player-text);
    font-family: var(--font-ui);
  }
  .speaker-top { display: grid; gap: 8px; flex: none; }
  .speaker-top :global(.ui-notice) {
    --surface-overlay: var(--player-raised);
    --text-primary: var(--player-text);
    --border-default: var(--player-border);
    --warning-text: #e8be76;
  }
  .speaker-heading { display: flex; align-items: center; gap: 4px; min-width: 0; }
  h2 { flex: 1; margin: 0; font-size: var(--ui-title); font-weight: var(--ui-weight-semibold); }
  h3 { margin: 0; font-size: var(--ui-text); font-weight: var(--ui-weight-medium); }
  .speaker-sharing-hint, .speaker-end { margin: 0; color: var(--player-muted); font-size: var(--ui-meta); line-height: var(--ui-line-reading); }
  .speaker-timing { display: flex; align-items: center; gap: 4px; }
  .speaker-timing > div { flex: 1; display: grid; gap: 2px; }
  .player-label { color: var(--player-muted); font-size: var(--ui-meta); }
  .speaker-time { font-size: 1.75rem; font-weight: var(--ui-weight-normal); line-height: 1.1; font-variant-numeric: tabular-nums; }
  .speaker-content {
    flex: 1;
    display: grid;
    grid-template-rows: auto minmax(0,1fr);
    gap: 12px;
    min-height: 180px;
    padding-top: 12px;
    border-top: 1px solid var(--player-border);
  }
  .speaker-previews { display: grid; min-width: 0; min-height: 0; gap: 12px; }
  .speaker-current, .speaker-next { display: flex; flex-direction: column; gap: 8px; min-width: 0; min-height: 0; }
  .speaker-section-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex: none; }
  .speaker-section-heading > span { color: var(--player-muted); font-size: var(--ui-meta); font-variant-numeric: tabular-nums; }
  .speaker-panel:not(.detached) .speaker-next { flex-direction: row; justify-content: space-between; align-items: center; }
  .speaker-panel:not(.detached) .speaker-next .speaker-section-heading { flex-direction: column; align-items: flex-start; gap: 4px; }
  .speaker-panel:not(.detached) .speaker-next .speaker-end { max-width: 61%; }
  .speaker-preview-frame { height: 64px; min-height: 0; container-type: size; }
  .speaker-panel:not(.detached) .speaker-preview-frame { width: min(50%, calc(64px * var(--speaker-ratio))); }
  .speaker-preview-frame > :global(div) {
    width: min(100%, calc(var(--speaker-ratio) * 100cqh));
    overflow: hidden;
    border-radius: var(--r-item);
  }
  .speaker-notes-pane { display: flex; flex-direction: column; gap: 8px; min-width: 0; min-height: 0; }
  .speaker-type-controls { display: flex; gap: 4px; }
  .speaker-panel :global(.player-button) { width: 36px; height: 36px; min-height: 36px; }
  .speaker-notes {
    flex: 1;
    min-height: 0;
    overflow: auto;
    overflow-anchor: none;
    overscroll-behavior: contain;
    scrollbar-gutter: stable;
    padding: 8px;
    border-radius: var(--r-control);
    background: var(--player-bg);
    color: var(--player-text);
    line-height: 1.6;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    --empty-text: var(--player-text);
    --empty-muted: var(--player-muted);
    --empty-icon-background: var(--player-raised);
  }
  .speaker-notes:focus-visible { outline: 2px solid var(--player-focus); outline-offset: -2px; }
  .speaker-navigation {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    flex: none;
    border-top: 1px solid var(--player-border);
    padding-top: 8px;
  }
  .speaker-position { min-width: 64px; display: grid; gap: 2px; text-align: center; font-size: var(--ui-body); font-variant-numeric: tabular-nums; }
  .speaker-position small { color: var(--player-muted); font-size: var(--ui-meta); }
  .detached { height: 100%; border: 0; padding: 20px; }
  .detached .speaker-top { grid-template-columns: minmax(0,1fr) auto; column-gap: 16px; }
  .detached .speaker-sharing-hint { grid-row: 2; grid-column: 1; }
  .detached .speaker-timing { grid-area: 1 / 2 / 3 / 3; }
  .detached .speaker-timing > div { min-width: 72px; }
  .detached .speaker-content { grid-template-columns: minmax(0,4fr) minmax(0,5fr); grid-template-rows: minmax(0,1fr); gap: 20px; }
  .detached .speaker-previews { grid-template-rows: repeat(2,minmax(0,1fr)); }
  .detached .speaker-preview-frame { height: auto; flex: 1; }
  @media (max-width: 580px) {
    .speaker-panel:not(.detached) { border-left: 0; border-top: 1px solid var(--player-border); }
  }
  @media (max-width: 480px) {
    .detached .speaker-content { grid-template-columns: 1fr; grid-template-rows: auto minmax(150px,1fr); }
    .detached .speaker-previews { grid-template-columns: repeat(2,minmax(0,1fr)); grid-template-rows: auto; }
    .detached .speaker-preview-frame { flex: none; height: 72px; }
    .detached .speaker-content { min-height: 260px; }
  }
</style>
