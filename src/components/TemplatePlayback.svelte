<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { ArrowLeft, ArrowRight, RotateCcw, Pause, Play, Square } from '@lucide/svelte';
  import type { Deck, Slide } from '../core/model';
  import { slideLabel } from '../core/slide-label';
  import { clickOrders, navigateCue } from '../core/motion';
  import { runPageTransition, resolvePageTransition, type PageTransitionRun } from '../core/transitions';
  import { matchSmartLayers } from '../core/smart-motion';
  import { resolveSlideTextSizing } from '../core/text-layout';
  import { loadLibraryTypography } from '../core/font-loading';
  import { watchMotionPreview } from '../motion-preview-environment';
  import FeedbackState from './FeedbackState.svelte';
  import { Button } from './ui';
  import SlideCanvas from './SlideCanvas.svelte';

  let { deck, index = $bindable(0), onstop }: { deck: Deck; index?: number; onstop: () => void } = $props();
  const helpId = $props.id();
  // svelte-ignore state_referenced_locally
  let current = $state(index);
  let fontEpoch = $state(0), step = $state(0), replay = $state(0);
  let paused = $state(false), reduced = $state(false), visible = $state(true);
  let preparation = $state<'loading' | 'ready' | 'error'>('loading');
  const ready = $derived(preparation === 'ready');
  const slide = $derived.by(() => {
    fontEpoch;
    return resolveSlideTextSizing(deck.slides[current], deck);
  });
  let outgoing = $state<Slide | null>(null), outgoingStep = $state(0);
  let direction = $state(1), entering = $state(false), restored = $state(false);
  const orders = $derived(clickOrders(slide));
  const firstCue = $derived(current === 0 && step === 0);
  const lastCue = $derived(current === deck.slides.length - 1 && step === orders.length);
  const sharedIds = $derived(outgoing && resolvePageTransition(outgoing, slide, direction).effect === 'smart'
    ? matchSmartLayers(outgoing, slide, {fromStep: outgoingStep, toStep: step}).pairs.map(pair => pair.to.id)
    : []);

  let stage: HTMLDivElement;
  let incomingNode = $state<HTMLDivElement>(), outgoingNode = $state<HTMLDivElement>();
  let run: PageTransitionRun | undefined, epoch = 0, mounted = true;

  function settle() {
    epoch++;
    run?.cancel();
    run = undefined;
    outgoing = null;
    entering = false;
  }

  async function transition() {
    if (reduced || !visible) {
      settle();
      return;
    }
    const generation = ++epoch;
    run?.cancel();
    entering = true;
    await tick();
    if (!mounted || generation !== epoch) return;
    if (!incomingNode) {
      settle();
      return;
    }
    const started = runPageTransition(incomingNode, outgoingNode ?? null, resolvePageTransition(outgoing, slide, direction), direction, {
      paused, lightweight: matchMedia('(max-width:760px)').matches,
      from: outgoing ?? undefined, to: slide, fromStep: outgoingStep, toStep: step,
    });
    run = started;
    await started.finished;
    if (mounted && generation === epoch) {
      run = undefined;
      outgoing = null;
      entering = false;
    }
  }

  function jump(next: number, nextStep = 0) {
    next = Math.max(0, Math.min(deck.slides.length - 1, next));
    if (next === current) {
      settle();
      restored = false;
      step = nextStep;
      return;
    }
    direction = next > current ? 1 : -1;
    outgoing = slide;
    outgoingStep = step;
    current = next;
    index = next;
    step = nextStep;
    restored = direction < 0;
    replay++;
    if (ready) void transition();
    else settle();
  }

  function go(direction: number) {
    const next = navigateCue(current, step, direction, deck.slides.map(page => clickOrders(page).length));
    jump(next.index, next.step);
  }

  function restart() {
    settle();
    step = 0;
    replay++;
    restored = false;
    paused = false;
    void transition();
  }

  function key(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onstop();
      return;
    }
    if (event.target !== stage || !ready) return;
    if (['ArrowRight', 'ArrowDown', ' '].includes(event.key)) {
      event.preventDefault();
      go(1);
    } else if (['ArrowLeft', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      go(-1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      jump(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      const last = deck.slides.length - 1;
      jump(last, clickOrders(deck.slides[last]).length);
    }
  }

  async function prepare() {
    stage.focus({preventScroll: true});
    preparation = 'loading';
    try {
      await Promise.all([
        loadLibraryTypography(deck.slides, deck.fonts, deck.onlineFonts),
        import('../core/motion-runtime'),
      ]);
      await document.fonts.ready;
      if (!mounted) return;
      preparation = 'ready';
      fontEpoch++;
      void transition();
    } catch {
      if (mounted) preparation = 'error';
    }
  }

  $effect(() => {
    const next = index;
    untrack(() => { if (next !== current) jump(next); });
  });
  $effect(() => {
    const hold = paused || !visible;
    run?.setPaused(hold);
  });

  onMount(() => {
    const cleanup = watchMotionPreview((shown, reduce) => {
      visible = shown;
      reduced = reduce;
      if (reduced) paused = false;
      if (reduced || !visible) settle();
    });
    const fonts = () => fontEpoch++;
    document.fonts.addEventListener('loadingdone', fonts);
    void prepare();
    return () => {
      mounted = false;
      settle();
      cleanup();
      document.fonts.removeEventListener('loadingdone', fonts);
    };
  });
</script>

<!-- The stage owns playback shortcuts. Escape also works from its controls. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section aria-label="Template playback" onkeydown={key}>
  <div class="template-motion-preview" aria-label={`Motion preview: ${slideLabel(current)}`}>
    <span id={helpId} hidden>Use arrow keys or Space to play steps, Home and End to jump, and Escape to stop motion.</span>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="template-motion-stage" style:aspect-ratio={`${deck.width}/${deck.height}`} bind:this={stage} role="region" aria-label="Template motion preview" aria-busy={preparation === 'loading'} aria-describedby={helpId} tabindex="0">
      {#if outgoing}
        <div class="template-motion-page outgoing" bind:this={outgoingNode} inert aria-hidden="true"><SlideCanvas {deck} slide={outgoing} playback step={outgoingStep} replay={replay-1} restored /></div>
      {/if}
      {#if ready}
        {#key slide.id}
          <!-- Restore authored cue visibility without animating in reduced motion. -->
          <div class="template-motion-page incoming" bind:this={incomingNode}><SlideCanvas {deck} {slide} playback={ready} {step} {replay} {entering} restored={restored || reduced} {sharedIds} paused={paused || !visible} /></div>
        {/key}
      {/if}
    </div>
    {#if !ready}
      <div class="template-motion-feedback">
        {#if preparation === 'error'}
          <FeedbackState state="error" density="compact" title="Could not prepare motion">
            <Button variant="secondary" onclick={prepare}>Retry motion</Button>
          </FeedbackState>
        {:else}
          <FeedbackState state="loading" density="compact" title="Preparing motion…" />
        {/if}
      </div>
    {/if}
  </div>
  <div class="template-playback-bar">
    <div class="template-playback-steps">
      <Button kind="icon" aria-label="Previous motion step" disabled={!ready} aria-disabled={firstCue} onclick={() => go(-1)}><ArrowLeft size={16}/></Button>
      <span aria-live="polite">{current+1} / {deck.slides.length}{#if orders.length}<small>Step {step} / {orders.length}</small>{/if}</span>
      <Button kind="icon" aria-label="Next motion step" disabled={!ready} aria-disabled={lastCue} onclick={() => go(1)}><ArrowRight size={16}/></Button>
    </div>
    <div class="template-playback-tools">
      <Button disabled={!ready} onclick={restart}><RotateCcw size={15}/>Replay</Button>
      <Button disabled={!ready} aria-disabled={reduced} aria-pressed={paused} onclick={() => paused = !paused}>
        {#if paused}<Play size={15}/>Resume{:else}<Pause size={15}/>Pause{/if}
      </Button>
      <Button variant="secondary" onclick={onstop}><Square size={14}/>Stop motion</Button>
    </div>
    {#if ready && reduced}<span class="template-motion-reduced" role="status">Reduce motion is on</span>{/if}
  </div>
</section>

<style>
  .template-motion-preview{position:relative;overflow:hidden;border-radius:var(--r-control);border:1px solid var(--border-subtle);background:var(--surface-chrome)}
  .template-motion-feedback{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none}
  .template-motion-feedback :global(.ui-empty-state){min-height:0;padding:8px;gap:8px}
  .template-motion-feedback :global(button){pointer-events:auto}
  .template-motion-stage{position:relative;overflow:hidden;outline:none}
  .template-motion-stage:focus-visible::after{content:'';position:absolute;inset:3px;outline:2px solid var(--accent-line);border-radius:var(--r-sm);pointer-events:none;z-index:3}
  .template-motion-page{position:absolute;inset:0}.incoming{z-index:2}.outgoing{z-index:1;pointer-events:none}
  .template-motion-page :global(.canvas-wrap){width:100%}
  .template-playback-bar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 12px;margin:12px 0 20px;font-size:var(--ui-label);color:var(--text-secondary)}
  .template-playback-steps,.template-playback-tools{display:flex;align-items:center;flex-wrap:wrap;gap:4px}
  .template-playback-steps>span{min-width:64px;text-align:center;line-height:var(--ui-line-reading);white-space:nowrap;font-variant-numeric:tabular-nums}
  .template-playback-steps small{display:block;font-size:var(--ui-meta)}
  .template-motion-reduced{flex-basis:100%}
</style>
