<script lang="ts">
  import {tick,untrack} from 'svelte';
  import {ChevronLeft,ChevronRight,ArrowLeft,ArrowRight,EyeOff} from '@lucide/svelte';
  import {editor} from '../core/editor.svelte';
  import {libraryDate,type LibraryDocument} from '../core/document-library-view';
  import {inspectLibraryDocument,libraryReadFailure} from '../core/library-inspection';
  import type {Deck} from '../core/model';
  import Dialog from './Dialog.svelte';
  import SlideThumbnail from './SlideThumbnail.svelte';
  import FeedbackState from './FeedbackState.svelte';
  import {Button,IconButton,DialogFooter} from './ui';

  let {documents,start,onclose,onopen,opening}:{
    documents:LibraryDocument[];
    start:number;
    onclose:(id:string)=>void;
    onopen:(file:LibraryDocument,slide:string)=>void;
    opening:boolean;
  }=$props();
  let index=$state(untrack(()=>start)), page=$state(0), attempt=$state(0);
  const item=$derived(documents[index]);
  let loaded=$state.raw<Deck>(), failure=$state('');
  const current=$derived(editor.deck?.id===item.id);
  const deck=$derived(current?editor.deck:loaded?.id===item.id?loaded:undefined);
  const shown=$derived(deck?.slides[page]);
  const startAt=$derived(Math.max(0,Math.min(page-3,(deck?.slides.length??0)-7)));
  const nearby=$derived(deck?.slides.slice(startAt,startAt+7)??[]);
  const info=$derived(deck??item);
  const hint=$props.id();
  let surface:HTMLElement;
  let dialog=$state<HTMLDialogElement>();

  $effect(()=>{
    const {id}=item;
    attempt;
    loaded=undefined;failure='';
    if(current)return;
    const control=new AbortController();
    void inspectLibraryDocument(id,control.signal).then(result=>{
      if(!control.signal.aborted)loaded=result;
    }).catch(error=>{if(!control.signal.aborted)failure=libraryReadFailure(error);});
    return ()=>control.abort();
  });

  function change(next:number){
    if(opening||!documents[next]||next===index)return;
    page=0;index=next;
  }
  async function turn(next:number,focus=false){
    if(!deck?.slides[next]||opening)return;
    page=next;
    if(focus){await tick();surface?.focus({preventScroll:true});}
  }
  function key(event:KeyboardEvent){
    if(event.defaultPrevented||event.isComposing||event.keyCode===229||event.metaKey||event.ctrlKey||event.shiftKey||
      !(event.target instanceof Element)||!dialog||event.target.closest('dialog')!==dialog)return;
    const delta=event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:0;
    if(event.altKey){
      if(!delta)return;
      change(index+delta);
    }else if(delta)void turn(page+delta,event.target.closest('.look-strip')!==null);
    else if(event.key==='Home'||event.key==='End')void turn(event.key==='Home'?0:(deck?.slides.length??1)-1);
    else if(event.target===surface&&event.key===' ') {if(!event.repeat)onclose(item.id);}
    else if(event.target===surface&&event.key==='Enter') {if(shown&&!event.repeat)onopen(item,shown.id);}
    else return;
    event.preventDefault();event.stopPropagation();
  }
</script>

<svelte:window onkeydown={key}/>
<Dialog workspace title="Document preview" class="library-quick-look" closeLabel="Close document preview" bind:element={dialog} onclose={()=>onclose(item.id)}>
  <section class="look" aria-label="Read-only preview" data-modal-tabs>
    <div class="look-head">
      <div class="identity" aria-live="polite">
        <h3 title={info.title}>{info.title}</h3>
        <div class="details">
          <span>{current?'Open now':'Edited '+libraryDate(info.updatedAt,true)}</span>
          <span>{info.width} × {info.height}</span>
          {#if shown?.source?.render}<span>Source reference</span>{/if}
        </div>
      </div>
      {#if documents.length>1}
        <div class="switcher" role="group" aria-label="Browse documents">
          <IconButton label="Previous document" title="Previous document" aria-keyshortcuts="Alt+ArrowLeft" aria-disabled={opening||index===0} onclick={()=>change(index-1)}><ArrowLeft size={16}/></IconButton>
          <span>Document {index+1} of {documents.length}</span>
          <IconButton label="Next document" title="Next document" aria-keyshortcuts="Alt+ArrowRight" aria-disabled={opening||index===documents.length-1} onclick={()=>change(index+1)}><ArrowRight size={16}/></IconButton>
        </div>
      {/if}
    </div>
    <!-- The preview is a single keyboard reading position. The filmstrip is a
         pointer shortcut to the same navigation provided by the footer. -->
    <span class="sr-only" id={hint}>Use the left and right arrows to browse slides. Press Enter to open this slide or Space to return to the library.</span>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard reading position for slide navigation) -->
    <section class="look-stage" aria-label="Slide preview" aria-describedby={hint} tabindex="0" data-dialog-autofocus bind:this={surface}>
      {#if deck&&shown}
        <div class="paper" style:--ratio={deck.width/deck.height}>
          <SlideThumbnail {deck} slide={shown} original={!!shown.source?.render} active/>
        </div>
      {:else if failure}
        <FeedbackState state="error" title="Preview unavailable" description={failure}>
          <Button variant="secondary" onclick={()=>{surface.focus();attempt++}}>Try again</Button>
        </FeedbackState>
      {:else}
        <FeedbackState state="loading" title="Loading preview…"/>
      {/if}
    </section>
    {#if deck&&deck.slides.length>1}
      <div class="look-strip" role="group" aria-label="Nearby slides">
        {#each nearby as slide,i (slide.id)}
          <div class="frame">
            <span class="mini" aria-hidden="true" style:--ratio={deck.width/deck.height}>
              <SlideThumbnail {deck} {slide} original={!!slide.source?.render} active/>
            </span>
            <button type="button" tabindex="-1" class="thumb" aria-current={page===startAt+i?'page':undefined}
              aria-label={'Preview slide '+(startAt+i+1)} onclick={()=>turn(startAt+i,true)}></button>
          </div>
        {/each}
      </div>
    {/if}
  </section>
  {#snippet footer()}
    <DialogFooter>
      {#snippet info()}
        <div class="pager" role="group" aria-label="Browse slides">
          <IconButton label="Previous slide" title="Previous slide" aria-disabled={!shown||opening||page===0} onclick={()=>turn(page-1)}><ChevronLeft size={16}/></IconButton>
          <span role="status">{#if shown}Slide {page+1} of {deck?.slides.length}{#if shown.hidden}<span class="hidden-slide"><EyeOff size={16}/>Hidden</span>{/if}{/if}</span>
          <IconButton label="Next slide" title="Next slide" aria-disabled={!shown||opening||page+1===deck?.slides.length} onclick={()=>turn(page+1)}><ChevronRight size={16}/></IconButton>
        </div>
      {/snippet}
      {#snippet actions()}
        <Button variant="secondary" onclick={()=>onclose(item.id)}>Back to library</Button>
        <Button variant="primary" disabled={!shown} busy={opening} onclick={()=>shown&&onopen(item,shown.id)}>Open slide</Button>
      {/snippet}
    </DialogFooter>
  {/snippet}
</Dialog>

<style>
  .look { flex:1; display:flex; flex-direction:column; min-width:0; min-height:0; container:look / size; }
  .look-head,.details,.switcher,.pager,.hidden-slide,.pager span,.look-strip,.frame,.look-stage { display:flex; align-items:center; }
  .look-head { gap:16px; padding:14px var(--dialog-gutter); justify-content:space-between; border-bottom:1px solid var(--border-subtle); }
  .identity { min-width:0; }
  .identity h3 { font-size:var(--ui-body); font-weight:var(--ui-weight-medium); line-height:var(--ui-line-body); margin:0 0 2px; overflow-wrap:anywhere; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; line-clamp:2; overflow:hidden; }
  .details,.switcher,.pager { font-size:var(--ui-meta); color:var(--text-secondary); line-height:var(--ui-line-body); font-variant-numeric:tabular-nums; }
  .details { gap:2px 16px; flex-wrap:wrap; }
  .switcher,.pager,.pager span,.hidden-slide { gap:8px; }
  .switcher { flex:none; }
  .pager { display:grid; grid-template-columns:auto minmax(0,1fr) auto; width:fit-content; max-width:100%; gap:4px; }
  .pager > span { justify-content:center; row-gap:0; }
  .pager span { color:var(--text-primary); flex-wrap:wrap; }
  .pager .hidden-slide { color:var(--text-secondary); gap:4px; }
  :is(.switcher,.pager) :global(button[aria-disabled="true"]) { color:var(--text-disabled);cursor:default; }
  .look-stage { background:var(--surface-start); flex:1; min-height:0; min-width:0; justify-content:center; padding:20px; container:paper / size; overflow:auto; }
  .look-stage:focus-visible { outline-offset:-3px; }
  .paper { width:min(100cqw,calc(100cqh * var(--ratio))); flex:none; box-shadow:0 0 0 1px var(--border-subtle),0 4px 16px rgb(0 0 0 / 6%); }
  .paper,.mini { aspect-ratio:var(--ratio); overflow:hidden; display:block; pointer-events:none; }
  .look-strip { gap:8px; padding:10px var(--dialog-gutter); justify-content:center; border-top:1px solid var(--border-subtle); }
  .frame { position:relative; width:min(13%,100px); aspect-ratio:16/10; justify-content:center; border-radius:var(--r-item); border:1px solid var(--border-subtle); background:var(--surface-start); padding:3px; container-type:size; }
  .thumb { position:absolute; inset:-1px; border-radius:inherit; background:transparent; }
  .thumb:hover { outline:1px solid var(--control-selected-border); }
  .thumb[aria-current] { outline:2px solid var(--accent-line); outline-offset:1px; }
  .mini { width:min(100cqw,calc(100cqh * var(--ratio))); }
  @container look (height < 410px) {
    .look-strip { display:none; }
    .look-head { padding-block:8px; }
    .identity h3 { -webkit-line-clamp:1; line-clamp:1; }
    .look-stage { padding:12px; }
  }
  @container paper (height < 190px) {
    .look-stage :global(.ui-empty-state) { margin-block:auto; padding-block:4px; }
  }
</style>
