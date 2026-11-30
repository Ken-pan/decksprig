<script lang="ts">
  import '../motion-preview.css';
  import { onMount, tick, untrack } from 'svelte';
  import { Play, Pause, RotateCcw } from '@lucide/svelte';
  import { Button, IconButton } from './ui';
  import SlideCanvas from './SlideCanvas.svelte';
  import type { Deck, Slide, SlideTransition } from '../core/model';
  import { nativeSlideTransition } from '../core/figma-transitions';
  import { runPageTransition, type PageTransitionRun } from '../core/transitions';
  import { watchMotionPreview } from '../motion-preview-environment';

  let {deck, from, to, transition, outgoing = false, active = true}: {deck:Deck; from?:Slide; to:Slide; transition:SlideTransition; outgoing?:boolean; active?:boolean} = $props();
  let source = $state<HTMLDivElement>(), destination = $state<HTMLDivElement>();
  let phase = $state(100), playing = $state(false), slow = $state(false), reduced = $state(false), visible = $state(false);
  const native = $derived(nativeSlideTransition(transition));
  const duration = $derived(native ? native.duration * 1000 : transition.duration);
  const available = $derived(Boolean(from) && active && visible && !reduced && duration > 0);
  const direction = $derived(from ? outgoing ? 'Current → Next' : 'Previous → Current' : outgoing ? 'No next visible slide' : 'No previous visible slide');
  let run: PageTransitionRun | undefined, generation = 0, frame = 0;

  function settle() {
    generation++;
    cancelAnimationFrame(frame);
    run?.cancel();
    run = undefined;
    playing = false;
    phase = 100;
    if (source) source.style.visibility = 'hidden';
  }
  function sample(expected: PageTransitionRun) {
    if (run !== expected || !playing) return;
    const clock = expected.animations[0]?.currentTime;
    if (typeof clock === 'number') phase = Math.min(100, Math.round(clock / duration * 100));
    frame = requestAnimationFrame(() => sample(expected));
  }
  function changeSpeed() {
    slow = !slow;
    for (const animation of run?.animations ?? []) animation.updatePlaybackRate(slow ? .5 : 1);
  }
  function seek(target: number) {
    for (const animation of run?.animations ?? []) animation.currentTime = duration * target / 100;
    phase = target;
  }
  async function start(play: boolean, target = 0) {
    if (!available || !from) return;
    settle();
    const id = generation;
    playing = play;
    await tick();
    if (id !== generation || !source || !destination) return;
    source.style.visibility = '';
    const started = runPageTransition(destination, source, transition, 1, {paused:true, from, to, fromStep:Infinity, toStep:Infinity});
    run = started;
    for (const animation of started.animations) animation.updatePlaybackRate(slow ? .5 : 1);
    seek(target);
    if (play) {
      started.setPaused(false);
      frame = requestAnimationFrame(() => sample(started));
    }
    await started.finished;
    if (id === generation) settle();
  }
  function scrub(target: number) {
    if (!available) return;
    if (target === 100) { settle(); return; }
    if (!run) { void start(false, target); return; }
    cancelAnimationFrame(frame);
    playing = false;
    run.setPaused(true);
    seek(target);
  }
  function toggle() {
    if (!available) return;
    if (!run) { void start(true); return; }
    playing = !playing;
    run.setPaused(!playing);
    cancelAnimationFrame(frame);
    if (playing) {
      const expected = run;
      frame = requestAnimationFrame(() => sample(expected));
    }
  }
  $effect(() => {
    const ready = from && to && transition && available;
    untrack(() => { if (ready) void start(true); else settle(); });
  });
  onMount(() => {
    const cleanup = watchMotionPreview((shown, reduce) => { visible = shown; reduced = reduce; });
    return () => { settle(); cleanup(); };
  });
</script>

<div class="smart-preview">
  <div class="smart-preview-stage" style:aspect-ratio="{deck.width}/{deck.height}" inert aria-hidden="true">
    {#if from}<div class="smart-preview-page" bind:this={source}><SlideCanvas {deck} slide={from}/></div>{/if}
    <div class="smart-preview-page" bind:this={destination}><SlideCanvas {deck} slide={to}/></div>
  </div>
  <div class="smart-preview-caption">
    <span>{reduced && from ? 'Reduce motion is on' : direction}</span>
    <div>
      <IconButton label={playing?'Pause smart animate':'Play smart animate'} size="sm" disabled={!available} onclick={toggle}>{#if playing}<Pause size={14}/>{:else}<Play size={14}/>{/if}</IconButton>
      <IconButton label="Replay smart animate" size="sm" disabled={!available} onclick={()=>void start(true)}><RotateCcw size={14}/></IconButton>
      <Button variant="quiet" size="sm" class="preview-speed" aria-label="Slow preview at 0.5×" title="Half speed" aria-pressed={slow} disabled={!available} onclick={changeSpeed}>0.5×</Button>
    </div>
  </div>
  <div class="smart-preview-progress">
    <input type="range" min="0" max="100" step="1" value={phase} disabled={!available} aria-label="Smart animate progress" oninput={event=>scrub(event.currentTarget.valueAsNumber)}/>
    <span aria-hidden="true">{Math.round(phase)}%</span>
  </div>
</div>
