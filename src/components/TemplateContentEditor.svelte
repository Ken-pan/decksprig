<script lang="ts">
  import NumberField from './ui/NumberField.svelte';
  import {untrack,tick,onDestroy} from 'svelte';
  import {ChevronDown} from '@lucide/svelte';
  import {uiDisclosure} from '../ui-motion';
  import {blockLayouts,blockLayoutLabel} from '../core/deck-blocks';
  import type {Slide} from '../core/model';
  import {editableTemplateBody,editableTemplateItems,type TemplateOptions} from '../core/template-contracts';
  import {seedTemplateInput,templateInputPatch,type TemplateInput} from '../core/template-input';
  import {Button} from './ui';
  import Notice from './ui/Notice.svelte';
  let {collection,layout,slide,options,onapply,onreset}:{collection:string;layout:string;slide:Slide;options:TemplateOptions;onapply:(patch:TemplateOptions)=>void;onreset:()=>void}=$props();
  let draft=$state<TemplateInput>({heading:'',headingSeed:'',body:'',items:'',dates:'',data:'',source:'',unit:'',forecast:'',forecastSeed:''}),error=$state(''),status=$state(''),seedKey='';
  const id=$props.id();
  let run=0, applying=$state(false);
  let contentFeedback=$state<HTMLDivElement>();
  const chart=$derived(options.chart??slide.elements.find(e=>e.chart)?.chart);
  const blockKind=$derived(slide.groups?.find(g=>g.block)?.block?.kind);
  const blockOptions=$derived({...slide.groups?.find(g=>g.block)?.block?.options,...options.block});
  const metadata=$derived(layout==='timeline'||blockKind&&!['metrics','process','organization','architecture','kanban','swot'].includes(blockKind));
  const tabular=$derived(['table','comparison','action-plan'].includes(layout)||slide.elements.some(e=>e.type==='table'));
  onDestroy(()=>run++);
  $effect(()=>{const key=collection+'/'+layout;if(key!==seedKey){seedKey=key;run++;applying=false;untrack(seed);}});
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
    const key=collection+'/'+layout,token=++run;
    applying=true;
    error='';
    status='';
    try{
      const patch=await templateInputPatch(layout,{...draft},options,chart);
      if(token!==run||key!==collection+'/'+layout)return;
      onapply(patch);
      if(patch.chart){
        draft.forecast=patch.chart.forecastFrom===undefined?'':String(patch.chart.forecastFrom);
        draft.forecastSeed=draft.forecast;
      }
      await showStatus('Preview updated.');
    }catch(failureReason){
      if(token===run&&key===collection+'/'+layout){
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
<details class="template-content ui-control-surface" use:uiDisclosure>
  <summary><span>Edit content and data</span><ChevronDown size={14} aria-hidden="true"/></summary>
  <div class="template-content-fields" oninput={()=>status=''}>
  <label class="field-label">Heading<textarea aria-label="Template heading" rows="2" bind:value={draft.heading}></textarea></label>
  {#if editableTemplateBody(layout)}<label class="field-label">Description<textarea aria-label="Template description" rows="3" bind:value={draft.body}></textarea></label>{/if}
  {#if editableTemplateItems(layout)}<label class="field-label">Items<textarea aria-label="Template content items" aria-describedby={id+'-items'} rows="5" bind:value={draft.items}></textarea></label><p class="hint" id={id+'-items'}>{layout==='dashboard'?'Paste one metric per row: label, value, then optional target or change.':'One item per row. Separate its title and explanation with Tab.'} Long content and extra items continue on another slide.</p>{/if}
  {#if metadata}<label class="field-label">{blockKind==='gantt'?'Period ranges':blockKind==='funnel'?'Values':layout==='timeline'?'Dates':'Item metadata'}<textarea aria-label="Template milestone dates" aria-describedby={id+'-dates'} rows="3" bind:value={draft.dates}></textarea></label><p class="hint" id={id+'-dates'}>One value per item. Use start–end period numbers for schedules.</p>{/if}
  {#if tabular||chart}<label class="field-label">{chart?'Chart data':'Table data'}<textarea aria-label={chart?'Template chart data':'Template table data'} aria-describedby={id+'-data'} rows="6" bind:value={draft.data}></textarea></label><p class="hint" id={id+'-data'}>Paste CSV or spreadsheet cells with a header row.{chart?' Each following column is a series; every value must be a number.':' Long tables continue with repeated headers.'}</p><label class="field-label">Source<input aria-label="Template data source" bind:value={draft.source}/></label>{/if}
  {#if chart}<div class="data-options"><label class="field-label">Unit<input aria-label="Template chart unit" bind:value={draft.unit} maxlength="12" placeholder="%, min, pp"/></label>{#if ['line','area'].includes(chart.type)}<label class="field-label">Forecast starts at<select aria-label="Template forecast start" bind:value={draft.forecast}><option value="">No forecast</option>{#each chart.labels.slice(1) as label,i}<option value={String(i+1)}>{label}</option>{/each}</select></label>{/if}</div>{/if}
  {#if blockKind}<label class="field-label">Source<input aria-label="Template block source" bind:value={draft.source}/></label><div class="data-options">{#if blockLayouts(blockKind,true).length>1}<label class="field-label">Block layout<select aria-label="Template block layout" value={blockOptions.layout??'auto'} onchange={e=>configureBlock({layout:e.currentTarget.value as 'auto'})}>{#each blockLayouts(blockKind,true) as mode}<option value={mode}>{blockLayoutLabel(blockKind,mode)}</option>{/each}</select></label>{/if}<label class="field-label">Block style<select aria-label="Template block style" value={blockOptions.tone??'plain'} onchange={e=>configureBlock({tone:e.currentTarget.value as 'plain'})}><option value="plain">Plain</option><option value="surface">Soft fill</option><option value="outline">Outline</option><option value="accent">Accent</option></select></label></div><label class="block-check"><input type="checkbox" checked={blockOptions.showDetails??true} onchange={e=>configureBlock({showDetails:e.currentTarget.checked})}/>Show item details</label>{#if blockKind==='gantt'}<NumberField label="Template schedule periods" prefix="Periods" preset="count" min={2} max={12} value={blockOptions.periods??6} onchange={value=>configureBlock({periods:value})}/>{/if}{/if}
  <div class="template-content-feedback" bind:this={contentFeedback}>
    {#if error}<Notice tone="error" title="Check the content" message={error}/>{/if}
    <div class="content-actions">
      <Button variant="secondary" busy={applying} onclick={apply}>Apply content</Button>
      <Button variant="quiet" disabled={applying} onclick={reset}>Reset content</Button>
      {#if status}<p class="hint" role="status">{status}</p>{/if}
    </div>
  </div>
  </div>
</details>
<style>
  .template-content{margin:0 0 16px}
  .template-content>summary{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px;min-height:36px;border-radius:var(--r-control);font-size:var(--ui-label);cursor:pointer;list-style:none}
  .template-content>summary::-webkit-details-marker{display:none}
  .template-content>summary:focus-visible{outline-offset:-2px}
  .template-content[open]>summary :global(svg){rotate:180deg}
  .template-content-fields{display:flex;flex-direction:column;gap:12px;padding:8px 0}
  .template-content-fields .field-label{margin:0}
  .template-content textarea{width:100%;min-width:0;resize:vertical}
  .template-content .hint{font-size:var(--ui-label);margin:0}
  .template-content-feedback{display:grid;gap:12px;scroll-margin-block:12px}
  .data-options{display:flex;flex-wrap:wrap;gap:12px}.data-options label{flex:1 1 150px;min-width:0}
  .block-check,.content-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:var(--ui-label)}
  @media(hover:hover) and (pointer:fine){.template-content>summary:hover{background:var(--state-hover)}}
  @media(max-width:760px){.template-content>summary{min-height:44px}}
</style>
