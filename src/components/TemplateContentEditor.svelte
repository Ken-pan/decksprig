<script lang="ts">
  import NumberField from './ui/NumberField.svelte';
  import {untrack,tick,onDestroy} from 'svelte';
  import {blockLayouts,blockLayoutLabel} from '../core/deck-blocks';
  import type {Slide} from '../core/model';
  import {editableTemplateBody,editableTemplateItems,type TemplateOptions} from '../core/template-contracts';
  import {seedTemplateInput,templateInputPatch,type TemplateInput} from '../core/template-input';
  import { Button, Checkbox, Disclosure, Field } from './ui';
  import Notice from './ui/Notice.svelte';
  let {collection,layout,slide,options,onapply,onreset}:{collection:string;layout:string;slide:Slide;options:TemplateOptions;onapply:(patch:TemplateOptions)=>void;onreset:()=>void}=$props();
  let draft=$state<TemplateInput>({heading:'',headingSeed:'',body:'',items:'',dates:'',data:'',source:'',unit:'',forecast:'',forecastSeed:''}),error=$state(''),status=$state(''),seedKey='';
  let run=0, applying=$state(false);
  let contentFeedback=$state<HTMLDivElement>();
  const chart=$derived(options.chart??slide.elements.find(e=>e.chart)?.chart);
  const blockKind=$derived(slide.groups?.find(g=>g.block)?.block?.kind);
  const blockOptions=$derived({...slide.groups?.find(g=>g.block)?.block?.options,...options.block});
  const metadata=$derived(layout==='timeline'||blockKind&&!['metrics','process','organization','architecture','kanban','swot'].includes(blockKind));
  const tabular=$derived(['table','comparison','action-plan'].includes(layout)||slide.elements.some(e=>e.type==='table'));
  const contentKey=$derived(collection+'/'+layout+'/'+(slide.template?.variant??''));
  onDestroy(()=>run++);
  $effect(()=>{const key=contentKey;if(key!==seedKey){seedKey=key;run++;applying=false;untrack(seed);}});
  function seed(){draft=seedTemplateInput(collection,layout,slide,options);error='';status='';}
  async function showStatus(message:string){
    status=message;
    await tick();
    // In the side pane, feedback can wrap below the last visible action.
    const pane=contentFeedback?.closest<HTMLElement>('.template-customize-body,.layout-options');
    if(pane&&pane.scrollHeight>pane.clientHeight&&status===message){
      contentFeedback?.scrollIntoView({block:'nearest',behavior:'instant'});
    }
  }
  async function apply(){
    if(applying)return;
    const key=contentKey,token=++run;
    applying=true;
    error='';
    status='';
    try{
      const patch=await templateInputPatch(layout,{...draft},options,chart);
      if(token!==run||key!==contentKey)return;
      onapply(patch);
      if(patch.chart){
        draft.forecast=patch.chart.forecastFrom===undefined?'':String(patch.chart.forecastFrom);
        draft.forecastSeed=draft.forecast;
      }
      await showStatus('Preview updated.');
    }catch(failureReason){
      if(token===run&&key===contentKey){
        error=failureReason instanceof Error?failureReason.message:'Check the fields and try again.';
        await tick();
        contentFeedback?.scrollIntoView({block:'nearest',behavior:'instant'});
      }
    }finally{
      if(token===run)applying=false;
    }
  }
  function configureBlock(patch:NonNullable<TemplateOptions['block']>){try{onapply({block:{...options.block,...patch}});error='';}catch(e){error=(e as Error).message;}}
  async function reset(){onreset();await tick();seed();await showStatus('Template defaults restored.');}
</script>
<Disclosure class="template-content ui-control-surface" label="Edit content and data">
  <div class="template-content-fields" oninput={()=>status=''}>
  <Field label="Heading">{#snippet children(control)}<textarea {...control} aria-label="Template heading" rows="2" bind:value={draft.heading}></textarea>{/snippet}</Field>
  {#if editableTemplateBody(layout)}<Field label="Description">{#snippet children(control)}<textarea {...control} aria-label="Template description" rows="3" bind:value={draft.body}></textarea>{/snippet}</Field>{/if}
  {#if editableTemplateItems(layout)}<Field label="Items">
    {#snippet children(control)}<textarea {...control} aria-label="Template content items" rows="5" bind:value={draft.items}></textarea>{/snippet}
    {#snippet hint()}{layout==='dashboard'?'Paste one metric per row: label, value, then optional target or change.':'One item per row. Separate its title and explanation with Tab.'} Long content and extra items continue on another slide.{/snippet}
  </Field>{/if}
  {#if metadata}<Field label={blockKind==='gantt'?'Period ranges':blockKind==='funnel'?'Values':layout==='timeline'?'Dates':'Item metadata'}>
    {#snippet children(control)}<textarea {...control} aria-label="Template milestone dates" rows="3" bind:value={draft.dates}></textarea>{/snippet}
    {#snippet hint()}One value per item. Use start–end period numbers for schedules.{/snippet}
  </Field>{/if}
  {#if tabular||chart}<Field label={chart?'Chart data':'Table data'}>
    {#snippet children(control)}<textarea {...control} aria-label={chart?'Template chart data':'Template table data'} rows="6" bind:value={draft.data}></textarea>{/snippet}
    {#snippet hint()}Paste CSV or spreadsheet cells with a header row.{chart?' Each following column is a series; every value must be a number.':' Long tables continue with repeated headers.'}{/snippet}
  </Field><Field label="Source">{#snippet children(control)}<input {...control} aria-label="Template data source" bind:value={draft.source}/>{/snippet}</Field>{/if}
  {#if chart}<div class="data-options"><Field label="Unit">{#snippet children(control)}<input {...control} aria-label="Template chart unit" bind:value={draft.unit} maxlength="12" placeholder="%, min, pp"/>{/snippet}</Field>{#if ['line','area'].includes(chart.type)}<Field label="Forecast starts at">{#snippet children(control)}<select {...control} aria-label="Template forecast start" bind:value={draft.forecast}><option value="">No forecast</option>{#each chart.labels.slice(1) as label,i}<option value={String(i+1)}>{label}</option>{/each}</select>{/snippet}</Field>{/if}</div>{/if}
  {#if blockKind}<Field label="Source">{#snippet children(control)}<input {...control} aria-label="Template block source" bind:value={draft.source}/>{/snippet}</Field><div class="data-options">{#if blockLayouts(blockKind,true).length>1}<Field label="Block layout">{#snippet children(control)}<select {...control} aria-label="Template block layout" value={blockOptions.layout??'auto'} onchange={e=>configureBlock({layout:e.currentTarget.value as 'auto'})}>{#each blockLayouts(blockKind,true) as mode}<option value={mode}>{blockLayoutLabel(blockKind,mode)}</option>{/each}</select>{/snippet}</Field>{/if}<Field label="Block style">{#snippet children(control)}<select {...control} aria-label="Template block style" value={blockOptions.tone??'plain'} onchange={e=>configureBlock({tone:e.currentTarget.value as 'plain'})}><option value="plain">Plain</option><option value="surface">Soft fill</option><option value="outline">Outline</option><option value="accent">Accent</option></select>{/snippet}</Field></div><Checkbox label="Show item details" checked={blockOptions.showDetails??true} onchange={e=>configureBlock({showDetails:e.currentTarget.checked})}/>{#if blockKind==='gantt'}<NumberField label="Template schedule periods" prefix="Periods" preset="count" min={2} max={12} value={blockOptions.periods??6} onchange={value=>configureBlock({periods:value})}/>{/if}{/if}
  <div class="template-content-feedback" bind:this={contentFeedback}>
    {#if error}<Notice tone="error" title="Check the content" message={error}/>{/if}
    <div class="content-actions">
      <Button variant="secondary" busy={applying} onclick={apply}>Apply content</Button>
      <Button variant="quiet" disabled={applying} onclick={reset}>Reset content</Button>
      {#if status}<p class="hint" role="status">{status}</p>{/if}
    </div>
  </div>
  </div>
</Disclosure>
<style>
  :global(.ui-disclosure.template-content){margin-bottom:var(--dialog-field-gap)}
  .template-content-fields{display:flex;flex-direction:column;gap:var(--dialog-field-gap)}
  .template-content-fields textarea{width:100%;min-width:0;resize:vertical}
  .template-content-fields .hint{font-size:var(--ui-label);margin:0}
  .template-content-feedback{display:grid;gap:12px;scroll-margin-block:12px}
  .data-options{display:flex;flex-wrap:wrap;gap:12px}.data-options :global(.ui-field){flex:1 1 150px;min-width:0}
  .content-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:var(--ui-label)}
</style>
