<script lang="ts">
  import NumberField from './ui/NumberField.svelte';
  import Notice from './ui/Notice.svelte';
  import {Button} from './ui';
  import {popoverFocus,restoreFocus} from '../ui-focus';
  import {onMount,tick} from 'svelte';
  import {ChevronRight,Ruler,X,Link,Unlink} from '@lucide/svelte';
  import {editor} from '../core/editor.svelte';
  import {pageLayout,pageLayoutOperations} from '../core/page-layout';
  import type {PageLayout} from '../core/model';
  import {SNAP_INCREMENT} from '../core/numeric-increment';
  import {positionFloating} from '../ui-viewport';
  import {uiDisclosure} from '../ui-motion';

  let {disabled=false}:{disabled?:boolean}=$props();
  const id=$props.id();
  type Section='margins'|'columns'|'all';
  const marginFields=[['top','Top'],['right','Right'],['bottom','Bottom'],['left','Left']] as const;
  const presets=[[.04,'Compact'],[.08,'Standard'],[.12,'Spacious']] as const;
  let trigger=$state<HTMLButtonElement>(),popup=$state<HTMLDivElement>(),body=$state<HTMLDivElement>();
  let open=$state(false),linked=$state(true),error=$state<{section:Section;message:string}|null>(null);
  let failure=$state<HTMLDivElement>();
  const layout=$derived(editor.deck&&editor.slide?pageLayout(editor.deck,editor.slide):null);

  function position(){
    if(!popup||!trigger||!body||!open)return;
    const preferredHeight=body.scrollHeight+popup.offsetHeight-body.offsetHeight;
    positionFloating(popup,trigger.getBoundingClientRect(),{preferredHeight,minHeight:240});
  }

  function reposition(event:Event){
    if(event.target instanceof Node&&popup?.contains(event.target))return;
    position();
  }

  async function toggled(event:ToggleEvent){
    open=event.newState==='open';
    if(!open)return;
    error=null;
    const margins=layout?.margins;
    linked=Boolean(margins&&Object.values(margins).every(value=>value===margins.top));
    await tick();
    if(!popup?.matches(':popover-open'))return;
    if(body)body.scrollTop=0;
    position();
    const target=matchMedia('(pointer:coarse)').matches?popup:popup.querySelector<HTMLInputElement>('input[type=number]')??popup;
    target.focus({preventScroll:true});
  }

  function close(){popup?.hidePopover();restoreFocus(trigger);}

  function commit(next:PageLayout,section:Section){
    const deck=editor.deck,slide=editor.slide;
    if(!deck||!slide)return false;
    error=null;
    try{
      const operations=pageLayoutOperations(editor.operationDocument(),slide.id,next,section==='all');
      editor.commit(operations);
      if(operations.length&&editor.deck?.revision===deck.revision)throw new Error(editor.error||'Try applying the layout again.');
      return true;
    }catch(reason){
      error={section,message:reason instanceof Error?reason.message:'Check the layout values and try again.'};
      void tick().then(()=>failure?.scrollIntoView({block:'nearest',behavior:'instant'}));
      return false;
    }
  }

  function numericValue(value:number,key:keyof PageLayout['margins']|'columns'|'gutter'){
    if(!layout)return false;
    const next=structuredClone($state.snapshot(layout));
    if(key==='columns'||key==='gutter'){
      next[key]=value;
      return commit(next,'columns');
    }
    if(linked)next.margins={top:value,right:value,bottom:value,left:value};
    else next.margins[key]=value;
    return commit(next,'margins');
  }

  function preset(fraction:number){
    if(!layout||!editor.deck)return;
    const value=Math.round(Math.min(editor.deck.width,editor.deck.height)*fraction/SNAP_INCREMENT)*SNAP_INCREMENT;
    linked=true;
    commit({...layout,margins:{top:value,right:value,bottom:value,left:value}},'margins');
  }

  function savePreferences(){
    try{localStorage.setItem('deck-studio-layout-view',JSON.stringify({guides:editor.layoutGuides,snapping:editor.snapping,increment:editor.snapToIncrement}));}
    catch{/* view preferences are optional */}
  }

  function key(event:KeyboardEvent){
    if(event.key==='Escape'&&!event.defaultPrevented&&!event.isComposing&&event.keyCode!==229){
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  }

  $effect(()=>{const slideId=editor.slide?.id;if(open){error=null;if(!slideId)close();}});
  onMount(()=>{
    try{
      const stored=JSON.parse(localStorage.getItem('deck-studio-layout-view')??'{}');
      if(typeof stored.guides==='boolean')editor.layoutGuides=stored.guides;
      if(typeof stored.snapping==='boolean')editor.snapping=stored.snapping;
      if(typeof stored.increment==='boolean')editor.snapToIncrement=stored.increment;
    }catch{/* defaults */}
    const observer=new ResizeObserver(position);
    if(popup)observer.observe(popup);
    window.addEventListener('resize',position);
    window.addEventListener('scroll',reposition,true);
    window.visualViewport?.addEventListener('resize',position);
    window.visualViewport?.addEventListener('scroll',position);
    return()=>{
      observer.disconnect();
      window.removeEventListener('resize',position);
      window.removeEventListener('scroll',reposition,true);
      window.visualViewport?.removeEventListener('resize',position);
      window.visualViewport?.removeEventListener('scroll',position);
    };
  });
</script>

<button bind:this={trigger} class="text-btn page-layout-trigger" aria-label="Slide layout settings · Margins and columns" title="Slide layout · Margins and columns" aria-haspopup="dialog" aria-controls={id} aria-expanded={open} popovertarget={id} disabled={disabled||!editor.slide}><Ruler size={16}/><span>Margins and columns</span><ChevronRight size={14}/></button>

{#snippet validation(section:Section)}
  {#if error?.section===section}
    <div class="layout-error" bind:this={failure}>
      <Notice tone="error" title="Layout could not update" message={error.message}/>
    </div>
  {/if}
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div bind:this={popup} {id} use:popoverFocus={{close:()=>popup?.hidePopover(),origin:()=>trigger}} popover="auto" inert={!open}
  class="page-layout-popover canvas-controls-popover" role="dialog" tabindex="-1" aria-label="Slide layout settings"
  ontoggle={toggled} onbeforetoggle={event=>open=event.newState==='open'} onkeydown={key}>
  <header>
    <strong>Slide layout</strong>
    <Button kind="icon" aria-label="Close layout settings" onclick={close}><X size={16}/></Button>
  </header>
  {#if layout}
    <div class="layout-settings-body" bind:this={body}>
      <section class="layout-section" aria-labelledby={id+'-margins'}>
        <div class="setting-heading">
          <h3 id={id+'-margins'}>Slide margins</h3>
          <Button kind="icon" aria-label="Link all margins" title={linked?'Margins linked · Select to adjust individually':'Margins independent · Select to link'} aria-pressed={linked} onclick={()=>linked=!linked}>
            {#if linked}<Link size={16}/>{:else}<Unlink size={16}/>{/if}
          </Button>
        </div>
        <div class="margin-fields">
          {#each marginFields as [key,label] (key)}
            <NumberField label={`Slide ${label.toLowerCase()} margin`} prefix={label} preset="spacing" unit="px" min={0}
              max={editor.deck?Math.min(editor.deck.width,editor.deck.height)/2:2000} step="any" increment={4}
              value={layout.margins[key]} onchange={value=>numericValue(value,key)}/>
          {/each}
        </div>
        {@render validation('margins')}
        <div class="margin-presets" role="group" aria-label="Margin presets">
          {#each presets as [fraction,label] (label)}<Button variant="secondary" onclick={()=>preset(fraction)}>{label}</Button>{/each}
        </div>
      </section>
      <section class="layout-section" aria-labelledby={id+'-columns'}>
        <h3 id={id+'-columns'}>Column grid</h3>
        <div class="grid-fields">
          <select class="ui-property-input" aria-label="Slide columns" value={layout.columns} onchange={event=>{if(!numericValue(Number(event.currentTarget.value),'columns'))event.currentTarget.value=String(layout.columns);}}>
            {#each Array.from({length:12},(_,i)=>i+1) as columns (columns)}
              <option value={columns}>{columns===1?'Single column':`${columns} columns`}</option>
            {/each}
          </select>
          <NumberField label="Slide column gap" prefix="Gap" preset="spacing" unit="px" min={0} step="any" increment={4}
            disabled={layout.columns===1} value={layout.gutter} onchange={value=>numericValue(value,'gutter')}/>
        </div>
        {@render validation('columns')}
      </section>
      <section class="layout-section" aria-labelledby={id+'-guides'}>
        <h3 id={id+'-guides'}>Guides and snapping</h3>
        <label class="ui-property-check"><input type="checkbox" checked={editor.layoutGuides} onchange={event=>{editor.layoutGuides=event.currentTarget.checked;savePreferences();}}/><span>Show margins and column guides</span></label>
        <label class="ui-property-check"><input type="checkbox" checked={editor.snapping} onchange={event=>{editor.snapping=event.currentTarget.checked;savePreferences();}}/><span>Snap while dragging</span></label>
        <label class="ui-property-check"><input type="checkbox" checked={editor.snapToIncrement} disabled={!editor.snapping} onchange={event=>{editor.snapToIncrement=event.currentTarget.checked;savePreferences();}}/><span>Snap to 4 px increments</span></label>
        <details use:uiDisclosure>
          <summary>Guide and snapping tips</summary>
          <p class="hint">Hold Alt to drag freely. Shift and arrow keys step fields by 4. Guides are hidden in presentations and exports.</p>
        </details>
      </section>
      {@render validation('all')}
    </div>
    <footer>
      <Button variant="secondary" onclick={()=>commit(structuredClone($state.snapshot(layout!)),'all')}>Apply to all slides</Button>
    </footer>
  {/if}
</div>

<style>
  .page-layout-trigger > span{flex:1}
  .page-layout-popover{width:min(304px,calc(100vw - 24px));overflow:hidden}
  .page-layout-popover:popover-open{display:flex;flex-direction:column}
  header,footer{flex:none;background:var(--surface-overlay);display:flex;align-items:center;padding:8px 12px}
  header{justify-content:space-between;border-bottom:1px solid var(--border-subtle)}
  header strong{font-size:var(--ui-body);font-weight:var(--ui-weight-semibold)}
  footer{border-top:1px solid var(--border-subtle);justify-content:flex-end}
  .layout-settings-body{min-height:0;overflow:auto;overscroll-behavior:contain;scroll-padding-block:12px;--property-control-height:36px;padding:12px;display:flex;flex-direction:column;gap:16px}
  .layout-section{display:grid;gap:8px;min-width:0}
  .layout-section h3{margin:0;font-size:var(--ui-label);color:var(--text-secondary);font-weight:var(--ui-weight-medium)}
  .setting-heading{display:flex;align-items:center;justify-content:space-between}
  .margin-fields,.grid-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  .grid-fields{align-items:start}
  .grid-fields select{width:100%;min-width:0;height:max(var(--property-control-height),calc(1lh + 16px))}
  .margin-presets{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
  .layout-section :global(.ui-button){min-width:0}
  .layout-error{scroll-margin-block:8px}
  details .hint{margin:8px 0 0}
  details summary{cursor:pointer;min-height:32px;font-size:var(--ui-label);line-height:var(--ui-line-reading);padding-block:6px}
  @media(max-width:760px){
    .layout-settings-body{--property-control-height:44px}
    .page-layout-trigger,.margin-presets :global(button),footer :global(button){min-height:44px}
  }
  @media(forced-colors:active){header,footer{border-color:CanvasText}}
</style>
