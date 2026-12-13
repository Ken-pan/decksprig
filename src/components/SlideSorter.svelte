<script module lang="ts">
  // View preference for this editor session, independent of document data.
  let rememberedWidth:number|undefined;
</script>
<script lang="ts">
  import {tick, untrack} from 'svelte';
  import {ArrowLeft, ArrowRight, Check, Copy, Eye, EyeOff, Search, Minus, Plus, Undo2, Redo2} from '@lucide/svelte';
  import {editor} from '../core/editor.svelte';
  import {notificationDuration,notificationLifetime} from '../notification-lifetime';
  import {countLabel} from '../core/ui-copy';
  import {sorterPages, sorterDestination} from '../core/slide-sorter';
  import {defaultCellWidth,sorterAnchor,sorterColumns,sorterRows,sorterWindow,sorterRowGap,sorterColumnGap} from '../core/sorter-layout';
  import {libraryNavigationIndex} from '../core/library-navigation';
  import {selectSlideRange, type SlideSelectionIntent} from '../core/slide-selection';
  import type {SlideMove} from '../core/slide-order';
  import type {SlideDragSnapshot} from '../slide-rail-drag';
  import Dialog from './Dialog.svelte';
  import {Button, DialogFooter, EmptyState, IconButton, SearchField} from './ui';
  import PopoverPanel from './ui/PopoverPanel.svelte';
  import SlideCanvas from './SlideCanvas.svelte';

  let {onclose}: {onclose: () => void} = $props();
  const deckId = untrack(() => editor.deck?.id);
  const deck = $derived(editor.deck?.id === deckId ? editor.deck : null);
  const description = $props.id();
  let grid = $state<HTMLDivElement>();
  let query = $state('');
  let filtered = $derived(!!query.trim());
  let pages = $derived(sorterPages(deck?.slides ?? [], query));
  let order = $derived(pages.map(p => p.slide.id));
  // Browsing alone never changes the editing selection or leaves a different slide on Escape.
  let cursor = $state(untrack(() => editor.activeId));
  let selection = $state(untrack(() => ({ids: [...editor.selectedSlides], anchor: editor.slideAnchor || editor.activeId})));
  let tabStop = $derived(order.includes(cursor) ? cursor : order[0]);
  let selected = $derived(new Set(selection.ids));
  let chosen = $derived(pages.filter(p => selected.has(p.slide.id)));
  let ids = $derived(chosen.map(p => p.slide.id));
  let hiddenCount = $derived(deck?.slides.filter(s => s.hidden).length ?? 0);
  let unhide = $derived(!!chosen.length && chosen.every(p => p.slide.hidden));
  let editTarget = $derived(chosen.length === 1 ? ids[0] : undefined);
  let drag = $state.raw<SlideDragSnapshot>();
  let target = $state('');
  let after = $state(false);
  let announcement = $state('');
  let resultSequence = $state(0);
  // Keep ordinary confirmations in the footer so moving a slide never resizes
  // the grid. Keep the editor's notification history and all warning surfaces.
  function confirmChange(message:string, alreadyNotified=false) {
    if(!alreadyNotified)editor.notify(message);
    if(editor.noticeTone!=='success')return;
    announcement=message;
    resultSequence=editor.noticeSequence;
    editor.notice='';
  }
  let returnToCanvas = false;
  let movePanel = $state<PopoverPanel>();
  let position = $state('');
  let moveRevision = $state(0);
  const moveHelp = description + '-position';
  const lastPosition = $derived(order.length - ids.length + 1);
  const invalid = $derived(!/^\d+$/.test(position) || Number(position)<1 || Number(position)>lastPosition);
  const destination = $derived(invalid ? undefined : sorterDestination(order,ids,Number(position)));

  let scroller=$state<HTMLDivElement>();
  let width=$state(1160), viewport=$state(600), offset=$state(0), itemHeight=$state(165);
  let targetWidth=$state(rememberedWidth??defaultCellWidth);
  let dragSource=$state('');
  const layout=$derived(sorterColumns(width,targetWidth));
  const columns=$derived(layout.count);
  const rowCount=$derived(Math.ceil(pages.length/columns));
  const windowed=$derived(pages.length>60);
  const indices=$derived(sorterWindow(pages.length,columns,itemHeight,viewport,offset,
    [order.indexOf(tabStop),dragSource?order.indexOf(dragSource):-1]));
  // All cards share the same aspect ratio and column width. One measurement
  // lets visible previews paint together, including after a large scroll jump.
  let artworkWidth=$state(0);
  const firstArt=$derived(Math.max(0,Math.floor((offset-28)/(itemHeight+sorterRowGap)))*columns);
  const lastArt=$derived(Math.ceil((offset+viewport+28)/(itemHeight+sorterRowGap))*columns);
  const sizeValue=$derived(layout.maximum-columns+1);

  let resizeFrame=0, anchorId='';
  // WebKit may resolve the new column count and the row height on different
  // frames. Carry the pre-resize page until both have taken effect.
  function reflow(){
    if(!anchorId)anchorId=order[sorterAnchor(order.length,order.indexOf(tabStop),columns,itemHeight,viewport,offset)]??'';
    if(!resizeFrame)resizeFrame=requestAnimationFrame(alignGrid);
  }
  function alignGrid(){
    resizeFrame=0;
    if(!scroller?.isConnected||!grid?.firstElementChild){anchorId='';return;}
    const h=grid.firstElementChild.getBoundingClientRect().height;
    if(h>0&&Math.abs(h-itemHeight)>.05){
      itemHeight=h;reflow();return;
    }
    const index=order.indexOf(anchorId);
    anchorId='';
    if(index<0)return;
    const top=Math.floor(index/columns)*(itemHeight+sorterRowGap);
    if(top<offset-8||top+itemHeight>offset+viewport+8)scroller.scrollTop=top;
    offset=scroller.scrollTop;
  }
  function measureItem(node:HTMLElement,first:boolean){
    let observer:ResizeObserver|undefined;
    function observe(enabled:boolean){
      observer?.disconnect();
      if(!enabled)return;
      const art=node.querySelector<HTMLElement>('.sorter-art')!;
      observer=new ResizeObserver(entries=>{
        for(const entry of entries){
          if(entry.target===art){
            if(entry.contentRect.width>0)artworkWidth=entry.contentRect.width;
          }else{
            const h=entry.borderBoxSize?.[0]?.blockSize??node.offsetHeight;
            if(h>0&&Math.abs(h-itemHeight)>.05){reflow();itemHeight=h;}
          }
        }
      });
      observer.observe(node);
      observer.observe(art);
    }
    observe(first);
    return {update:observe,destroy:()=>observer?.disconnect()};
  }
  function sizeGrid(node:HTMLDivElement){
    const observer=new ResizeObserver(([entry])=>{
      const w=entry.contentRect.width,h=entry.contentRect.height;
      if(w<=0||h<=0)return;
      reflow();
      width=w;viewport=h;
    });
    observer.observe(node);
    return {destroy(){observer.disconnect();cancelAnimationFrame(resizeFrame);}};
  }
  function zoom(value:number){
    if(value<1||value>layout.maximum||value===sizeValue)return;
    reflow();
    const across=layout.maximum-value+1;
    targetWidth=rememberedWidth=(width+sorterColumnGap)/across-sorterColumnGap;
  }

  function prepareMove() {
    position = String(chosen[0].index + 1);
    moveRevision = deck!.revision;
  }
  function place(event: SubmitEvent) {
    event.preventDefault();
    if (!deck || !destination || filtered) return;
    movePanel?.close();
    if (deck.revision !== moveRevision) {editor.notify('The document changed. Move the slides again.','warning'); return;}
    if (editor.dropSlides(ids,destination.target,destination.after,moveRevision)) moved();
  }

  function select(id: string, intent: SlideSelectionIntent = {}) {
    cursor = id;
    selection = selectSlideRange(order, selection, id, intent);
    announcement = '';
  }
  async function reveal(id: string, focus = true) {
    await tick();
    if (!id || !grid?.isConnected || !grid.closest('dialog[open]')) return;
    const item = grid.querySelector<HTMLElement>('[data-page="' + CSS.escape(id) + '"]');
    if (focus) item?.focus({preventScroll:true});
    item?.scrollIntoView({block:'nearest', inline:'nearest'});
  }
  function edit(id: string) {
    if (!deck || !order.includes(id)) return;
    returnToCanvas = true;
    if (editor.activeId !== id || editor.selectingSlides) editor.chooseSlide(id);
    onclose();
  }
  function filter(value: string) {
    query = value;
    const match = query.trim() ? order[0] : editor.activeId;
    if (match) {
      select(match);
      void reveal(match, false);
    } else {
      selection = {ids:[],anchor:''};
      announcement = '';
    }
  }
  function searchKey(event: KeyboardEvent) {
    if (event.isComposing || event.keyCode === 229 || event.defaultPrevented) return;
    if (event.key === 'Escape' && query) {
      event.preventDefault(); event.stopPropagation(); filter('');
    } else if (tabStop && (event.key === 'ArrowDown' || event.key === 'Enter')) {
      event.preventDefault();
      if (event.key === 'Enter' && pages.length === 1) edit(tabStop);
      else void reveal(tabStop);
    }
  }
  function moved() {
    const id = ids.includes(cursor) ? cursor : ids[0];
    cursor = id;
    const first=chosen[0].index+1, last=chosen.at(-1)!.index+1;
    confirmChange(first===last ? 'Moved to position '+first : 'Moved to positions '+first+'–'+last,true);
    void reveal(id);
  }
  function move(direction: SlideMove) {
    if (deck && !filtered && ids.length && editor.moveSlides(ids,direction)) moved();
  }
  function visibility() {
    if (!deck || !ids.length) return;
    const hidden = !unhide;
    const count = editor.setSlidesHidden(ids, hidden);
    if (!count) return;
    if (deck.slides.every(s=>s.hidden)) {
      announcement='';
      editor.notify('All slides are hidden. Unhide a slide to present.', 'warning');
    } else confirmChange(countLabel(count, 'slide') + (hidden ? ' hidden' : ' unhidden'));
  }
  function duplicate() {
    if (!deck || !ids.length || ids.length + deck.slides.length > 500) return;
    const copies = editor.duplicateSlides(ids);
    if (!copies.length) return;
    query = '';
    cursor = copies[0];
    selection = {ids:[...copies],anchor:cursor};
    confirmChange(countLabel(copies.length,'slide') + ' duplicated',true);
    void reveal(cursor);
  }
  function history(redo: boolean) {
    if (!deck || !(redo ? editor.future.length : editor.past.length)) return;
    const focusId = tabStop;
    if (redo) editor.redo(); else editor.undo();
    const id = order.includes(focusId) ? focusId : order.includes(editor.activeId) ? editor.activeId : order[0];
    if (id) {
      if (!ids.length) select(id);
      cursor = id;
      void reveal(id);
    }
    confirmChange(redo ? 'Change redone' : 'Change undone');
  }
  function historyKey(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey || !(event.ctrlKey || event.metaKey)) return;
    const key=event.key.toLowerCase();
    if (key!=='z' && !(key==='y' && event.ctrlKey && !event.shiftKey)) return;
    if (!(event.target instanceof Element) || !event.target.closest('.sorter-dialog[open]') || event.target.closest('input:not([type=range]), [popover]')) return;
    event.preventDefault();
    history(event.shiftKey || key==='y');
  }
  function key(event: KeyboardEvent, id: string) {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    const cmd = event.metaKey || event.ctrlKey;
    const step: Record<string,SlideMove> = {ArrowLeft:'earlier',ArrowUp:'earlier',ArrowRight:'later',ArrowDown:'later',Home:'start',End:'end'};
    if (event.altKey && step[event.key]) move(step[event.key]);
    else if (event.altKey) return;
    else if (cmd && event.key.toLowerCase() === 'a') selection = {ids:[...order],anchor:id};
    else if (cmd && event.key.toLowerCase() === 'd') { if (!event.repeat) duplicate(); }
    else if (cmd && event.shiftKey && event.key.toLowerCase() === 'h') { if (!event.repeat) visibility(); }
    else if (event.key === 'Enter') edit(id);
    else if (event.key === ' ') { if (!event.repeat) select(id,{toggle:true,range:event.shiftKey}); }
    else {
      if (!grid) return;
      const index=order.indexOf(id);
      const next = libraryNavigationIndex(event.key,index,order.length,columns,sorterRows(viewport,itemHeight));
      if (next === undefined) return;
      if(scroller&&(event.key==='PageDown'||event.key==='PageUp')){
        scroller.scrollTop+=(Math.floor(next/columns)-Math.floor(index/columns))*(itemHeight+sorterRowGap);
        offset=scroller.scrollTop;
      }
      if (cmd && !event.shiftKey) cursor = order[next];
      else select(order[next],{range:event.shiftKey,additive:cmd});
      void reveal(order[next]);
    }
    event.preventDefault();
    event.stopPropagation();
  }
  function start(event: DragEvent, id: string) {
    if (filtered || !deck || !event.dataTransfer) {event.preventDefault(); return;}
    if (!selected.has(id)) select(id);
    dragSource=id;
    drag = {ids:[...ids],deckId:deck.id,revision:deck.revision};
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-decksprig-slide','move');
  }
  function over(event: DragEvent & {currentTarget: HTMLButtonElement}, id: string) {
    if (!drag || filtered || drag.ids.includes(id)) {target='';return;}
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    after = event.clientX > box.left + box.width / 2;
    target = id;
  }
  function clearDrag() { dragSource=''; drag = undefined; target = ''; }
  function drop(event: DragEvent, id: string) {
    if (!drag) return;
    event.preventDefault();
    const snapshot = drag;
    const valid = !filtered && deck?.id === snapshot.deckId && target === id;
    clearDrag();
    if (!valid) return;
    if (deck?.revision !== snapshot.revision) {editor.notify('The document changed. Move the slides again.','warning');return;}
    if (editor.dropSlides(snapshot.ids,id,after,snapshot.revision)) moved();
  }
</script>

<svelte:window onkeydown={historyKey} />
<Dialog title="Slide sorter" workspace {onclose} class="sorter-dialog"
  returnFocus={()=>returnToCanvas ? document.querySelector<HTMLElement>('.canvas-stage') ?? undefined : undefined}>
  {#if deck}
    <section class="sorter" aria-label="Organize slides" data-modal-tabs>
      <div class="sorter-bar">
        <SearchField label="Find slides" placeholder="Find text or #page" value={query}
          oninput={event=>filter(event.currentTarget.value)} onkeydown={searchKey} count={filtered ? pages.length : undefined} />
        <div class="tools" role="group" aria-label="Selected slide actions">
          {#if !filtered}
            <IconButton label="Move earlier" title="Move earlier" disabled={!chosen.length || chosen[0].index===0} onclick={()=>move('earlier')}><ArrowLeft size={16}/></IconButton>
            <IconButton label="Move later" title="Move later" disabled={!chosen.length || chosen.at(-1)?.index===pages.length-1} onclick={()=>move('later')}><ArrowRight size={16}/></IconButton>
            <PopoverPanel bind:this={movePanel} title="Move to position" width={320} autoHeight viewportOnly
              disabled={!ids.length || ids.length===order.length} onopen={prepareMove}>
              {#snippet trigger()}Move to{/snippet}
              <form class="move-form" onsubmit={place}>
                <label class="field-label">{ids.length>1 ? 'First position' : 'New position'}
                  <input type="text" inputmode="numeric" autocomplete="off" bind:value={position}
                    data-popover-autofocus onfocus={e=>e.currentTarget.select()} aria-invalid={invalid} aria-describedby={moveHelp}/>
                </label>
                <p id={moveHelp} class="hint" class:invalid>
                  {#if invalid}Enter a position from 1 to {lastPosition}.
                  {:else if !destination}Already at this position.
                  {:else if ids.length>1}Move {ids.length} slides to positions {Number(position)}–{Number(position)+ids.length-1}.
                  {:else}Move slide {chosen[0]?.index+1} to position {Number(position)}.{/if}
                </p>
                <Button variant="primary" type="submit" disabled={!destination}>Move</Button>
              </form>
            </PopoverPanel>
            <span class="divider"></span>
          {:else}
            <Button onclick={()=>filter('')}>Clear search</Button>
          {/if}
          <Button disabled={!ids.length} onclick={visibility}>
            {#if unhide}<Eye size={16}/>Unhide{:else}<EyeOff size={16}/>Hide{/if}
          </Button>
          <Button disabled={!ids.length || ids.length+deck.slides.length>500} onclick={duplicate}><Copy size={16}/>Duplicate</Button>
        </div>
      </div>
      <span class="sr-only" id={description}>Use arrow keys to browse, Shift to extend selection, Space to toggle and Enter to edit. Clear search to move slides with Alt and the arrow keys.</span>
      <div class="sorter-scroll" bind:this={scroller} use:sizeGrid onscroll={e=>offset=e.currentTarget.scrollTop}>
        {#if pages.length}
          <div class="sorter-grid" bind:this={grid}
            style:grid-template-columns={'repeat('+columns+', minmax(0, 1fr))'}
            style:grid-template-rows={windowed?'repeat('+rowCount+', '+itemHeight+'px)':undefined}
            style:row-gap={sorterRowGap+'px'} style:column-gap={sorterColumnGap+'px'} role="listbox" aria-label="Slide previews" aria-describedby={description} aria-multiselectable="true">
            {#each indices as i (pages[i].slide.id)}
              {@const page=pages[i]}
              {@const id = page.slide.id}
              <button type="button" class="sorter-item" role="option" use:measureItem={i===0}
                style:grid-row={windowed?Math.floor(i/columns)+1:undefined} style:grid-column={windowed?i%columns+1:undefined}
                aria-posinset={i+1} aria-setsize={pages.length} title={page.caption||page.label} aria-selected={selected.has(id)}
                aria-current={editor.activeId===id ? 'page' : undefined}
                data-page={id} tabindex={id===tabStop ? 0 : -1} data-dialog-autofocus={id===tabStop ? '' : undefined}
                onfocus={()=>{cursor=id;void reveal(id,false)}}
                onclick={event=>select(id,{range:event.shiftKey,toggle:event.metaKey||event.ctrlKey,additive:event.metaKey||event.ctrlKey})}
                ondblclick={()=>edit(id)} onkeydown={event=>key(event,id)}
                draggable={!filtered} ondragstart={event=>start(event,id)} ondragover={event=>over(event,id)}
                ondragleave={event=>{if(target===id && !event.currentTarget.contains(event.relatedTarget as Node|null))target='';}}
                ondrop={event=>drop(event,id)} ondragend={clearDrag}
                class:dragging={drag?.ids.includes(id)} class:before={target===id&&!after} class:after={target===id&&after}>
                <div class="sorter-art" aria-hidden="true" style:--page-ratio={deck.width/deck.height}>
                  {#if i>=firstArt&&i<lastArt&&artworkWidth}
                    <SlideCanvas {deck} slide={page.slide} original={editor.sourceMode} thumbnail layoutWidth={artworkWidth}/>
                  {/if}
                </div>
                <div class="sorter-label">
                  <span class="number"><span class="sr-only">Slide </span>{page.index+1}</span>
                  <span class="caption">{page.caption}</span>
                  {#if page.slide.hidden}<span class="sr-only">Hidden from presentation</span><EyeOff size={16} aria-hidden="true"/>{/if}
                  {#if selected.has(id)}<Check size={16} aria-hidden="true"/>{/if}
                </div>
              </button>
            {/each}
          </div>
        {:else}
          <EmptyState icon={Search} title="No matching slides" description="Try a different word or a page number like #3.">
            <Button variant="secondary" onclick={()=>{filter('');void reveal(tabStop)}}>Show all slides</Button>
          </EmptyState>
        {/if}
      </div>
    </section>
  {/if}
  {#snippet footer()}
    <DialogFooter class="sorter-footer">
      {#snippet info()}
        <div class="sorter-summary">
          <div class="history" role="group" aria-label="Document history">
            <IconButton label="Undo" title="Undo" aria-keyshortcuts="Meta+Z Control+Z" disabled={!editor.past.length} onclick={()=>history(false)}><Undo2 size={16}/></IconButton>
            <IconButton label="Redo" title="Redo" aria-keyshortcuts="Meta+Shift+Z Control+Shift+Z Control+Y" disabled={!editor.future.length} onclick={()=>history(true)}><Redo2 size={16}/></IconButton>
          </div>
          <span class="divider"></span>
          <span role="status" class="sorter-status" class:confirmed={!!announcement}>
            <strong>{ids.length} of {countLabel(deck?.slides.length ?? 0,'slide')} selected</strong>
            {#if hiddenCount}<span class="hidden-count">{hiddenCount} hidden</span>{/if}
            {#if announcement}
              <span class="result" use:notificationLifetime={{id:resultSequence,duration:notificationDuration('success',announcement),dismiss:()=>announcement=''}}>
                <Check size={16} aria-hidden="true"/>{announcement}
              </span>
            {/if}
          </span>
        </div>
      {/snippet}
      {#snippet actions()}
        <span class="sorter-tip">{filtered ? 'Clear search to reorder' : 'Drag or use Alt + arrows to reorder'}</span>
        <div class="sorter-zoom" role="group" aria-label="Thumbnail size">
          <IconButton label="Smaller thumbnails" title="Smaller thumbnails" aria-disabled={sizeValue===1} onclick={()=>zoom(sizeValue-1)}><Minus size={16}/></IconButton>
          <input type="range" aria-label="Thumbnail size" title={columns===1?'1 slide per row':columns+' slides per row'}
            min="1" max={layout.maximum} step="1" value={sizeValue} disabled={layout.maximum<2}
            aria-valuetext={columns===1?'1 slide per row':columns+' slides per row'} oninput={e=>zoom(Number(e.currentTarget.value))}/>
          <IconButton label="Larger thumbnails" title="Larger thumbnails" aria-disabled={sizeValue===layout.maximum} onclick={()=>zoom(sizeValue+1)}><Plus size={16}/></IconButton>
        </div>
        <Button variant="primary" disabled={!editTarget} onclick={()=>editTarget && edit(editTarget)}>Edit slide</Button>
      {/snippet}
    </DialogFooter>
  {/snippet}
</Dialog>

<style>
  .sorter {
    display: flex;
    flex-direction: column;
    min-width: 0;
    width: 100%;
    height: 100%;
    container: sorter / inline-size;
  }
  .sorter-bar, .tools, .sorter-status, .sorter-label {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  .sorter-bar {
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--space-2) var(--space-4);
    padding: var(--space-3) var(--dialog-gutter);
    border-bottom: 1px solid var(--border-subtle);
  }
  .sorter-bar :global(.ui-search-field) { flex: 1 1 12rem; max-width: 26rem; }
  .tools { flex-wrap: wrap; gap: var(--space-1); }
  .move-form { display: grid; gap: var(--space-3); padding: var(--popover-gutter); }
  .move-form :is(.field-label,.hint) { margin: 0; }
  .move-form .invalid { color: var(--danger-text); }
  .move-form :global(button) { justify-self: end; }
  .divider { width: 1px; height: 16px; margin-inline: var(--space-1); background: var(--border-subtle); }
  .sorter-scroll {
    container-type: size;
    position: relative;
    overflow-anchor: none;
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 16px;
    scroll-padding: 12px;
    overscroll-behavior: contain;
    background: var(--surface-start);
  }
  .sorter-grid {
    display: grid;
    align-items: start;
  }
  .sorter-item {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    justify-items: stretch;
    align-content: start;
    gap: var(--space-2);
    min-width: 0;
    padding: 8px;
    border-radius: var(--r-control);
    background: transparent;
    color: var(--text-primary);
    text-align: left;
    cursor: pointer;
  }
  .sorter-item:hover { background: var(--state-hover); }
  .sorter-item[aria-selected=true] { background: var(--state-selected); outline: 1px solid var(--control-selected-border); outline-offset: -1px; }
  .sorter-item[aria-current] { outline: 2px solid var(--accent-line); outline-offset: -2px; }
  .sorter-grid .sorter-item:focus-visible { outline: 3px solid var(--accent-line); outline-offset: -3px; }
  .sorter-art {
    /* The whole caption and focus ring must fit even for portrait slides. */
    width: min(100%, calc(max(56px, 100cqh - 48px - 1.5rem) * var(--page-ratio)));
    aspect-ratio: var(--page-ratio);
    justify-self: center;
    position: relative;
    overflow: hidden;
    border-radius: var(--r-item);
    background: var(--field-surface);
    pointer-events: none;
  }
  .sorter-art::after { content: ''; position: absolute; inset: 0; border: 1px solid var(--border-subtle); border-radius: inherit; }
  .sorter-label { min-width: 0; min-height: 16px; line-height: var(--ui-line-control); font-size: var(--ui-meta); pointer-events: none; }
  .sorter-label :global(svg) { height:16px; width:16px; flex:none; }
  .number { font-variant-numeric: tabular-nums; color: var(--text-secondary); }
  .caption { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sorter-item.dragging { opacity: .5; }
  .sorter-item:is(.before,.after)::after {
    content: ''; position: absolute; inset-block: 4px; width: 3px; border-radius: 2px; background: var(--accent-line);
  }
  .sorter-item.before::after { left: -6px; }
  .sorter-item.after::after { right: -6px; }
  .sorter-zoom { display:flex; align-items:center; gap:4px; margin-inline-end:var(--space-2); }
  .sorter-zoom input {
    width:108px;
    height:32px;
    padding:0;
    margin:0;
    cursor:pointer;
    border:0;
    background:transparent;
    accent-color:var(--text-primary);
  }
  .sorter-zoom input:focus-visible { outline:2px solid var(--accent-line); outline-offset:1px; border-radius:var(--r-control); }
  @media (forced-colors:none) {
    .sorter-zoom input {
      appearance:none;
      background:linear-gradient(var(--control-selected-border),var(--control-selected-border)) center / 100% 2px no-repeat;
    }
    .sorter-zoom input::-webkit-slider-thumb { appearance:none; width:14px; height:14px; border-radius:50%; background:var(--text-primary); }
    .sorter-zoom input::-moz-range-thumb { width:14px; height:14px; border-radius:50%; border:0; background:var(--text-primary); }
  }
  .sorter-zoom :global(button[aria-disabled=true]) { color:var(--text-tertiary); cursor:default; }
  :global(.dialog-footer.sorter-footer) { container: sorter-footer / inline-size; }
  .sorter-summary, .history, .result { display:flex; align-items:center; }
  .sorter-summary { gap:var(--space-2); }
  .history { gap:var(--space-1); }
  .result { gap:var(--space-1); color:var(--text-primary); }
  .result :global(svg) { flex:none; }
  @container sorter-footer (width < 68rem) {
    .sorter-tip { display:none; }
  }
  @container sorter-footer (width < 54rem) {
    .sorter-status.confirmed :is(strong,.hidden-count) { display:none; }
  }
  .sorter-tip, .sorter-status { font-size: var(--ui-meta); color: var(--text-secondary); }
  .sorter-status { flex-wrap: wrap; }
  .sorter-tip { margin-inline-end: var(--space-2); }
  .sorter-status strong { color: var(--text-primary); font-weight: var(--ui-weight-medium); }
  @container sorter (width < 42rem) {
    .sorter-bar :global(.ui-search-field) { max-width: none; }
    .sorter-scroll { padding: 8px; }
  }
  @media (forced-colors: active) {
    .sorter-item:is([aria-selected=true],:focus-visible) { outline-color: Highlight; }
  }
</style>
