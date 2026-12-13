<script lang="ts">
  import type {Slide} from '../core/model';
  import {selectionBounds,type Bounds} from '../core/interactions';
  import {editor} from '../core/editor.svelte';
  import {canvasContainerRegions} from '../core/canvas-pointer';
  import {createContainerTree} from '../core/container-tree';
  import {focusCanvasSelection} from '../editor-focus';
  let {mode,slide,page,selected,scale=1,frame=null,movement=null,onhover,onleave,onstart}:{mode:'hit'|'feedback';slide:Slide;page:{width:number;height:number};selected:string[];scale?:number;frame?:Bounds|null;movement?:{ids:string[];dx:number;dy:number}|null;onhover?:(event:PointerEvent,id:string)=>void;onleave?:(id:string)=>void;onstart?:(event:PointerEvent,id:string)=>void}=$props();
  const tree=$derived(createContainerTree(slide));
  const picked=$derived(new Set(selected));
  const movingIds=$derived(new Set(movement?.ids));
  const regions=$derived(mode==='hit'?canvasContainerRegions(slide,editor.editingGroup,selected,tree):[]);
  const frames=$derived.by(()=>{
    const ids=new Set(selected.filter(id=>id!==editor.selectedContainer&&tree.groupById.has(id)));
    if(editor.hovered&&tree.groupById.has(editor.hovered)&&editor.hovered!==editor.selectedContainer)ids.add(editor.hovered);
    if(editor.editingGroup&&editor.editingGroup!==editor.selectedContainer)ids.add(editor.editingGroup);
    return [...ids].flatMap(id=>{
      const plain=!tree.layouts.has(id),group=tree.groupById.get(id);
      const visible=tree.descendants(id).filter(e=>!e.hidden);
      if(!group||!visible.length)return [];
      const moving=movement&&visible.every(e=>movingIds.has(e.id));
      const box=tree.layouts.get(id)??selectionBounds(movement?visible.map(e=>movingIds.has(e.id)?{...e,x:e.x+movement!.dx,y:e.y+movement!.dy}:e):visible)!;
      return [{...box,x:box.x+(moving&&!plain?movement!.dx:0),y:box.y+(moving&&!plain?movement!.dy:0),id,name:tree.layouts.get(id)?.name??group.name}];
    });
  });
  // Labels are chrome: showing one must not enlarge the canvas scroll bounds.
  // CSS shifts by the label's actual width when there is less room on the right.
  function labelPosition(box:Bounds,below=false){
    const x=Math.max(0,Math.min(box.x,page.width));
    const y=below&&box.y+box.h+26/scale<=page.height?box.y+box.h+6/scale:box.y-24/scale;
    return {x,y:Math.max(0,Math.min(y,page.height-20/scale)),room:page.width-x,width:Math.min(240/scale,page.width)};
  }
  function enter(id:string){editor.enterGroup(id);void focusCanvasSelection();}
  function groupKey(event:KeyboardEvent,id:string){
    if(event.defaultPrevented||event.isComposing||event.keyCode===229||event.altKey||event.metaKey||event.ctrlKey||event.repeat)return;
    if(event.key!==' '&&(event.key!=='Enter'||event.shiftKey))return;
    event.preventDefault();
    event.stopPropagation();
    if(event.key==='Enter')enter(id);
    else editor.chooseGroup(id,event.shiftKey||editor.additiveSelection);
  }
</script>
{#if mode==='hit'}
  {#each regions as group(group.id)}
    <div class="canvas-container-hit" class:is-movable={!group.locked} style:left="{group.x}px" style:top="{group.y}px" style:width="{group.w}px" style:height="{group.h}px" data-container-id={group.id} role="button" tabindex={editor.selectedContainer===group.id?0:-1} aria-label={`Select group: ${group.name}`} aria-keyshortcuts="Space Enter" aria-pressed={picked.has(group.id)}
      onpointerenter={event=>onhover?.(event,group.id)} onpointermove={event=>onhover?.(event,group.id)} onpointerleave={()=>onleave?.(group.id)} onpointerdown={event=>onstart?.(event,group.id)}
      ondblclick={event=>{event.stopPropagation();enter(group.id);}} onkeydown={event=>groupKey(event,group.id)}></div>
  {/each}
{:else}
  {#each frames as box(box.id)}
    <div class="container-outline" class:scope-outline={box.id===editor.editingGroup&&!picked.has(box.id)&&editor.hovered!==box.id} class:hover-outline={!picked.has(box.id)&&box.id!==editor.editingGroup} style:left="{box.x}px" style:top="{box.y}px" style:width="{box.w}px" style:height="{box.h}px" style:border-width="{(picked.has(box.id)?1.5:1)/scale}px" data-container-chrome={box.id}>
    </div>
    {#if picked.has(box.id)||editor.hovered===box.id}{@const label=labelPosition(box,picked.has(box.id))}<button class="container-label" tabindex="-1" aria-label={`Select group: ${box.name}`} style:left="{label.x}px" style:top="{label.y}px" style:--label-room="{label.room}px" style:font-size="{12/scale}px" style:max-width="{label.width}px" style:padding="{2/scale}px {4/scale}px" onpointerenter={event=>onhover?.(event,box.id)} onpointerleave={()=>onleave?.(box.id)} onpointerdown={event=>onstart?.(event,box.id)} ondblclick={event=>{event.stopPropagation();enter(box.id);}}>{box.name}</button>{/if}
  {/each}
  {#if editor.selectedContainer&&frame}{@const label=labelPosition(frame,true)}<button class="container-label" tabindex="-1" aria-label="Enter selected group" title="Enter group · Double-click or Enter" style:left="{label.x}px" style:top="{label.y}px" style:--label-room="{label.room}px" style:font-size="{12/scale}px" style:max-width="{label.width}px" style:padding="{2/scale}px {4/scale}px" onclick={()=>enter(editor.selectedContainer)}>{tree.layouts.get(editor.selectedContainer)?.name??tree.groupById.get(editor.selectedContainer)?.name}</button>{/if}
{/if}
<style>
  .canvas-container-hit{position:absolute;cursor:default;touch-action:none;outline:none}
  .canvas-container-hit:focus-visible{--group-focus-width:calc(2px / var(--canvas-scale));outline:var(--group-focus-width) solid var(--canvas-selection);outline-offset:calc(-1 * var(--group-focus-width))}
  .canvas-container-hit.is-movable{cursor:grab}
  .container-outline{position:absolute;border:solid var(--canvas-selection);pointer-events:none}
  .scope-outline{border-style:dashed;opacity:.7}
  .hover-outline{border-color:color-mix(in srgb,var(--canvas-selection) 65%,transparent)}
  .container-label{position:absolute;display:block;text-align:start;left:0;transform:translateX(min(0px,calc(var(--label-room) - 100%)));line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--text-primary);font-family:var(--font-ui);border:0;background:var(--surface-overlay);border-radius:2px;pointer-events:auto;cursor:pointer}
</style>
