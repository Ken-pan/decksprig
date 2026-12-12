<script lang="ts">
  import {tick, untrack} from 'svelte';
  import {ArrowLeft, ArrowRight, Check, Copy, Eye, EyeOff, Search} from '@lucide/svelte';
  import {editor} from '../core/editor.svelte';
  import {countLabel} from '../core/ui-copy';
  import {sorterPages, sorterDestination} from '../core/slide-sorter';
  import {libraryNavigationIndex} from '../core/library-navigation';
  import {selectSlideRange, type SlideSelectionIntent} from '../core/slide-selection';
  import type {SlideMove} from '../core/slide-order';
  import type {SlideDragSnapshot} from '../slide-rail-drag';
  import Dialog from './Dialog.svelte';
  import {Button, DialogFooter, EmptyState, IconButton, SearchField} from './ui';
  import PopoverPanel from './ui/PopoverPanel.svelte';
  import SlideThumbnail from './SlideThumbnail.svelte';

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
  let returnToCanvas = false;
  let movePanel = $state<PopoverPanel>();
  let position = $state('');
  let moveRevision = $state(0);
  const moveHelp = description + '-position';
  const lastPosition = $derived(order.length - ids.length + 1);
  const invalid = $derived(!/^\d+$/.test(position) || Number(position)<1 || Number(position)>lastPosition);
  const destination = $derived(invalid ? undefined : sorterDestination(order,ids,Number(position)));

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
    announcement = 'Moved to position ' + (order.indexOf(id) + 1);
    void reveal(id);
  }
  function move(direction: SlideMove) {
    if (deck && !filtered && ids.length && editor.moveSlides(ids,direction)) moved();
  }
  function visibility() {
    if (!deck || !ids.length) return;
    const hidden = !unhide;
    const count = editor.setSlidesHidden(ids, hidden);
    if (count) editor.notify(deck.slides.every(s=>s.hidden) ? 'All slides are hidden. Unhide a slide to present.'
      : countLabel(count, 'slide') + (hidden ? ' hidden from presentation' : ' included in presentation'));
  }
  function duplicate() {
    if (!deck || !ids.length || ids.length + deck.slides.length > 500) return;
    const copies = editor.duplicateSlides(ids);
    if (!copies.length) return;
    query = '';
    cursor = copies[0];
    selection = {ids:[...copies],anchor:cursor};
    announcement = countLabel(copies.length,'slide') + ' duplicated';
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
    editor.notify(redo ? 'Change redone' : 'Change undone');
  }
  function historyKey(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z') return;
    if (!(event.target instanceof Element) || !event.target.closest('.sorter-dialog[open]') || event.target.closest('input, [popover]')) return;
    event.preventDefault();
    history(event.shiftKey);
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
      const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
      const next = libraryNavigationIndex(event.key,order.indexOf(id),order.length,columns,Math.floor(grid.clientHeight / Math.max(1,grid.firstElementChild?.clientHeight ?? 1)));
      if (next === undefined) return;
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
  function clearDrag() { drag = undefined; target = ''; }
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
    <section class="sorter" aria-label="Organize slides">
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
      <div class="sorter-scroll">
        {#if pages.length}
          <div class="sorter-grid" bind:this={grid} role="listbox" aria-label="Slide previews" aria-describedby={description} aria-multiselectable="true">
            {#each pages as page (page.slide.id)}
              {@const id = page.slide.id}
              <button type="button" class="sorter-item" role="option" aria-selected={selected.has(id)}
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
                  <SlideThumbnail {deck} slide={page.slide} original={editor.sourceMode}/>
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
    <DialogFooter>
      {#snippet info()}
        <span role="status" class="sorter-status">
          <strong>{ids.length} of {countLabel(deck?.slides.length ?? 0,'slide')} selected</strong>
          {#if hiddenCount}<span>{hiddenCount} hidden</span>{/if}
          <span class="sr-only">{announcement}</span>
        </span>
      {/snippet}
      {#snippet actions()}
        <span class="sorter-tip">{filtered ? 'Clear search to reorder' : 'Drag or use Alt + arrows to reorder'}</span>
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
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem, 224px), 1fr));
    gap: 16px 8px;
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
  .sorter-label { min-width: 0; line-height: var(--ui-line-control); font-size: var(--ui-meta); pointer-events: none; }
  .number { font-variant-numeric: tabular-nums; color: var(--text-secondary); }
  .caption { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sorter-item.dragging { opacity: .5; }
  .sorter-item:is(.before,.after)::after {
    content: ''; position: absolute; inset-block: 4px; width: 3px; border-radius: 2px; background: var(--accent-line);
  }
  .sorter-item.before::after { left: -6px; }
  .sorter-item.after::after { right: -6px; }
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
