<script lang="ts">
  import '../motion-preview.css';
  import { onMount, tick, untrack } from 'svelte';
  import { RotateCcw } from '@lucide/svelte';
  import { IconButton } from './ui';
  import { runPageTransition, type PageTransitionRun } from '../core/transitions';
  import type { SlideTransition } from '../core/model';
  import { watchMotionPreview } from '../motion-preview-environment';

  let {transition, active = true}: {transition: SlideTransition; active?: boolean} = $props();
  let first = $state<HTMLDivElement>(), second = $state<HTMLDivElement>();
  let playing = $state(false), reduced = $state(false), visible = $state(false);
  const available = $derived(active && visible && !reduced && transition.effect !== 'none');
  let run: PageTransitionRun | undefined, generation = 0;

  function settle() {
    generation++;
    run?.cancel();
    run = undefined;
    playing = false;
    if (first) first.style.visibility = 'hidden';
  }
  async function play(value: SlideTransition) {
    if (!available) return;
    const id = ++generation;
    run?.cancel();
    playing = true;
    await tick();
    if (id !== generation || !first || !second) return;
    first.style.visibility = '';
    const started = runPageTransition(second, first, value, 1, {lightweight:matchMedia('(max-width:760px)').matches});
    run = started;
    await started.finished;
    if (id === generation) settle();
  }
  $effect(() => {
    const value = transition, enabled = available;
    untrack(() => { if (enabled) void play(value); else settle(); });
  });
  onMount(() => {
    const cleanup = watchMotionPreview((shown, reduce) => { visible = shown; reduced = reduce; });
    return () => { settle(); cleanup(); };
  });
</script>

<div class="transition-preview" aria-label="Transition preview">
  <div class="transition-preview-stage" aria-hidden="true">
    <div class="transition-demo-page demo-first" bind:this={first}><span>01 / IDEA</span><strong>Make<br />a move.</strong><i></i></div>
    <div class="transition-demo-page demo-second top" bind:this={second}><span>02 / EXPLORE</span><strong>New<br />perspective.</strong><i></i></div>
  </div>
  <div class="transition-preview-footer">
    <span>{transition.effect === 'none' ? 'No transition' : reduced ? 'Reduce motion is on' : playing ? 'Previewing' : 'Transition preview'}</span>
    <IconButton size="sm" label="Replay transition preview" title="Replay transition preview" disabled={!available} onclick={()=>void play(transition)}><RotateCcw size={14}/></IconButton>
  </div>
</div>
