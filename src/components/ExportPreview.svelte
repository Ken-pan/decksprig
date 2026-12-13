<script lang="ts">
  import {ChevronLeft, ChevronRight, EyeOff} from '@lucide/svelte';
  import type {Deck} from '../core/model';
  import SlideThumbnail from './SlideThumbnail.svelte';
  import {IconButton} from './ui';

  let {deck, source, activeId, original}: {deck: Deck; source: Deck; activeId: string; original: boolean} = $props();
  let previewId = $state('');
  const index = $derived(Math.max(0, deck.slides.findIndex(s => s.id === (previewId || activeId))));
  const slide = $derived(deck.slides[index]);
  const number = $derived(source.slides.findIndex(s => s.id === slide.id) + 1);
  function show(next: number) {
    previewId = deck.slides[Math.max(0, Math.min(next, deck.slides.length - 1))].id;
  }
  function navigate(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    switch (event.key) {
      case 'ArrowLeft': show(index - 1); break;
      case 'ArrowRight': show(index + 1); break;
      case 'Home': show(0); break;
      case 'End': show(deck.slides.length - 1); break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
  }
</script>

<div class="preview-stage" inert>
  <div class="preview-sheet" style:width="min(100%, {deck.width / deck.height * 36}dvh)">
    <SlideThumbnail {deck} {slide} {original} active />
  </div>
</div>
<div class="preview-controls" role="group" aria-label="Export preview">
  {#if deck.slides.length > 1}
    <IconButton label="Previous slide preview" onkeydowncapture={navigate} aria-disabled={index === 0} onclick={() => show(index - 1)}><ChevronLeft /></IconButton>
  {/if}
  <span role="status" aria-atomic="true">
    Slide {number} of {source.slides.length}
    {#if slide.hidden}<span class="hidden-label"><EyeOff size={16} aria-hidden="true"/>Hidden</span>{/if}
  </span>
  {#if deck.slides.length > 1}
    <IconButton label="Next slide preview" onkeydowncapture={navigate} aria-disabled={index === deck.slides.length - 1} onclick={() => show(index + 1)}><ChevronRight /></IconButton>
  {/if}
</div>

<style>
  .preview-stage { display: grid; place-items: center; grid-template-columns: minmax(0,1fr); padding: clamp(12px,1.25vw,24px); border-radius: var(--r-control); background: var(--field-surface); }
  .preview-sheet { overflow: hidden; box-shadow: var(--shadow-floating); }
  .preview-controls, .preview-controls [role="status"], .hidden-label { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 8px; }
  .preview-controls { min-height: 36px; color: var(--text-secondary); font-size: var(--ui-label); font-variant-numeric: tabular-nums; }
  .hidden-label { gap: 4px; }
</style>
