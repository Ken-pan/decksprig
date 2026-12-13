<script lang="ts">
  import {rememberPanelScroll} from '../panel-scroll.svelte';
  import {tick,untrack,onDestroy} from 'svelte';
  import {editor} from '../core/editor.svelte';
  import {Eye,EyeOff,Lock,Unlock,Group,ChevronDown,ChevronRight,GripVertical,PanelTop,Layers,Search,X,Pencil,Ellipsis,LocateFixed,Keyboard} from '@lucide/svelte';
  import {elementIcon} from './icons';
  import {layoutIcons} from './icons/layout-icons';
  import {countLabel} from '../core/ui-copy';
  import {isPointerGestureActive} from '../pointer-cursor';
  import {LayerDrag} from '../layer-drag.svelte';
  import {tabStops} from '../ui-focus';
  import {ActionMenu, EmptyState, IconButton} from './ui';
  let {disabled=false,active=true}:{disabled?:boolean;active?:boolean}=$props();
  let root=$state<HTMLElement>(),body=$state<HTMLElement>(),list=$state<HTMLElement>();
  let query=$state(''),helpOpen=$state(false);
  let collapsedBySlide=$state<Record<string,string[]>>({});
  const foldScope=$derived(`${editor.deck?.id}:${editor.activeId}`);
  rememberPanelScroll(()=>active,()=>foldScope,()=>[body,list]);
  let currentRow=$state('');
  const filtering=$derived(Boolean(query.trim()));
  const collapsed=$derived(collapsedBySlide[foldScope]??[]);
  let selectionUnits=$derived(new Set(editor.slide?selectionRoots(editor.slide,editor.selected,editor.selectionScope):[]));
  function setCollapsed(ids:string[]) {
    collapsedBySlide={...collapsedBySlide,[foldScope]:ids};
  }
  function fold(id:string,value:boolean) {
    setCollapsed(value?[...new Set([...collapsed,id])]:collapsed.filter(item=>item!==id));
  }
  import {createContainerTree,selectionRoots} from '../core/container-tree';

  import {browseLayers,layerCaption,layerRangeSelection,renameLayerOperations,type LayerRow as Row} from '../core/layer-browser';
  let anchor='',typeahead='',typedAt=0;
  let renaming=$state<{id:string;deckId:string;slideId:string;revision:number;name:string}>(),renameError=$state('');
  function focusRow(id:string) {
    const control=list?.querySelector<HTMLElement>(`[data-layer-row="${CSS.escape(id)}"] :is(.layer-name,.layer-group-name)`);
    control?.focus({preventScroll:true});
    control?.closest('.layer-item')?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    return Boolean(control);
  }
  function focusSearch() {
    root?.querySelector<HTMLInputElement>('.layer-search')?.focus();
  }
  function setQuery(value:string) {
    if(value===query)return;
    drag.cancel();
    drag.message='';
    query=value;
    helpOpen=false;
    currentRow='';
    anchor='';
    if(list)list.scrollTop=0;
    typeahead='';
  }
  function clearSearch() {
    setQuery('');
    focusSearch();
    if(primary)void reveal(primary,false);
  }
  function searchKey(event:KeyboardEvent) {
    if(event.isComposing||event.keyCode===229||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    if(event.key==='Escape'&&query) {
      event.preventDefault();
      event.stopPropagation();
      clearSearch();
    }else if(event.key==='ArrowDown'||event.key==='ArrowUp'||event.key==='Enter'&&filtering) {
      const row=event.key==='ArrowUp'?layers.at(-1):layers[0];
      if(!row)return;
      event.preventDefault();
      event.stopPropagation();
      focusRow(row.id);
      if(event.key==='Enter'&&!event.repeat)chooseRow(row,event);
    }
  }
  function chooseRow(row:Row,event:MouseEvent|KeyboardEvent){
    if(drag.view||renaming)return;
    currentRow=row.id;
    if(event.shiftKey&&tree){const ids=layerRangeSelection(layers,anchor||row.id,row.id,tree);editor.selected=event.metaKey||event.ctrlKey?[...new Set([...editor.selected,...ids])]:ids;editor.selectedGroup='';editor.editingGroupId='';}
    else{editor.choose(row.id,event.metaKey||event.ctrlKey||editor.additiveSelection,Boolean(row.layer));anchor=row.id;}
  }
  async function rename(row:Row){
    if(disabled||drag.view||!editor.deck)return;
    if(row.layer?.locked||row.group&&tree?.stats.get(row.id)?.locked){
      renameError=row.group?'Unlock the group contents before renaming.':'Unlock this layer before renaming.';
      return;
    }
    renameError='';renaming={id:row.id,deckId:editor.deck.id,slideId:editor.activeId,revision:editor.deck.revision,name:row.name??row.layer!.name};
    await tick();const input=list?.querySelector<HTMLInputElement>('.layer-rename');input?.focus();input?.select();
  }
  async function finishRename(cancel=false,focus=false){
    const target=renaming;if(!target)return;
    if(!cancel&&!target.name.trim()){
      if(focus){renameError='Enter a layer name or press Escape to cancel.';return;}
      cancel=true;
    }
    renaming=undefined;renameError='';
    if(!cancel&&active&&editor.deck?.id===target.deckId&&editor.activeId===target.slideId&&tree){if(editor.deck.revision!==target.revision)renameError='The document changed. Rename the layer again.';else editor.commit(renameLayerOperations(target.slideId,target.id,target.name,tree),'','manual',target.revision);}
    await tick();
    if(focus&&editor.deck?.id===target.deckId&&editor.activeId===target.slideId&&!focusRow(target.id))focusSearch();
  }
  function renameKey(event:KeyboardEvent){if(event.isComposing||event.keyCode===229)return;event.stopPropagation();if(event.key==='Escape'||event.key==='Enter'){event.preventDefault();void finishRename(event.key==='Escape',true);}}
  function groupState(row:Row,property:'hidden'|'locked'){if(!tree||!editor.slide||disabled)return;const members=tree.descendants(row.id);if(property==='hidden'&&members.some(e=>e.locked))return;const value=property==='hidden'?members.some(e=>!e.hidden):!members.some(e=>e.locked);editor.commit(members.map(e=>({op:'update_element',slideId:editor.slide!.id,elementId:e.id,patch:{[property]:value}})));}
  $effect(()=>{const scope=foldScope;untrack(()=>{anchor='';typeahead='';currentRow='';renameError='';if(renaming&&`${renaming.deckId}:${renaming.slideId}`!==scope)renaming=undefined;});});
  const contentElements=$derived(editor.slide?.elements.filter(e=>!e.designPattern)??[]);
  let tree=$derived(editor.slide?createContainerTree({...editor.slide,elements:contentElements}):undefined);
  const layers=$derived(tree?browseLayers(tree,collapsed,query):[]);
  const primary=$derived([...selectionUnits].at(-1));
  const entry=$derived(layers.find(row=>row.id===currentRow)?.id
    ??layers.find(row=>row.id===primary)?.id??layers[0]?.id);
  const levelCount=$derived(tree?.groups.length??0);

  // Keep child controls on the active row available without requiring a Tab
  // through every action of every layer. Arrow keys move between row names.
  function menuStop(node:HTMLElement,enabled:boolean){
    const set=(value:boolean)=>{
      const trigger=node.querySelector('button');
      if(trigger)trigger.tabIndex=value?0:-1;
    };
    set(enabled);
    return {update:set};
  }
  function focusEntered(event:FocusEvent){
    const item=(event.target as HTMLElement).closest<HTMLElement>('[data-layer-row]');
    if(item)currentRow=item.dataset.layerRow??'';
    if(!renaming)renameError='';
  }
  function panelKey(event:KeyboardEvent){
    const target=event.target as HTMLElement;
    if(!root||event.defaultPrevented||event.isComposing||event.keyCode===229||drag.view||
      event.altKey||target.closest('[popover]')||renaming)return;
    if((event.ctrlKey||event.metaKey)&&!event.shiftKey&&event.key.toLowerCase()==='f'){
      event.preventDefault();event.stopPropagation();focusSearch();
      root.querySelector<HTMLInputElement>('.layer-search')?.select();
    }else if(event.key==='Tab'&&!event.metaKey&&!event.ctrlKey){
      const stops=tabStops(root),index=stops.indexOf(target);
      const next=index<0?undefined:stops[index+(event.shiftKey?-1:1)];
      if(next){event.preventDefault();event.stopPropagation();next.focus();}
    }
  }
  async function reveal(id:string,focus=true) {
    const scope=foldScope,chain=tree?.ancestors(id)??[];
    if(focus)setQuery('');
    if(chain.some(parent=>collapsed.includes(parent)))setCollapsed(collapsed.filter(parent=>!chain.includes(parent)));
    currentRow=id;
    await tick();
    if(!active||scope!==foldScope||!list?.isConnected||drag.view||filtering||renaming)return;
    if(focus)focusRow(id);
    list.querySelector<HTMLElement>(`[data-layer-row="${CSS.escape(id)}"]`)?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  }
  const drag=new LayerDrag({root:()=>root,list:()=>body&&getComputedStyle(body).overflowY==='auto'?body:list,rows:()=>layers,collapsed:()=>collapsed,fold,disabled:()=>!active||disabled||Boolean(renaming)});
  $effect(()=>{active;disabled;editor.sourceMode;editor.deck?.id;editor.deck?.revision;editor.activeId;untrack(()=>{if(!drag.view)drag.message='';drag.check();});});
  onDestroy(()=>drag.cancel(false));
  $effect(()=>{if(!active)untrack(()=>{drag.cancel(false);renaming=undefined;editor.hovered='';});});
  function dropClass(id:string){return drag.view?.drop?.target===id?drag.view.drop.position:undefined;}
  const dragging=$derived(Boolean(drag.view&&!drag.view.keyboard));
  const railEdge=$derived(dragging&&root?root.getBoundingClientRect().left:0);
  let ghostHeight=$state(40);
  // Follow a change of canvas selection, never a layout edit, a manual fold
  // or an unrelated rerender while the user is reading the list.
  let lastSelection='';
  $effect(()=>{
    const id=primary,key=foldScope+'|'+[...selectionUnits].join(',');
    if(!active||key===lastSelection)return;
    lastSelection=key;
    untrack(()=>{
      if(id&&!filtering&&!drag.view&&!renaming&&!list?.contains(document.activeElement))void reveal(id,false);
    });
  });
  async function navigate(event:KeyboardEvent) {
    if(drag.view||event.defaultPrevented||event.isComposing||event.keyCode===229||event.altKey||event.ctrlKey||event.metaKey)return;
    const target=event.target as HTMLElement;
    if(target instanceof HTMLInputElement||target.closest('[popover]'))return;
    if(event.key==='Escape'&&query){
      event.preventDefault();event.stopPropagation();clearSearch();return;
    }
    const row=target.closest<HTMLElement>('[data-layer-row]');if(!row)return;
    const index=layers.findIndex(v=>v.id===row.dataset.layerRow);if(index<0)return;
    const current=layers[index];let next=index;
    if(event.key==='F2'){event.preventDefault();event.stopPropagation();void rename(current);return;}
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
      if(target.matches('.layer-name,.layer-group-name')&&event.key.length===1&&event.key.trim()){
        event.preventDefault();event.stopPropagation();const now=Date.now(),letter=event.key.toLocaleLowerCase();typeahead=now-typedAt>700?letter:typeahead+letter;typedAt=now;const prefix=[...typeahead].every(c=>c===letter)?letter:typeahead;
        for(let i=1;i<=layers.length;i++){const at=(index+i)%layers.length,candidate=layers[at];if((candidate.name??candidate.layer?.name??'').toLocaleLowerCase().startsWith(prefix)){focusRow(candidate.id);break;}}
      }return;
    }
    if(filtering&&event.key==='ArrowRight'){
      event.preventDefault();event.stopPropagation();void reveal(current.id);return;
    }
    if(event.key==='ArrowRight'){
      if(!current.group)return;
      if(collapsed.includes(current.id))fold(current.id,false);else if(layers[index+1]?.depth>current.depth)next=index+1;
    }else if(event.key==='ArrowLeft'){
      if(filtering){event.preventDefault();event.stopPropagation();focusSearch();return;}
      else if(current.group&&!collapsed.includes(current.id))fold(current.id,true);
      else{for(let i=index-1;i>=0;i--)if(layers[i].depth<current.depth){next=i;break;}}
    }else if(event.key==='ArrowUp'&&index===0&&!event.shiftKey){
      event.preventDefault();event.stopPropagation();focusSearch();return;
    }else next=event.key==='Home'?0:event.key==='End'?layers.length-1:Math.max(0,Math.min(layers.length-1,index+(event.key==='ArrowDown'?1:-1)));
    event.preventDefault();event.stopPropagation();const id=layers[next]?.id;if(event.shiftKey&&tree&&['ArrowUp','ArrowDown','Home','End'].includes(event.key)){if(!anchor)anchor=current.id;editor.selected=layerRangeSelection(layers,anchor,id,tree);editor.selectedGroup='';editor.editingGroupId='';}await tick();
    if(id)focusRow(id);
  }
</script>
<svelte:window onblur={()=>drag.cancel()}/>
<svelte:document onvisibilitychange={()=>{if(document.hidden)drag.cancel();}}/>
<!-- Keyboard navigation complements the native controls inside the panel. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section bind:this={root} class="layer-browser" aria-label="Slide layers" onkeydown={panelKey} onfocusin={focusEntered} onfocusout={event=>drag.focusOut(event)}>
  {#if active}
    <div class="layer-browser-body" bind:this={body}>
      <div class="layer-browser-header" class:moving={Boolean(drag.view)}>
        <div class="layer-search-field">
          <Search size={16} aria-hidden="true"/>
          <input class="layer-search" type="search" aria-label="Search layers" placeholder="Search layers" aria-describedby="layer-search-help" disabled={Boolean(drag.view)} value={query} oninput={event=>setQuery(event.currentTarget.value)} onkeydown={searchKey}/>
          {#if query}<button class="layer-search-clear" aria-label="Clear layer search" onclick={clearSearch}><X size={14}/></button>{/if}
        </div>
        <span class="sr-only" id="layer-search-help">Down and Up browse layers. Enter selects the first result. Right shows a result in its group.</span>
        {#if primary}
          <IconButton size="sm" label="Reveal selected layer" title="Reveal selected layer" disabled={Boolean(drag.view)} onclick={()=>primary&&reveal(primary)}><LocateFixed size={16}/></IconButton>
        {/if}
        <ActionMenu label="Layer list actions" iconOnly disabled={Boolean(drag.view)} items={[
          {label:'Expand all groups',disabled:!levelCount||filtering,onselect:()=>setCollapsed([])},
          {label:'Collapse all groups',disabled:!levelCount||filtering,onselect:()=>setCollapsed(tree?.groups.map(g=>g.id)??[])},
          {label:'Layer shortcuts',icon:Keyboard,onselect:()=>{helpOpen=!helpOpen;if(list)list.scrollTop=0;}},
        ]}><Ellipsis size={16} aria-hidden="true"/></ActionMenu>
        <!-- Borrow the disabled search area. Inserting a row above the list
             would shift the destination underneath a stationary pointer. -->
        {#if drag.view}
          <div class="layer-root slide-drop" data-layer-root class:drop-inside={drag.view.drop?.target===null} class:drop-invalid={drag.view.drop?.target===null&&Boolean(drag.view.invalid)}>
            <PanelTop size={16} aria-hidden="true"/><span>Move to slide level</span>
          </div>
        {/if}
      </div>
      <div class="layer-list-context layer-results" hidden={!filtering}>
        <div class="layer-root">
          <span role="status">{countLabel(layers.length,'match','matches')}</span>
          {#if layers.length}<span class="result-hint">Enter to select</span>{/if}
        </div>
      </div>
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div bind:this={list} class="layer-list" onkeydown={navigate}>
        <div class="layer-help" hidden={!helpOpen}>
          <div><strong>Layer shortcuts</strong><IconButton label="Close layer shortcuts" size="sm" onclick={()=>{helpOpen=false;focusSearch();}}><X size={16}/></IconButton></div>
          <p id="layer-search-keys">Use Up and Down to browse. Right reveals a search result in the list. Press F2 or double-click to rename.</p>
          <p>Hold Shift for a range or ⌘ / Ctrl to toggle a layer.</p>
          <p id="layer-move-help">Drag the grip to reorder. Drop on a group to move inside, or at slide level to move out. Unlock layers before moving.</p>
          <p id="layer-move-keyboard-help">Focus a grip and press Space. Up and Down choose a position. Right moves in and Left moves out. Enter drops and Esc cancels.</p>
        </div>
        {#each layers as row (row.id)}
          {@const group=row.group}
          {@const layer=row.layer}
          {@const name=row.name??layer!.name}
          {@const stats=tree!.stats.get(row.id)}
          {@const locked=Boolean(layer?.locked||stats?.locked)}
          {@const hidden=layer?layer.hidden:!stats?.visible}
          {@const caption=layerCaption(row,query)}
          {@const kind=group?'group':'layer'}
          {@const stop=entry===row.id?0:-1}
          {@const chosen=selectionUnits.has(row.id)}
          {@const toggles=(property:'hidden'|'locked')=>layer?editor.commit([{op:'update_element',slideId:editor.slide!.id,elementId:layer.id,patch:{[property]:!layer[property]}}]):groupState(row,property)}
          <div class="layer-item" class:layer-row={!!layer} class:layer-group={!!group} data-layer-row={row.id} data-nested={row.depth>0} data-layer-drop={dropClass(row.id)}
            style:--layer-depth={row.depth} class:chosen class:previewed={editor.hovered===row.id} class:layer-hidden={hidden}
            class:layer-moving={drag.view?.ids.includes(row.id)} class:drop-invalid={dropClass(row.id)&&Boolean(drag.view?.invalid)}>
            {#if group&&!filtering}
              <button class="icon-btn small layer-fold" tabindex={stop} aria-disabled={Boolean(drag.view)}
                aria-label={(collapsed.includes(row.id)?'Expand':'Collapse')+' group: '+name} aria-expanded={!collapsed.includes(row.id)}
                onclick={()=>{if(!drag.view)fold(row.id,!collapsed.includes(row.id))}}>
                {#if collapsed.includes(row.id)}<ChevronRight size={14}/>{:else}<ChevronDown size={14}/>{/if}
              </button>
            {/if}
            <button class="layer-grip" tabindex={stop} disabled={disabled||Boolean(renaming)||locked}
              aria-label={'Move '+kind+': '+name} aria-describedby="layer-move-help layer-move-keyboard-help"
              aria-pressed={Boolean(drag.view?.ids.includes(row.id))} title={locked?'Unlock before moving':'Drag to move'}
              onpointerdown={event=>drag.pointerDown(event,row.id)} onpointermove={event=>drag.pointerMove(event)}
              onpointerup={event=>drag.pointerUp(event)} onpointercancel={event=>drag.pointerCancel(event)}
              onlostpointercapture={event=>drag.pointerCancel(event)} onkeydown={event=>drag.key(event,row.id)}
              onclick={event=>event.preventDefault()}><GripVertical size={14}/></button>
            {#if renaming?.id===row.id}
              <input class="layer-rename" aria-label="Rename layer" maxlength="200" bind:value={renaming.name} onkeydown={renameKey} onblur={()=>void finishRename()}/>
            {:else}
              <button class:layer-name={!!layer} class:layer-group-name={!!group} class="layer-title" tabindex={stop}
                aria-disabled={Boolean(drag.view)} aria-pressed={chosen} title={name+(caption?' · '+caption:'')}
                onpointerenter={event=>{if(event.pointerType!=='touch'&&!event.buttons&&!drag.view&&!isPointerGestureActive())editor.hovered=row.id;}}
                onpointerleave={event=>{if(editor.hovered===row.id&&!event.currentTarget.matches(':focus-visible'))editor.hovered='';}}
                onfocus={event=>{if(event.currentTarget.matches(':focus-visible')&&!isPointerGestureActive())editor.hovered=row.id;}}
                onblur={()=>{if(editor.hovered===row.id)editor.hovered='';}} onclick={event=>chooseRow(row,event)} ondblclick={()=>rename(row)}>
                <span class="sr-only">Select {kind}: </span>
                {#if layer?.type==='image'&&layer.src}<img class="layer-thumbnail" src={layer.src} alt="" loading="lazy" decoding="async"/>
                {:else if layer}{@const Icon=elementIcon(layer)}<Icon size={16}/>
                {:else if row.layout}{@const LayoutIcon=layoutIcons[tree!.layouts.get(row.id)!.direction]}<LayoutIcon size={16}/>
                {:else}<Group size={16}/>{/if}
                <span class="layer-label"><span>{name}</span>{#if caption}<small>{caption}</small>{/if}</span>
                {#if group}<small class="group-size">{row.count}</small>{/if}
                {#if hidden||locked}<span class="sr-only">{hidden?' Hidden':''}{locked?' Locked':''}</span>{/if}
              </button>
              {#if layer}
                <button class="icon-btn small layer-control" tabindex={stop} disabled={disabled||locked||Boolean(drag.view)} class:layer-state={hidden}
                  title={locked?'Unlock this layer to change visibility':undefined} aria-label={(hidden?'Show':'Hide')+' layer: '+name}
                  aria-pressed={hidden} onclick={()=>toggles('hidden')}>{#if hidden}<EyeOff size={16}/>{:else}<Eye size={16}/>{/if}</button>
                <button class="icon-btn small layer-control" tabindex={stop} disabled={disabled||Boolean(drag.view)} class:layer-state={locked}
                  aria-label={(locked?'Unlock':'Lock')+' layer: '+name} aria-pressed={locked} onclick={()=>toggles('locked')}>{#if locked}<Lock size={16}/>{:else}<Unlock size={16}/>{/if}</button>
              {:else if locked||hidden}
                <span class="group-state" aria-hidden="true">{#if locked}<Lock size={14}/>{:else}<EyeOff size={14}/>{/if}</span>
              {/if}
              <div class="layer-more" use:menuStop={stop===0}>
                <ActionMenu label={(group?'Group':'Layer')+' actions: '+name} iconOnly disabled={Boolean(drag.view)} items={[
                  ...(filtering?[{label:'Reveal in layers',icon:LocateFixed,shortcut:'→',onselect:()=>void reveal(row.id)}]:[]),
                  {label:'Rename '+kind,icon:Pencil,shortcut:'F2',disabled:disabled||locked,onselect:()=>void rename(row)},
                  {label:(hidden?'Show ':'Hide ')+kind,disabled:disabled||locked,icon:hidden?Eye:EyeOff,onselect:()=>toggles('hidden')},
                  {label:(locked?'Unlock ':'Lock ')+kind,disabled,icon:locked?Unlock:Lock,onselect:()=>toggles('locked')},
                ]}><Ellipsis size={16} aria-hidden="true"/></ActionMenu>
              </div>
            {/if}
          </div>
        {:else}
          <EmptyState density="compact" icon={filtering?Search:Layers} title={filtering?'No matching layers':'No objects yet'} description={filtering?'Try another name or clear your search.':'Add text, shapes, or resources from the canvas toolbar.'}>{#if filtering}<button class="text-btn ghost" onclick={clearSearch}>Clear search</button>{/if}</EmptyState>
        {/each}
      </div>
    </div>
    {#if renameError}<p class="layer-move-status" role="alert">{renameError}</p>{/if}
    <p class="layer-move-status" class:sr-only={dragging} role="status">{drag.message}</p>
  {/if}
</section>
{#if dragging}
  <div class="layer-drag-ghost" class:invalid={Boolean(drag.view?.invalid)} bind:offsetHeight={ghostHeight}
    style:left="{Math.max(12,Math.min(drag.x+12,railEdge-244))}px"
    style:top="{Math.max(12,Math.min(drag.y-ghostHeight/2,(root?.ownerDocument.defaultView?.innerHeight??0)-ghostHeight-12))}px"
    aria-hidden="true"><GripVertical size={16}/><span>{drag.message}</span></div>
{/if}
<style>
  .layer-browser{min-width:0;padding:0 4px 12px;gap:8px}
  .layer-browser-body{display:flex;flex:1;flex-direction:column;gap:8px;min-height:0;min-width:0}
  .layer-browser-header{position:relative;margin-inline:8px;display:flex;gap:4px;align-items:center;flex:none}
  .layer-browser-header.moving{visibility:hidden}
  .layer-root.slide-drop{position:absolute;inset:0;visibility:visible;justify-content:center;background:var(--field-surface);color:var(--text-primary)}
  .layer-search-field{display:flex;align-items:center;flex:1;min-width:0;gap:8px;border:1px solid var(--field-border);border-radius:var(--r-control);padding:0 8px;background:var(--field-surface)}
  .layer-search-field:focus-within{outline:2px solid var(--accent-line);outline-offset:-2px}
  .layer-search-field :global(svg){flex:none;color:var(--text-secondary)}
  .layer-search{margin:0;min-width:0;width:100%;flex:1;border:0;background:transparent;padding:8px 0}
  .layer-search:focus-visible{outline:0}
  .layer-search::-webkit-search-cancel-button{appearance:none}
  .layer-search-clear{display:grid;place-items:center;width:28px;min-height:28px;padding:0;flex:none;border-radius:var(--r-sm);margin-right:-4px}
  .layer-list-context{margin-inline:8px;flex:none}
  .layer-root{display:flex;align-items:center;gap:8px;min-width:0;min-height:24px;padding:0 4px;border-radius:var(--r-control);color:var(--text-secondary);font-size:var(--ui-meta);line-height:var(--ui-line-body);flex-wrap:wrap}
  .result-hint{margin-left:auto}
  .layer-list{flex:1;overscroll-behavior:contain;padding:2px 4px;margin:0;scroll-padding-block:4px}
  .layer-item{--indent:min(calc(var(--layer-depth)*12px),48px);position:relative;display:flex;align-items:center;gap:0;min-width:0;min-height:36px;border-radius:var(--r-control);padding:2px 2px 2px var(--indent);margin:0;scroll-margin-block:2px}
  .layer-group:not(:first-of-type){margin-top:4px}
  .layer-label{overflow:hidden}
  .layer-item[data-nested=true]:not([data-layer-drop])::after{content:'';position:absolute;left:calc(var(--indent) - 6px);inset-block:0;width:1px;background:var(--border-subtle);pointer-events:none}
  .layer-group.chosen{background:var(--state-selected)}
  .layer-group:is(:focus-within,.previewed):not(.chosen){background:var(--state-hover)}
  .layer-grip{flex:none;min-height:32px;padding:0;background:transparent;border:0;color:var(--text-secondary);cursor:grab;touch-action:none;user-select:none;border-radius:var(--r-control)}
  .layer-grip:active{cursor:grabbing}
  .layer-grip:disabled{cursor:default}
  .layer-grip:focus-visible{outline-offset:-2px}
  .layer-item .layer-title{display:flex;align-items:center;gap:6px;min-width:0;flex:1;text-align:left;padding:4px;min-height:32px;background:none;border:0;color:var(--text-primary);font-size:var(--ui-text);line-height:var(--ui-line-control)}
  .layer-hidden .layer-title{color:var(--text-secondary)}
  .layer-title :global(svg){flex:none;width:16px;height:16px;color:var(--text-secondary)}
  .layer-label{flex:1}
  .layer-title small{font-size:var(--ui-meta);color:var(--text-secondary);font-variant-numeric:tabular-nums}
  .layer-label>small{margin:0;line-height:var(--ui-line-body)}
  .layer-group-name .layer-label>span,.chosen .layer-label>span{font-weight:var(--ui-weight-medium)}
  .layer-item>.icon-btn,.layer-more :global(.ui-action-menu-trigger>button){flex:none;min-width:26px;width:26px;min-height:28px;height:28px;padding:0}
  .layer-item>.icon-btn.layer-fold{width:22px;min-width:22px;color:var(--text-secondary)}
  .layer-grip{width:22px}
  .layer-fold+.layer-grip{position:absolute;left:calc(var(--indent) + 22px);width:24px;z-index:1}
  .layer-item:is(:hover,:focus-within,.layer-moving) .layer-fold~.layer-title>:global(svg){visibility:hidden}
  .layer-fold~.layer-rename{margin-left:24px}
  .layer-more,.group-state{flex:none}
  .group-state{display:grid;place-items:center;width:24px;color:var(--text-secondary)}
  .layer-rename{flex:1;width:100%;min-width:0;font-size:var(--ui-label)}
  .layer-help{border-bottom:1px solid var(--border-subtle);padding:4px 4px 12px;margin-bottom:8px;font-size:var(--ui-label);line-height:var(--ui-line-reading)}
  .layer-help>div{display:flex;align-items:center;justify-content:space-between}
  .layer-help p{margin:8px 0 0;color:var(--text-secondary)}
  .layer-move-status:empty{display:none}
  .layer-move-status{flex:none;margin:0;padding:4px 8px;border-radius:var(--r-control);background:var(--surface-overlay);color:var(--text-secondary);font-size:var(--ui-meta);line-height:var(--ui-line-body);overflow-wrap:anywhere;max-height:33%;overflow:auto}
  .layer-move-status[role=alert]{color:var(--danger-text)}
  .layer-moving{opacity:.6}
  .layer-item .layer-label>small{display:block}
  .layer-move-status{margin-inline:8px}
  @media(hover:hover) and (pointer:fine){
    .layer-group:hover:not(.chosen){background:var(--state-hover)}
    .layer-item:not(:hover,:focus-within,.layer-moving) .layer-grip{opacity:0}
    /* Reserve the eye and lock columns so a title click cannot land on a newly revealed action. */
    .layer-item:not(:hover,:focus-within,:has(:popover-open)) .layer-control:not(.layer-state){visibility:hidden}
    .layer-item:not(:hover,:focus-within,:has(:popover-open)) .layer-more{opacity:0}
  }
  @media (max-width:1100px) and (hover:hover) and (pointer:fine){
    .layer-item:not(:hover,:focus-within,:has(:popover-open)) .layer-control:not(.layer-state){display:none}
  }
  @media (min-width:1101px) and (hover:hover) and (pointer:fine){
    .layer-item+.layer-item:not(.layer-group){margin-top:2px}
    .layer-title>.layer-thumbnail{width:20px;height:20px;margin-inline:-2px}
    .layer-grip:disabled{visibility:hidden}
    .layer-item .layer-fold+.layer-grip:disabled~.layer-title>:global(svg){visibility:visible}
  }
  @container layer-area (max-width:14rem){
    .result-hint,.group-size,.layer-item[data-nested=true]:not([data-layer-drop])::after{display:none}
    .layer-item>.layer-control:not(.layer-state){display:none}
  }
  @container layer-area (max-width:10rem){
    .layer-item>.layer-control,.group-state{display:none}
    .layer-item:not(.layer-group) .layer-title :global(svg),.layer-thumbnail{display:none}
    .layer-item{--indent:min(calc(var(--layer-depth)*12px),42px)}
    .layer-group:not(:has(.layer-fold)) .layer-title :global(svg){display:none}
    .layer-item:not(.layer-group) .layer-title{padding-left:16px}
    .layer-search-field>:global(svg){display:none}
  }
  @container layer-area (max-height:194px){
    .layer-list-context.layer-results{position:absolute;overflow:hidden;width:1px;height:1px;clip-path:inset(50%);white-space:nowrap}
    .layer-browser{padding-bottom:4px}
    .layer-browser-body{gap:4px}
  }
  @container layer-area (max-height:135px){
    .layer-browser-body{overflow:auto;overscroll-behavior:contain}
    .layer-list{flex:none;overflow:visible}
  }
  [data-layer-drop=before]::before,[data-layer-drop=after]::after{content:'';position:absolute;left:0;right:0;height:2px;background:var(--accent-line);border-radius:1px;pointer-events:none;z-index:1}[data-layer-drop=before]::before{top:-2px}[data-layer-drop=after]::after{bottom:-2px}
  .layer-browser [data-layer-drop=inside],.layer-root.drop-inside{outline:2px solid var(--accent-line);outline-offset:-2px;background:var(--state-selected)}.layer-browser .drop-invalid{outline-color:var(--warning-border)}.drop-invalid::before,.drop-invalid::after{background:var(--warning-border)}
  .layer-drag-ghost{position:fixed;z-index:1000;display:flex;gap:8px;align-items:center;width:232px;max-width:calc(100vw - 24px);min-height:36px;padding:8px 12px;pointer-events:none;border:1px solid var(--overlay-border);border-radius:var(--r-popover);background:var(--surface-overlay);box-shadow:var(--shadow-floating);font-size:var(--ui-label);line-height:var(--ui-line-body);overflow-wrap:anywhere}
  .layer-drag-ghost :global(svg){flex:none;color:var(--text-secondary)}
  .layer-drag-ghost.invalid{border-color:var(--warning-border)}
  @media(forced-colors:active){[data-layer-drop=before]::before,[data-layer-drop=after]::after{background:Highlight}.layer-browser [data-layer-drop=inside],.layer-root.drop-inside{outline-color:Highlight}.layer-moving{opacity:1}}
</style>
