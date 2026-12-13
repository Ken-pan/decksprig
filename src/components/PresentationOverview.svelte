<script lang="ts">
  import {onMount} from 'svelte';
  import {EyeOff, Search, X} from '@lucide/svelte';
  import {EmptyState} from './ui';
  import SlideThumbnail from './SlideThumbnail.svelte';
  import type {Deck} from '../core/model';
  import {presentationSearch} from '../core/presentation-search';

  let {deck,index,original,onselect}:{
    deck:Deck; index:number; original:boolean; onselect:(index:number)=>void;
  }=$props();
  let query=$state('');
  let field:HTMLInputElement, grid:HTMLDivElement;
  const find=$derived(presentationSearch(deck.slides));
  const results=$derived(find(query));
  const searching=$derived(Boolean(query.trim()));
  const hidden=$derived(deck.slides.filter(slide=>slide.hidden).length);
  const entry=$derived(searching ? 0 : index);
  const card=(position:number)=>grid.children[position] as HTMLButtonElement | undefined;

  onMount(()=>field.focus({preventScroll:true}));
  $effect(()=>{
    // Center the live slide on entry and after clearing a filter. Keep the
    // search field stationary even when the grid is inside a scrolling panel.
    if (query.trim()) grid.scrollTop=0;
    else card(index)?.scrollIntoView({block:'center',inline:'nearest'});
  });
  function clear() {
    query='';
    field.focus({preventScroll:true});
  }
  function focus(position:number) {
    const target=card(position);
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function key(event:KeyboardEvent,position=-1) {
    if (event.defaultPrevented || event.isComposing || event.keyCode===229 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const last=results.length-1;
    if (last<0) return;
    if (position===-1) {
      if (!['Enter','ArrowDown','ArrowUp'].includes(event.key)) return;
      event.preventDefault();
      // A filtered backup slide still requires explicit thumbnail activation.
      if (event.key==='Enter' && searching && last===0 && !results[0].slide.hidden) onselect(results[0].index);
      else focus(event.key==='ArrowUp' ? last : entry);
      return;
    }
    if (!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const columns=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    if (event.key==='ArrowUp' && position<columns) { field.focus({preventScroll:true}); return; }
    const next=event.key==='Home' ? 0 : event.key==='End' ? last :
      position+({ArrowDown:columns,ArrowUp:-columns,ArrowLeft:-1,ArrowRight:1}[event.key]??0);
    focus(Math.max(0,Math.min(last,next)));
  }
</script>

<div class="player-search">
  <Search size={18} aria-hidden="true"/>
  <input bind:this={field} bind:value={query} onkeydown={event=>key(event)} aria-label="Search slides" placeholder="Find a slide by number or text"/>
  {#if query}<button class="player-button" aria-label="Clear search" onclick={clear}><X size={16}/></button>{/if}
</div>
<div class="player-panel-summary" role="status">
  {#if searching}{results.length} {results.length===1?'match':'matches'}{:else}Slide {index+1} of {deck.slides.length}{/if}
  {#if hidden && !searching} · {hidden} hidden{/if}
</div>
<div class="player-slide-grid" bind:this={grid}>
  {#each results as item,position (item.slide.id)}
    <button class="player-slide-option" class:current={item.index===index} tabindex={entry===position?0:-1}
      aria-current={item.index===index?'page':undefined} onkeydown={event=>key(event,position)}
      onclick={()=>onselect(item.index)}>
      <SlideThumbnail {deck} slide={item.slide} {original} active={item.index===index}/>
      <span class="player-slide-label">
        <span class="sr-only">Slide </span><strong>{String(item.index+1).padStart(2,'0')}</strong>
        {#if item.slide.hidden}<span class="player-hidden-label"><EyeOff size={14} aria-hidden="true"/>Hidden</span>{/if}
      </span>
    </button>
  {:else}
    <div class="player-empty">
      <EmptyState icon={Search} title="No matching slides" description="Try a slide number or text shown on a slide.">
        <button class="player-button" onclick={clear}><span>Show all slides</span></button>
      </EmptyState>
    </div>
  {/each}
</div>
<p class="player-panel-hint">Use arrow keys to move and Enter to present.{#if hidden}{' '}Hidden slides are skipped by default.{/if}</p>
