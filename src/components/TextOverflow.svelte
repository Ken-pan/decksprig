<script lang="ts">
  import {TriangleAlert} from '@lucide/svelte';
  import {tick} from 'svelte';
  import {editor} from '../core/editor.svelte';
  import {observeFontLoading} from '../core/font-events';
  import type {SlideElement} from '../core/model';
  import {canUseAutoHeight, inspectFixedText, verticallyClipped} from './text-overflow';
  import {Button} from './ui';

  let {element, onexpand}: {element: SlideElement; onexpand: () => void} = $props();
  const messageId = $props.id();
  let clippedId = $state('');
  const inspect = $derived(!editor.sourceMode && !editor.pending && !editor.editingId &&
    editor.selected.length === 1 && editor.selected[0] === element.id && inspectFixedText(element));
  const canExpand = $derived(inspect && editor.slide && canUseAutoHeight(editor.slide,element));

  $effect(() => {
    if (!inspect) { clippedId = ''; return; }
    const item = element, slideId = editor.activeId;
    const stage = document.querySelector('.canvas-stage');
    if (!stage) return;
    const selector = '.slide-render.editable[data-slide-id="' + CSS.escape(slideId) +
      '"] .slide-element[data-element-id="' + CSS.escape(item.id) + '"]:not(.editing)';
    let box: HTMLElement | null = null, flow: HTMLElement | null = null, frame = 0;
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const sizes = new ResizeObserver(schedule);
    const mount = new MutationObserver(schedule);

    function measure() {
      frame = 0;
      if (!box?.isConnected || !flow?.isConnected) {
        sizes.disconnect();
        mount.disconnect();
        box = stage!.querySelector<HTMLElement>(selector + ' .text-content:not(.shape-text)');
        flow = box?.querySelector<HTMLElement>(':scope > .text-flow') ?? null;
        if (!box || !flow) {
          clippedId = '';
          // The canvas can mount after the inspector. Stop observing the stage as soon as it does.
          mount.observe(stage!, {subtree:true,childList:true});
          return;
        }
        sizes.observe(box);
        sizes.observe(flow);
      }
      // The two offsets share the visual layer's coordinate system, independent of
      // slide zoom and object rotation. Measure against the actual clipping edge.
      const top = flow.offsetParent === box ? flow.offsetTop : flow.offsetTop - box.offsetTop - box.clientTop;
      const clamped = item.maxLines && flow.scrollHeight > flow.clientHeight + 1;
      const clipped = box.clientWidth > 0 && getComputedStyle(box).overflowY === 'hidden' &&
        (clamped || verticallyClipped(box.clientHeight,top,flow.offsetHeight));
      clippedId = clipped ? item.id : '';
    }

    const releaseFonts = observeFontLoading(document.fonts,schedule);
    schedule();
    return () => {
      releaseFonts();
      cancelAnimationFrame(frame);
      sizes.disconnect();
      mount.disconnect();
    };
  });

  async function expand(event: MouseEvent & {currentTarget: HTMLButtonElement}) {
    if (!canExpand || clippedId !== element.id) return;
    const button = event.currentTarget;
    const controls = button.closest('.inspector-section')?.querySelector('.text-resizing');
    const focused = document.activeElement === button;
    onexpand();
    await tick();
    if (focused && !button.isConnected && document.activeElement === document.body) {
      controls?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    }
  }
</script>

{#if inspect && clippedId === element.id}
  <div class="text-overflow">
    <span role="status" id={messageId}><TriangleAlert size={16} aria-hidden="true"/>Text is clipped</span>
    {#if canExpand}
      <Button variant="secondary" size="sm" aria-describedby={messageId} onclick={expand}>Use auto height</Button>
    {/if}
  </div>
{/if}

<style>
  .text-overflow { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px 8px; }
  .text-overflow span { display: inline-flex; align-items: center; gap: 6px; font-size: var(--ui-label); line-height: var(--ui-line-body); color: var(--warning-text); }
  .text-overflow :global(svg) { flex: none; }
  .text-overflow :global(.ui-button) { height: auto; max-width: 100%; padding: 4px 8px; white-space: normal; }
  @media (forced-colors: active) {
    .text-overflow span { color: CanvasText; }
  }
</style>
