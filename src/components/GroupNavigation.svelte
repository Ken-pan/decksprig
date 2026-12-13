<script lang="ts">
  import {editor} from '../core/editor.svelte';
  import {slideGroups,ancestorIds} from '../core/container-tree';
  import {focusCanvasSelection} from '../editor-focus';
  import {ActionMenu} from './ui';
  import {Check,ChevronRight,Ellipsis} from '@lucide/svelte';
  import {tick} from 'svelte';
  let pathElement=$state<HTMLDivElement>();
  let group=$derived(editor.slide&&slideGroups(editor.slide).find(g=>g.id===editor.editingGroup));
  let path=$derived(group&&editor.slide?[...ancestorIds(editor.slide,group.id)].reverse().map(id=>slideGroups(editor.slide!).find(g=>g.id===id)!).filter(Boolean):[]);
  let compact=$state(false);
  function fitPath(node:HTMLElement){
    const region=node.closest<HTMLElement>('.canvas-overlay-top')??node.parentElement!;
    let frame=0;
    const measure=()=>{
      frame=0;
      const em=parseFloat(getComputedStyle(node).fontSize);
      compact=region.clientWidth<Math.min(4,path.length+2)*11*em;
    };
    // Changing the breadcrumb changes its own width. Commit after observer delivery.
    const observer=new ResizeObserver(()=>{if(!frame)frame=requestAnimationFrame(measure);});
    observer.observe(region);observer.observe(node);
    return {destroy:()=>{cancelAnimationFrame(frame);observer.disconnect();}};
  }
  function revealPathButton(){
    const button=document.activeElement;
    if(!pathElement||!(button instanceof HTMLButtonElement)||!pathElement.contains(button))return false;
    const item=button.getBoundingClientRect(),viewport=pathElement.getBoundingClientRect();
    if(item.left<viewport.left)pathElement.scrollLeft+=item.left-viewport.left;
    else if(item.right>viewport.right)pathElement.scrollLeft+=item.right-viewport.right;
    return true;
  }
  $effect(()=>{
    group?.id;
    void tick().then(()=>{if(pathElement&&!revealPathButton())pathElement.scrollLeft=pathElement.scrollWidth;});
  });
  function leave(all=false){editor.exitGroup(all);void focusCanvasSelection();}
  function enter(id:string){editor.enterGroup(id);void focusCanvasSelection();}
</script>
{#if group}<nav use:fitPath class="group-edit-bar" aria-label="Group editing path">
  <button onclick={()=>leave(true)} aria-label="Slide · Exit all groups">Slide</button><ChevronRight size={14}/><div class="group-path" bind:this={pathElement} onfocusin={()=>void tick().then(revealPathButton)}>
  {#if path.length&&(compact||path.length>2)}
    <ActionMenu iconOnly label="Parent groups" items={path.map(ancestor=>({label:ancestor.name,onselect:()=>enter(ancestor.id)}))}><Ellipsis size={16}/></ActionMenu>
    <ChevronRight size={14}/>
  {:else}
  {#each path as ancestor(ancestor.id)}<button onclick={()=>enter(ancestor.id)} title={ancestor.name} aria-label={`Edit group: ${ancestor.name}`}>{ancestor.name}</button><ChevronRight size={14}/>{/each}
  {/if}
  <span title={group.name} aria-current="location">{group.name}</span></div>
  <button class="exit-group" aria-label="Done editing group" title="Done editing group · Esc" onclick={()=>leave()}><Check size={14}/><span>Done</span></button>
</nav>{/if}
<style>
  .group-edit-bar{position:absolute;top:12px;left:12px;z-index:45;display:flex;align-items:center;max-width:calc(100% - 24px);padding:0 4px;border:1px solid var(--border-default);border-radius:var(--r-popover);background:var(--surface-overlay);font-size:var(--ui-meta)}
  .group-path{min-width:0;display:flex;align-items:center;gap:4px;overflow-x:auto;scroll-padding-inline:4px;}
  button{background:none;border:0;min-height:32px;min-width:32px;max-width:112px;padding:0 8px;font:inherit;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:none}
  .group-path>button{display:block;text-align:start}
  button:focus-visible{outline-offset:-2px;border-radius:var(--r-item)}
  .group-path>span{min-width:40px;max-width:14em;padding:0 8px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--text-primary);font-weight:var(--ui-weight-medium);flex:0 1 auto}
  .group-path :global(svg){flex:none;color:var(--text-tertiary)}
  .group-edit-bar> :global(svg){flex:none;color:var(--text-tertiary)}
  .exit-group{display:flex;align-items:center;gap:6px;flex:none;border-left:1px solid var(--border-subtle);margin-left:4px}
  @media(forced-colors:active){.group-edit-bar,.exit-group{border-color:CanvasText}button:focus-visible{outline-color:Highlight}}
  @media(max-width:760px){.group-edit-bar{z-index:35}}
  @media(max-width:760px),(pointer:coarse){button{min-height:44px;min-width:44px}}
</style>
