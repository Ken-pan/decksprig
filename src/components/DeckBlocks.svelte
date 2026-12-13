<script lang="ts">
  import NumberField from './ui/NumberField.svelte';
  import { onMount, untrack, tick } from 'svelte';
  import { ArrowLeft, Plus, Trash2, ArrowUp, ArrowDown, Copy } from '@lucide/svelte';
  import { editor } from '../core/editor.svelte';
  import { BLOCK_CATEGORIES, blockSpec, blockLayouts, blockLayoutLabel, blockFingerprint, blockErrorMessage, currentBlockOptions, updateDeckBlock, createDeckBlock, defaultBlockOptions, searchDeckBlocks, type BlockId, type BlockCategory, type BlockOptions, type DeckBlock } from '../core/deck-blocks';
  import {descendants,groupBox} from '../core/container-tree';
  import {deckDesignSystem} from '../core/deck-design-system';
  import {adaptSlideColors} from '../core/slide-colors';
  import {blockPresets,applyBlockPreset,parseBlockItems,moveBlockItem,duplicateBlockItem,removeBlockItem,blockParentCandidates} from '../core/deck-block-presets';
  import Notice from './ui/Notice.svelte';
  import Dialog from './Dialog.svelte';
  import DeckBlockPreview from './DeckBlockPreview.svelte';
  import {loadLibraryTypography} from '../core/font-loading';
  import {Button, DialogFooter, EmptyState, SearchField} from './ui';
  let {onclose, onplace, initialId, targetGroupId}: {onclose: () => void; onplace?: (block: DeckBlock, origin: {deckId:string;slideId:string;revision:number}) => void; initialId?: BlockId; targetGroupId?:string} = $props();
  const origin={deckId:editor.deck!.id,slideId:editor.slide!.id,revision:editor.deck!.revision};
  const page=editor.deck!,slide=editor.slide!;
  const target=untrack(()=>slide.groups?.find(g=>g.id===targetGroupId));
  const frame=target?groupBox(slide,target.id):null;
  const members=target?descendants(slide,target.id):[];
  const memberIds=new Set(members.map(element=>element.id));
  const edited=Boolean(target?.block&&target.block.fingerprint!==blockFingerprint(members));
  const first=untrack(()=>target?.block?.kind??initialId);
  const baseline=target?.block?createDeckBlock(target.block.kind,target.block.options,page,slide,frame??undefined,target.block.sizing??(slide.template?'presentation':'scaled')):null;
  const seed=target&&baseline?currentBlockOptions(slide,target.id,baseline):null;
  let preset=$state('default'),paste=$state('');
  let query=$state(''),category=$state<BlockCategory>('All'),chosen=$state<BlockId|null>(first??null);
  let options=$state<BlockOptions>(structuredClone(seed??defaultBlockOptions(first??'architecture')));
  let numericValid=$state(true);
  let form=$state<HTMLDivElement>(), catalogue=$state<HTMLDivElement>(), detailTitle=$state<HTMLHeadingElement>();
  let contentEpoch=$state(0);
  const errorId=$props.id();
  let error=$state(''),fontEpoch=$state(0),placing=$state(false),fontsLoading=$state(true);
  onMount(()=>{let disposed=false;const changed=()=>fontEpoch++;document.fonts.addEventListener('loadingdone',changed);void loadLibraryTypography([{...slide,elements:createDeckBlock('architecture',defaultBlockOptions('architecture'),page,slide).elements}],page.fonts).catch(()=>{}).finally(()=>{if(!disposed){fontEpoch++;fontsLoading=false;}});return()=>{disposed=true;document.fonts.removeEventListener('loadingdone',changed);};});
  let results=$derived(searchDeckBlocks(query,category));
  let spec=$derived(chosen?blockSpec(chosen):null);
  let preview=$derived.by(()=>{fontEpoch;if(!chosen)return null;try{return {block:createDeckBlock(chosen,options,page,slide,frame??undefined,target?.block?.sizing??(slide.template?'presentation':'scaled')),error:''};}catch(e){return {block:null,error:blockErrorMessage(e)};}});
  let display=$derived.by(()=>{
    const block=preview?.block;
    if(!block||!target||!frame)return block;
    try{
      let {elements}=updateDeckBlock(slide,target.id,block);
      if(slide.adaptiveColors&&slide.backgroundStyle==='dark'){
        const updates=new Map(elements.map(element=>[element.id,element]));
        const stack=slide.elements.map(element=>updates.get(element.id)??element)
          .filter(element=>!memberIds.has(element.id)||updates.has(element.id))
          .concat(elements.filter(element=>!memberIds.has(element.id)));
        elements=adaptSlideColors({...slide,elements:stack},deckDesignSystem(page)).elements
          .filter(element=>updates.has(element.id));
      }
      return {...block,elements:elements.map(element=>({...element,x:element.x-frame.x,y:element.y-frame.y}))};
    }catch{return {...block,elements:adaptSlideColors({...slide,elements:block.elements},deckDesignSystem(page)).elements};}
  });
  let problem=$derived(error||(!numericValid?'Enter a whole number of periods from 2 to 12.':preview?.error||preview?.block?.fitIssues[0]||''));
  function resetValidity(){numericValid=true;contentEpoch++;error='';}
  async function choose(id: BlockId) {
    chosen=id;
    options=defaultBlockOptions(id);
    preset='default';
    paste='';
    resetValidity();
    await tick();
    detailTitle?.focus();
  }
  async function browse() {
    const last = chosen;
    chosen=null;
    error='';
    await tick();
    (catalogue?.querySelector<HTMLButtonElement>(`[data-block-id="${last}"]`) ?? catalogue?.querySelector('input'))?.focus();
  }
  async function clearFilters() {
    query='';
    category='All';
    await tick();
    catalogue?.querySelector('input')?.focus();
  }
  function place(){if(!preview?.block||preview.block.fitIssues.length||fontsLoading)return;if(editor.deck?.id!==origin.deckId||editor.slide?.id!==origin.slideId||editor.deck.revision!==origin.revision){error='The slide changed. Reopen Blocks to use the current version.';return;}if(target){try{const result=updateDeckBlock(editor.slide!,target.id,preview.block);editor.commit(result.operations,'','manual',origin.revision);if(editor.deck.revision!==origin.revision){editor.chooseGroup(target.id);onclose();}else error=editor.error;}catch(e){error=(e as Error).message;}}else{placing=true;onplace?.(preview.block,origin);}}
  async function focusItem(index:number){await tick();form?.querySelector<HTMLInputElement>(`[data-block-label="${index}"]`)?.focus();}
  function addItem(){if(!spec||options.items.length>=spec.max)return;options.items=[...options.items,{label:`${spec.fields[0]} ${options.items.length+1}`,detail:'Add a description',meta:chosen==='gantt'?'1–2':'',...(['architecture','organization'].includes(chosen??'')?{parent:0}:{})}];void focusItem(options.items.length-1);}
  async function moveItem(index:number,step:number){if(!chosen)return;options.items=moveBlockItem(chosen,options.items,index,step);await tick();const button=form?.querySelector<HTMLButtonElement>(`[aria-label="Move item ${index+step+1} ${step<0?'up':'down'}"]:not(:disabled)`);if(button)button.focus();else await focusItem(index+step);}
  function duplicateItem(index:number){if(!chosen||!spec||options.items.length>=spec.max)return;options.items=duplicateBlockItem(chosen,options.items,index);void focusItem(index+1);}
  function removeItem(index:number){if(chosen){options.items=removeBlockItem(chosen,options.items,index);void focusItem(Math.min(index,options.items.length-1));}}
  function resetContent(){if(!chosen)return;const original=seed??defaultBlockOptions(chosen);options={...options,title:original.title,items:original.items.map(item=>({...item})),periods:original.periods,periodLabels:[...original.periodLabels]};resetValidity();}
  function applyPaste(){if(!chosen)return;try{const items=parseBlockItems(paste,chosen);createDeckBlock(chosen,{...options,items},page,slide);options.items=items;error='';void focusItem(0);}catch(e){error=blockErrorMessage(e);}}
</script>

<Dialog title={target?`Edit ${target.name}`:'Blocks'} wide workspace class="deck-blocks-dialog ui-property-surface ui-control-surface" onclose={onclose} returnFocus={()=>placing?document.querySelector<HTMLElement>('.canvas-stage')??undefined:undefined}>
  {#snippet footer()}<DialogFooter>{#snippet info()}{#if chosen&&problem}<p class="block-error" id={errorId} role="alert">{problem}</p>{:else}<span class="hint">{fontsLoading&&chosen?'Loading block fonts…':chosen?'Text, shapes and lines stay editable.':'Choose a block to customize and place.'}</span>{/if}{/snippet}{#snippet actions()}<Button onclick={onclose}>{chosen?'Cancel':'Close'}</Button>{#if chosen}<Button variant="primary" aria-describedby={problem?errorId:undefined} disabled={!numericValid||!preview?.block||Boolean(preview?.block?.fitIssues.length)||fontsLoading} onclick={place}>{target?'Update block':'Place block'}</Button>{/if}{/snippet}</DialogFooter>{/snippet}
  {#if chosen && spec}
    <div class="block-detail-head">
      <div class="block-detail-copy">
        {#if !target}<h3 bind:this={detailTitle} tabindex="-1" data-dialog-autofocus>{spec.label}</h3>{/if}
        <p>{spec.description}</p>
      </div>
      {#if !target}<Button onclick={browse}><ArrowLeft size={16}/>All blocks</Button>{/if}
    </div>
    {#if edited}<Notice title="This block has manual edits" message="Local text, formatting and object adjustments are retained. Changed block settings apply to the same objects."/>{/if}
    <div class="block-detail">
      <div class="block-form" bind:this={form} oninput={()=>error=''} onchange={()=>error=''}>
        {#if !target}<label>Scenario<select class="ui-property-input" aria-label="Block scenario" value={preset} onchange={e=>{preset=e.currentTarget.value;options=applyBlockPreset(chosen!,preset,options);resetValidity();}}>{#each blockPresets(chosen) as scenario}<option value={scenario.id}>{scenario.label}</option>{/each}</select></label>{/if}
        <div class="block-options">{#if blockLayouts(chosen,Boolean(target)).length>1}<label>Layout<select class="ui-property-input" aria-label="Block layout" bind:value={options.layout}>{#each blockLayouts(chosen,Boolean(target)) as layout}<option value={layout}>{blockLayoutLabel(chosen,layout)}</option>{/each}</select></label>{/if}<label>Style<select class="ui-property-input" aria-label="Block style" bind:value={options.tone}><option value="plain">Plain</option><option value="surface">Soft fill</option><option value="outline">Outline</option><option value="accent">Accent</option></select></label><label>Density<select class="ui-property-input" aria-label="Block density" bind:value={options.density}><option value="comfortable">Roomy</option><option value="compact">Compact</option></select></label></div>
        <div class="block-displays"><label class="ui-property-check"><input type="checkbox" bind:checked={options.showTitle}/>Title</label><label class="ui-property-check"><input type="checkbox" bind:checked={options.showDetails}/>Details</label>{#if spec.fields[2]&&chosen!=='gantt'}<label class="ui-property-check"><input type="checkbox" bind:checked={options.showMeta}/> {spec.fields[2]}</label>{/if}{#if chosen==='process'}<label class="ui-property-check"><input type="checkbox" bind:checked={options.numbered}/>Numbers</label>{/if}{#if chosen==='process'&&['auto','horizontal'].includes(options.layout)&&options.items.length<=4}<label class="ui-property-check"><input type="checkbox" bind:checked={options.stagger}/>Stagger steps</label>{/if}</div>
        {#if chosen==='gantt'}{#key contentEpoch}<NumberField label="Gantt periods" prefix="Periods" preset="count" min={2} max={12} value={options.periods} onvaliditychange={valid=>numericValid=valid} onchange={value=>options.periods=value}/>{/key}<label>Period labels<textarea class="ui-property-input" aria-label="Gantt period labels" rows="2" value={options.periodLabels.join('\n')} oninput={e=>options.periodLabels=e.currentTarget.value.split('\n')}></textarea></label><span class="hint">One label per period, up to 30 characters each. Leave blank for W1, W2…</span>{/if}
        <label>Title<input class="ui-property-input" aria-label="Block title" maxlength="160" bind:value={options.title} /></label>
        <div class="block-item-heading"><span>Items · {options.items.length}</span><div class="block-item-actions"><Button onclick={resetContent}>Reset content</Button><Button disabled={options.items.length>=spec.max} onclick={addItem} aria-label="Add block item"><Plus size={16}/>Add item</Button></div></div>
        {#each options.items as entry, index}
          <fieldset class="block-item"><legend>Item {index+1}</legend>
            <div class="block-order-actions"><Button kind="icon" aria-label={`Move item ${index+1} up`} disabled={index===0} onclick={()=>moveItem(index,-1)}><ArrowUp size={16}/></Button><Button kind="icon" aria-label={`Move item ${index+1} down`} disabled={index===options.items.length-1} onclick={()=>moveItem(index,1)}><ArrowDown size={16}/></Button><Button kind="icon" aria-label={`Duplicate item ${index+1}`} disabled={options.items.length>=spec.max} onclick={()=>duplicateItem(index)}><Copy size={16}/></Button></div>
            <div class="block-item-row"><label>{spec.fields[0]}<input class="ui-property-input" data-block-label={index} aria-label={`Item ${index+1} ${spec.fields[0]}`} aria-invalid={!entry.label.trim()||undefined} aria-describedby={!entry.label.trim()?errorId:undefined} maxlength="200" bind:value={entry.label}/></label><Button kind="icon" tone="danger" aria-label={`Remove item ${index+1}`} disabled={options.items.length<=spec.min} onclick={()=>removeItem(index)}><Trash2 size={16}/></Button></div>
            {#if ['architecture','organization'].includes(chosen)}<label>Parent<select class="ui-property-input" aria-label={`Item ${index+1} parent`} value={entry.parent===-1?'':entry.parent??(index>0?(chosen==='architecture'&&index>1?1:0):'')} onchange={e=>{if(e.currentTarget.value==='')entry.parent=-1;else entry.parent=Number(e.currentTarget.value);}}><option value="">No parent</option>{#each blockParentCandidates(chosen,options.items,index) as k}<option value={k}>{options.items[k].label||`Item ${k+1}`}</option>{/each}</select></label>{/if}
            {#if spec.fields[2]}<label>{spec.fields[2]}<input class="ui-property-input" aria-label={`Item ${index+1} ${spec.fields[2]}`} maxlength="100" bind:value={entry.meta}/></label>{/if}
            <label>{spec.fields[1]}<textarea class="ui-property-input" aria-label={`Item ${index+1} ${spec.fields[1]}`} maxlength="2000" rows="2" bind:value={entry.detail}></textarea></label>
          </fieldset>
        {/each}
        <details class="block-paste"><summary>Paste items</summary><label>Items<textarea class="ui-property-input" aria-label="Pasted block items" rows="5" bind:value={paste}></textarea></label><p class="hint">One item per row: label, details, then optional date or value, separated with Tab.</p><Button onclick={applyPaste}>Apply items</Button></details>
      </div>
      <div class="block-preview-column"><div class="block-large-preview" style:background={slide.background} style:aspect-ratio={preview?.block?preview.block.w/preview.block.h:1000/520}>{#if display}<DeckBlockPreview block={display} slide={target?undefined:slide}/>{/if}</div><p class="hint">{target?'Updates keep local edits and the group’s position. Undo restores the previous settings.':'Select the placed group to edit its block settings, or double-click to edit individual objects.'}</p></div>
    </div>
  {:else}
    <div class="block-catalogue" bind:this={catalogue}>
      <div class="block-browse-controls"><SearchField class="block-search" label="Search blocks" placeholder="Search blocks…" bind:value={query} data-dialog-autofocus /><div class="block-categories" role="group" aria-label="Block categories">{#each BLOCK_CATEGORIES as value}<Button aria-pressed={category===value} onclick={()=>category=value}>{value}</Button>{/each}</div></div>
      <div class="block-grid">{#each results as result (result.id)}{@const block=createDeckBlock(result.id,defaultBlockOptions(result.id),page,slide)}<button type="button" class="block-tile" data-block-id={result.id} onclick={()=>choose(result.id)} aria-label={`Customize ${result.label}`}><div class="block-thumbnail" style:background={slide.background}><DeckBlockPreview {block} {slide}/></div><span class="block-tile-label">{result.label}</span><span class="block-tile-description">{result.description}</span></button>{/each}</div>
      {#if !results.length}<EmptyState title="No matching blocks" description="Try architecture, agenda, timeline or another term."><Button onclick={clearFilters}>Clear filters</Button></EmptyState>{/if}
    </div>
  {/if}
</Dialog>

<style>
  :global(.deck-blocks-dialog .dialog-workspace-body){display:block;overflow:auto;scrollbar-gutter:stable;padding:var(--dialog-gutter);padding-inline-end:var(--dialog-end)}
  .block-browse-controls,.block-detail-head,.block-item-heading,.block-item-actions,.block-item-row{display:flex;align-items:center;gap:12px}
  .block-catalogue{display:grid;gap:16px}
  .block-browse-controls{flex-wrap:wrap}
  .block-browse-controls :global(.block-search){flex:1 1 12rem;min-width:0}
  .block-categories{display:flex;flex-wrap:wrap;gap:4px}
  .block-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
  .block-grid:empty{display:none}
  .block-tile{display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;text-align:left;border:0;background:transparent;color:var(--text-primary);padding:8px;border-radius:var(--r-control);min-width:0;gap:8px;overflow-wrap:anywhere}
  .block-tile:hover{background:var(--state-hover)}
  .block-tile:active{background:var(--state-active)}
  .block-tile:focus-visible{outline:2px solid var(--text-primary);outline-offset:-2px}
  .block-thumbnail{width:100%;aspect-ratio:1000/520;border:1px solid var(--border-subtle);border-radius:var(--radius-sm);overflow:hidden}
  .block-tile-label{font-size:var(--ui-label);line-height:var(--ui-line-control);font-weight:var(--ui-weight-medium)}
  .block-tile-description{font-size:var(--ui-meta);line-height:var(--ui-line-reading);color:var(--text-secondary)}
  .block-detail-head{margin-bottom:16px;justify-content:space-between;flex-wrap:wrap}
  .block-detail-copy{min-width:0}
  .block-detail-copy h3{width:fit-content;margin:0;border-radius:var(--r-item);font-size:var(--ui-body);line-height:var(--ui-line-title);font-weight:var(--ui-weight-semibold)}
  .block-detail-copy p{margin:4px 0 0;font-size:var(--ui-label);line-height:var(--ui-line-reading);color:var(--text-secondary)}
  .block-detail{display:grid;grid-template-columns:minmax(240px,1fr) minmax(0,1.8fr);gap:24px}
  .block-form{display:flex;flex-direction:column;gap:16px;min-width:0}.block-form label{display:flex;flex-direction:column;gap:4px;font-size:var(--ui-label);color:var(--text-secondary)}
  .block-form :is(input:not([type="checkbox"]),textarea,select){width:100%;min-width:0}
  .block-item-heading{justify-content:space-between;font-size:var(--ui-meta);flex-wrap:wrap}
  .block-item-actions{gap:4px;flex-wrap:wrap}
  .block-item{border:0;border-top:1px solid var(--border-subtle);padding:12px 0 0;margin:0;display:flex;flex-direction:column;gap:12px;min-width:0}.block-item legend{font-size:var(--ui-meta);color:var(--text-secondary);padding-right:8px}
  .block-item-row>label{flex:1;min-width:0}.block-item-row>:global(button){align-self:end}.block-preview-column{position:sticky;top:0;align-self:start;min-width:0}.block-large-preview{aspect-ratio:1000/520;border:1px solid var(--border-subtle);border-radius:var(--radius-sm);overflow:hidden}
  .block-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.block-displays{display:flex;flex-wrap:wrap;gap:12px}.block-displays label{flex-direction:row;align-items:center;gap:8px}.block-displays input{width:auto}.block-order-actions{display:flex;justify-content:flex-end;gap:4px}.block-paste{display:flex;flex-direction:column;gap:12px}.block-paste summary{cursor:pointer;min-height:44px}.block-paste[open]>label{margin-top:12px}
  .block-error{color:var(--danger-text);margin:0;font-size:var(--ui-label);line-height:1.5;overflow-wrap:anywhere}
  @media(forced-colors:active){
    .block-thumbnail,.block-large-preview{forced-color-adjust:none;border-color:CanvasText}
  }
  @media(max-width:760px){
    .block-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 8px}
    .block-detail{display:flex;flex-direction:column;gap:16px}
    .block-preview-column{order:-1;position:static}
    .block-large-preview{max-height:min(200px,29dvh)}
    .block-categories{width:100%}
    .block-categories :global(button){min-height:44px}
    .block-browse-controls :global(.block-search input){min-height:max(44px,calc(1lh + 16px))}
  }
</style>
