<script lang="ts">
  import DialogHeader from './ui/DialogHeader.svelte';
  import Notice from './ui/Notice.svelte';
  import { onMount, tick } from 'svelte';
  import { innerWidth } from 'svelte/reactivity/window';
  import {positionAlignmentPanel,revealAlignment,restoreAlignment} from '../alignment-viewport';
  import {uiDisclosure} from '../ui-motion';
  import '../selection-tools.css';
  import { AlignHorizontalJustifyStart,AlignHorizontalJustifyCenter,AlignHorizontalJustifyEnd,AlignVerticalJustifyStart,AlignVerticalJustifyCenter,AlignVerticalJustifyEnd,AlignHorizontalDistributeCenter,AlignVerticalDistributeCenter,ChevronDown } from '@lucide/svelte';
  import { editor } from '../core/editor.svelte';
  import PropertyChoice from './ui/PropertyChoice.svelte';
  import { objectAction } from '../editor-focus';
  import {alignElements,distributeElements,arrangementUnits,distributionGap,alignmentReference,type AlignmentDirection} from '../core/arrangement-operations';
  import {arrangementParent} from '../core/container-tree';
  import {layoutArrangement,layoutAlignment,layoutDistribution} from '../core/arrangement-layout';
  let {compact=false,hiddenTrigger=false,dense=false,quick=false}:{compact?:boolean;hiddenTrigger?:boolean;dense?:boolean;quick?:boolean}=$props();
  const id=$props.id();
  $effect(()=>{
    restoreAlignment(editor.pastContext[editor.past.length-1],editor.futureBeforeContext[editor.future.length-1]);
  });
  let trigger=$state<HTMLButtonElement>(),popup=$state<HTMLDivElement>(),open=$state(false),error=$state('');
  let optionsOpen=$state(false);
  const units=$derived(editor.deck&&editor.slide?arrangementUnits(editor.deck,editor.slide.id,editor.selected,editor.selectionScope):[]);
  const parent=$derived(editor.slide&&arrangementParent(editor.slide,editor.selected,editor.selectionScope));
  const inGroup=$derived(Boolean(editor.editingGroup&&parent));
  const flow=$derived(editor.slide&&layoutArrangement(editor.slide,editor.selected,editor.selectionScope));
  const reference=$derived(alignmentReference(editor.alignmentReference,units.length,inGroup));
  const desktop=$derived((innerWidth.current ?? 0)>1100);
  const references=$derived([...inGroup?[{value:'group',label:'Group',description:'Current group bounds'}]:[],{value:'selection',label:'Selection',disabled:units.length<2},{value:'content',label:dense||desktop?'Margins':'Content area (inside margins)',description:'Content area inside slide margins'},{value:'page',label:dense||desktop?'Slide':'Entire slide',description:'Entire slide'}]);
  const actions=[
    {id:'left',icon:AlignHorizontalJustifyStart,label:'Align left',caption:'Left'},
    {id:'center',icon:AlignHorizontalJustifyCenter,label:'Align horizontal centers',caption:'Center'},
    {id:'right',icon:AlignHorizontalJustifyEnd,label:'Align right',caption:'Right'},
    {id:'top',icon:AlignVerticalJustifyStart,label:'Align top',caption:'Top'},
    {id:'middle',icon:AlignVerticalJustifyCenter,label:'Align vertical centers',caption:'Middle'},
    {id:'bottom',icon:AlignVerticalJustifyEnd,label:'Align bottom',caption:'Bottom'}
  ] as const;
  const distributionHelp=id+'-distribution-help';
  const horizontalGap=$derived(distributionGap(units,'x')),verticalGap=$derived(distributionGap(units,'y'));
  const distributionHint=$derived.by(()=>{
    if(units.length<3&&editor.selection.some(e=>e.locked)){
      const needed=['three objects or groups','two more objects or groups','one more object or group'][units.length];
      return `Locked objects are excluded. Select or unlock ${needed} to distribute.`;
    }
    if(units.length<3)return desktop?'Select 3 or more objects to distribute.':'Select at least three objects or groups to distribute.';
    const horizontalBlocked=(horizontalGap??0)<0,verticalBlocked=(verticalGap??0)<0;
    if(horizontalBlocked&&verticalBlocked)return 'Move the outer objects farther apart before distributing.';
    if(horizontalBlocked)return desktop?'Increase horizontal spacing first.':'Move the outer objects farther apart to distribute horizontally.';
    if(verticalBlocked)return desktop?'Increase vertical spacing first.':'Move the outer objects farther apart to distribute vertically.';
    return '';
  });
  const distributions=[{axis:'x',label:'Distribute horizontally',icon:AlignHorizontalDistributeCenter},{axis:'y',label:'Distribute vertically',icon:AlignVerticalDistributeCenter}] as const;
  const panelHint=$derived.by(()=>{
    const notes=[];
    if(units.length>=3&&editor.selection.some(e=>e.locked))notes.push('Locked objects are excluded.');
    if(!distributionHint&&units.some(unit=>unit.elements.length>1))notes.push('Groups move as one.');
    notes.push(distributionHint||'The outer objects stay in place.');
    return notes.join(' ');
  });
  let externalAnchor:DOMRect|undefined,externalOrigin:HTMLElement|undefined;
  export function openAt(rect:DOMRect){externalAnchor=rect;externalOrigin=document.activeElement instanceof HTMLElement?document.activeElement:undefined;popup?.showPopover();}
  function close(){popup?.hidePopover();restoreFocus(externalOrigin,trigger);externalAnchor=undefined;externalOrigin=undefined;}
  function position(){
    if(!open||!popup||!trigger)return;
    const anchor=externalOrigin?.isConnected?externalOrigin.getBoundingClientRect():externalAnchor??trigger.getBoundingClientRect();
    positionAlignmentPanel(popup,anchor);
  }
  function beforeToggle(event:ToggleEvent){
    open=event.newState==='open';
    if(!open||!popup)return;
    const display=popup.style.display;
    popup.style.display='flex';
    popup.querySelector('.selection-format-body')?.scrollTo(0,0);
    position();
    popup.style.display=display;
  }
  async function toggled(event:ToggleEvent){open=event.newState==='open';if(open){error='';await tick();if(!popup?.matches(':popover-open'))return;position();(matchMedia('(pointer:coarse)').matches?popup:popup.querySelector<HTMLElement>('select,[role="radio"][tabindex="0"]')??popup)?.focus({preventScroll:true});}}
  onMount(()=>{let frame=0;const schedule=(event?:Event)=>{if(event?.target instanceof Node&&popup?.contains(event.target))return;cancelAnimationFrame(frame);frame=requestAnimationFrame(position);};const observer=new ResizeObserver(()=>schedule());if(popup)observer.observe(popup);window.addEventListener('resize',schedule);window.addEventListener('scroll',schedule,true);window.visualViewport?.addEventListener('resize',schedule);window.visualViewport?.addEventListener('scroll',schedule);return()=>{observer.disconnect();cancelAnimationFrame(frame);window.removeEventListener('resize',schedule);window.removeEventListener('scroll',schedule,true);window.visualViewport?.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('scroll',schedule);};});
  async function apply(direction:AlignmentDirection|'x'|'y',event:MouseEvent){
    if(!editor.deck||!editor.slide)return;
    error='';
    try{
      const deck=editor.operationDocument(),slideId=editor.slide.id;
      const ops=direction==='x'||direction==='y'
        ?distributeElements(deck,slideId,editor.selected,direction,editor.selectionScope)
        :alignElements(deck,slideId,editor.selected,direction,reference,editor.selectionScope);
      if(compact)close();
      await objectAction(()=>editor.commit(ops),event);
      if(ops.length&&editor.deck?.id===deck.id&&editor.deck.revision===deck.revision+1&&editor.slide?.id===slideId)
        revealAlignment(ops.flatMap(op=>op.op==='update_element'?[op.elementId]:[]),editor.pastContext.at(-1));
    }catch(e:any){error=e.message;}
  }
  function key(event:KeyboardEvent){
    if(event.isComposing||event.keyCode===229)return;
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();return;}
    if(event.altKey||event.metaKey||event.ctrlKey||event.shiftKey||!event.key.startsWith('Arrow'))return;
    const current=event.target;
    if(!popup||!(current instanceof HTMLButtonElement)||!current.closest('.alignment-buttons,.distribution-buttons'))return;
    event.preventDefault();
    event.stopPropagation();
    // Move between the rendered rows, including a distribution row with a disabled axis.
    const rect=current.getBoundingClientRect();
    const across=event.key==='ArrowLeft'||event.key==='ArrowRight';
    const sign=event.key==='ArrowLeft'||event.key==='ArrowUp'?-1:1;
    let nearest:HTMLButtonElement|undefined,distance=Infinity;
    for(const item of popup.querySelectorAll<HTMLButtonElement>('.alignment-buttons button:enabled,.distribution-buttons button:enabled')){
      const box=item.getBoundingClientRect();
      const dx=box.left+box.width/2-rect.left-rect.width/2,dy=box.top+box.height/2-rect.top-rect.height/2;
      if(across?Math.abs(dy)>1||dx*sign<=0:dy*sign<=0)continue;
      const score=across?Math.abs(dx):Math.abs(dy)*popup.offsetWidth+Math.abs(dx);
      if(score<distance){nearest=item;distance=score;}
    }
    nearest?.focus();
  }
  import {popoverFocus,restoreFocus} from '../ui-focus';
</script>
{#snippet referenceControls()}
  {#if flow}<p class="alignment-note">Auto layout · {flow.layout.name}</p>{#if !flow.complete}<p class="alignment-note">Members share alignment and spacing.</p><button class="text-btn" onclick={()=>{editor.enterGroup(flow.layout.id);editor.selectAll();}}>Select all members</button>{/if}
  {:else if quick}<label class="alignment-reference quick-reference"><span>Align to</span><select class="ui-property-input" aria-label="Align to" value={reference} onchange={event=>editor.alignmentReference=event.currentTarget.value as typeof reference}>{#each references as option}<option value={option.value} disabled={option.disabled}>{option.label}</option>{/each}</select></label>
  {:else if dense || desktop}<div class="alignment-reference">{#if !compact}<span>Align to</span>{/if}<PropertyChoice label="Align to" options={references} value={reference} onchange={value=>editor.alignmentReference=value as typeof reference}/></div>{:else}<label class="field-label alignment-reference">Align to<select aria-label="Align to" value={reference} onchange={event=>editor.alignmentReference=event.currentTarget.value as typeof reference}>{#each references as option}<option value={option.value} disabled={option.disabled}>{option.label}</option>{/each}</select></label>{/if}
{/snippet}
{#snippet alignmentButtons()}
  <div class="alignment-buttons" role="group" aria-label="Align objects">
    {#each actions as action}
      {@const state=flow&&layoutAlignment(flow,action.id)}
      <button class={compact?'text-btn':'icon-btn'} disabled={!units.length||Boolean(state?.reason)}
        aria-label={compact&&action.id==='middle'?'Align middle (vertical centers)':action.label}
        title={state?.reason??(compact?undefined:action.label)}
        aria-pressed={flow&&state?.patch?Object.entries(state.patch).every(([key,value])=>flow.layout[key as keyof typeof flow.layout]===value):undefined}
        onclick={event=>apply(action.id,event)}>
        <action.icon size={16}/>{#if compact}{action.caption}{/if}
      </button>
    {/each}
  </div>
{/snippet}
{#snippet distributionControls()}
  {#if !desktop || flow || units.length>=3 || editor.selection.some(e=>e.locked)}
  {#if compact || desktop}<span class="distribution-title">Distribute</span>{/if}
  <div class="distribution-buttons" role="group" aria-label="Distribute objects" aria-describedby={!flow&&distributionHint?distributionHelp:undefined}>{#each distributions as action}{@const gap=action.axis==='x'?horizontalGap:verticalGap}{@const state=flow&&layoutDistribution(flow,action.axis)}<button class="text-btn" aria-label={action.label} title={flow?state?.reason??action.label:gap===null?distributionHint:gap<0?'Move the outer objects farther apart first':action.label} disabled={flow?Boolean(state?.reason):gap===null||gap<0} aria-pressed={flow&&!state?.reason?flow.layout.justify==='space-between':undefined} onclick={event=>apply(action.axis,event)}><action.icon size={16}/>{action.axis==='x'?'Horizontal':'Vertical'}</button>{/each}</div>
  {/if}
  {#if flow&&flow.complete}<p class="alignment-note">{flow.locked?'Unlock all members to change this layout.':flow.layout.direction==='grid'?'Grid spacing follows column and row gaps.':(flow.layout.direction==='horizontal'?flow.layout.widthMode:flow.layout.heightMode)==='hug'?'Hug follows contents with equal gaps. Use Fixed to spread members.':'Alignment and distribution update the shared layout.'}</p>
  {:else if !flow&&compact}<p class="alignment-note" id={distributionHelp}>{panelHint}</p>
  {:else if !flow&&distributionHint}<p class="alignment-note" id={distributionHelp}>{distributionHint}</p>
  {:else if !flow}{#if dense&&!quick}<details class="alignment-help"><summary>Alignment tips</summary><p class="alignment-note">Groups keep their internal spacing. Distribution keeps the outer objects in place. Locked and hidden objects are excluded.</p></details>{:else}<p class="alignment-note">Groups keep their internal spacing. Distribution keeps the outer objects in place. Locked and hidden objects are excluded.</p>{/if}{/if}
{/snippet}
{#snippet content()}
  {@render referenceControls()}
  {@render alignmentButtons()}
  {#if quick}
    {#if !desktop || flow || units.length>=2}<details class="alignment-options" bind:open={optionsOpen} use:uiDisclosure={next=>optionsOpen=next}><summary><span>Alignment options</span><ChevronDown size={14}/></summary><div>{@render distributionControls()}</div></details>{/if}
  {:else}{@render distributionControls()}{/if}
  {#if error}<Notice tone="error" title="Alignment could not finish" message={error}/>{/if}
{/snippet}
{#if compact}
  <button bind:this={trigger} style:display={hiddenTrigger?'none':undefined} class="text-btn" aria-label="Object alignment and distribution" title="Align and distribute" aria-haspopup="dialog" aria-controls={id} aria-expanded={open} popovertarget={id} disabled={!units.length}><AlignHorizontalJustifyCenter size={16}/>Align</button>
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div bind:this={popup} {id} use:popoverFocus={{close:()=>popup?.hidePopover(), origin:()=>externalOrigin??trigger}} popover="auto" inert={!open} class="alignment-popover selection-tools-popover ui-property-surface canvas-controls-popover" role="dialog" tabindex="-1" aria-label="Object alignment and distribution" onbeforetoggle={beforeToggle} ontoggle={toggled} onkeydown={key}>
    <DialogHeader compact title={desktop && !flow?'Align to':'Alignment'} closeLabel="Close alignment settings" onclose={close} />
    <div class="selection-format-body">{@render content()}</div>
  </div>
{:else}<div class="alignment-inline">{@render content()}</div>{/if}
<style>
  .alignment-reference{margin:0 0 8px;font-size:var(--ui-meta);gap:4px}.alignment-buttons{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px}.alignment-buttons button{width:100%;height:36px}
  .quick-reference{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:8px}.quick-reference select{width:100%;min-width:0}
  .alignment-options>summary{display:flex;align-items:center;gap:8px;min-height:32px;cursor:pointer;list-style:none;color:var(--text-secondary);font-size:var(--ui-meta)}.alignment-options>summary::-webkit-details-marker{display:none}.alignment-options>summary>span{flex:1;min-width:0}.alignment-options>summary :global(svg){flex:none}.alignment-options[open]>summary :global(svg){rotate:180deg}.alignment-options>summary:focus-visible{outline:2px solid var(--accent-line);outline-offset:0;border-radius:var(--r-sm)}
  .alignment-help summary{padding-block:8px;cursor:pointer;font-size:var(--ui-meta);color:var(--text-secondary)}
  .distribution-buttons{display:grid;grid-template-columns:repeat(auto-fit,minmax(8em,1fr));gap:4px;margin-top:6px}.distribution-buttons button{font-size:var(--ui-label);border:1px solid var(--border-default);padding:0 6px;min-height:32px}
  .alignment-note{margin-top:8px;color:var(--text-secondary);font-size:var(--ui-label);line-height:var(--ui-line-body)}
  .alignment-popover{width:min(max(284px,16rem),calc(100vw - 24px));flex-direction:column;overflow:hidden}
  .alignment-popover,.alignment-popover .selection-format-body{scrollbar-gutter:auto}
  .alignment-popover .alignment-buttons{grid-template-columns:repeat(3,minmax(0,1fr))}
  .alignment-popover .alignment-buttons button{justify-content:flex-start;gap:4px;font-size:var(--ui-label);padding-inline:8px;height:auto;min-height:36px}
  .alignment-popover .distribution-title{font-size:var(--ui-label);color:var(--text-secondary);margin-top:4px}
  .alignment-popover .distribution-buttons{margin-top:0;gap:8px}
  .alignment-popover .distribution-buttons button{min-height:36px}
  .alignment-popover .alignment-reference,.alignment-popover .alignment-note{margin:0}
  @media(min-width:1101px) and (hover:hover) and (pointer:fine) {
    /* Group horizontal and vertical commands without a dividing rule. */
    .alignment-inline .alignment-buttons {grid-template-columns:repeat(3,minmax(0,1fr)) 8px repeat(3,minmax(0,1fr))}
    .alignment-inline .alignment-buttons button:nth-child(4) {grid-column:5}
    .alignment-inline .quick-reference {margin-bottom:4px}
    .alignment-inline .alignment-reference:not(.quick-reference) {display:grid;gap:4px}
    .alignment-reference > span,.alignment-inline .distribution-title {color:var(--text-secondary);font-size:var(--ui-meta);line-height:var(--ui-line-body)}
    .alignment-inline .distribution-title {display:block;margin-top:12px}
    .alignment-inline .distribution-buttons {margin-top:4px;gap:8px}
    .distribution-buttons button {border:0;min-height:36px;background:var(--field-surface)}
    .distribution-buttons button:enabled:hover {background:var(--field-surface-hover)}
    .distribution-buttons button:enabled:active {background:var(--state-active)}
    .alignment-inline .alignment-note {font-size:var(--ui-meta)}
    .alignment-popover > :global(header) {border-bottom:0;padding-bottom:0}
    .alignment-popover .selection-format-body {padding-top:4px}
    .alignment-popover .alignment-reference {margin:0}
    .alignment-popover .alignment-reference :global(button) {padding-inline:6px}
    .alignment-popover .alignment-buttons button {gap:6px;padding-inline:6px}
    .alignment-popover .selection-format-body {scroll-padding-block:12px}
  }
  @media(max-width:760px),(pointer:coarse){.alignment-buttons{grid-template-columns:repeat(3,minmax(0,1fr))}.alignment-buttons button,.distribution-buttons button,.alignment-options>summary{min-height:44px}}
</style>
