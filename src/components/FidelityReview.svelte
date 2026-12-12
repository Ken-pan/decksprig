<script lang="ts">
  import {tick} from 'svelte';
  import {countLabel} from '../core/ui-copy';
  import {slideLabel} from '../core/slide-label';
  import type {Deck} from '../core/model';
  import {auditFonts,missingFontUsage,type FontAudit} from '../core/fidelity';
  import {AlertTriangle,ArrowUp} from '@lucide/svelte';
  import {Button,EmptyState} from './ui';
  import PropertyChoice from './ui/PropertyChoice.svelte';
  import FeedbackState from './FeedbackState.svelte';
  import ResourceImage from './ResourceImage.svelte';
  import SlideCanvas from './SlideCanvas.svelte';

  let {deck,attach,fonts}:{deck:Deck;attach:()=>void;fonts:()=>void}=$props();
  let index=$state(0),mode=$state('side'),overlay=$state(50);
  let audit=$state.raw<FontAudit[]>([]),checking=$state(true),fontError=$state(false);
  let picker: HTMLSelectElement;
  const inventory = $derived(audit.map(font => ({font, issues: missingFontUsage(font)}))
    .sort((a,b) => Number(Boolean(b.issues.length)) - Number(Boolean(a.issues.length))));
  const affected = $derived(new Set(inventory.flatMap(row => row.issues.flatMap(issue => issue.pages))));

  async function reviewPage(page: number) {
    if (!deck.slides[page - 1]) return;
    index = page - 1;
    await tick();
    if (!picker?.isConnected) return;
    picker.focus({preventScroll: true});
    picker.closest('.review-controls')?.scrollIntoView({block: 'start', behavior: 'instant'});
  }

  function submitPage(event: SubmitEvent & {currentTarget: HTMLFormElement}) {
    event.preventDefault();
    void reviewPage(Number(new FormData(event.currentTarget).get('page')));
  }
  let slide=$derived(deck.slides[Math.min(index,deck.slides.length-1)]);
  const comparison=[{value:'side',label:'Side by side'},{value:'overlay',label:'Overlay'}] as const;
  const fontTitle=$props.id();

  $effect(()=>{
    const source=deck;
    let current=true;
    audit=[];
    checking=true;
    fontError=false;
    void auditFonts(source).then(
      result=>{if(current)audit=result;},
      ()=>{if(current)fontError=true;}
    ).finally(()=>{if(current)checking=false;});
    return ()=>{current=false;};
  });
</script>

<div class="fidelity-workspace" data-modal-tabs>
  <div class="review-controls">
    <label class="field-label">Slide<select aria-label="Slide to compare" bind:this={picker} bind:value={index}>
      {#each deck.slides as item,i (item.id)}<option value={i}>{slideLabel(i)}{affected.has(i+1) ? ' · Font issue' : ''}</option>{/each}
    </select></label>
    <div class="field-label">
      <span aria-hidden="true">Comparison view</span>
      <PropertyChoice label="Comparison view" options={comparison} value={mode}
        disabled={!slide.source?.render} onchange={value=>mode=value}/>
    </div>
  </div>

  {#if slide.source}
    <div class="hint review-origin" role="group" aria-label="Source provenance">
      <span>{slide.source.provider}</span>
      {#if slide.source.label}<span>{slide.source.label}</span>{/if}
    </div>
  {/if}
  {#if slide.source?.render}
    {#if mode==='side'}
      <div class="review-pair">
        <figure>
          <figcaption>Source reference</figcaption>
          <div class="review-preview"><SlideCanvas {deck} {slide} original /></div>
        </figure>
        <figure>
          <figcaption>Editable version</figcaption>
          <div class="review-preview"><SlideCanvas {deck} {slide} /></div>
        </figure>
      </div>
    {:else}
      <label class="field-label review-opacity">
        <span>Source opacity <span aria-hidden="true">{overlay}%</span></span>
        <input type="range" min="0" max="100" aria-label="Source opacity" aria-valuetext={`${overlay}%`} bind:value={overlay}/>
      </label>
      <div class="review-preview review-overlay">
        <SlideCanvas {deck} {slide}/>
        <div class="review-source-layer" style:opacity={overlay/100}>
          <ResourceImage src={slide.source.render} alt="Source reference overlay" draggable="false" />
        </div>
      </div>
    {/if}
    <div><Button variant="secondary" onclick={attach}>Attach source PDF</Button></div>
  {:else}
    <EmptyState density="compact" title="No source reference for this slide" description="Attach the original PDF to compare it with the editable slide.">
      <Button variant="secondary" onclick={attach}>Attach source PDF</Button>
    </EmptyState>
  {/if}

  {#if slide.source?.warnings?.length}
    <ul class="review-warnings" aria-label="Source notes">
      {#each slide.source.warnings as warning}
        <li><AlertTriangle size={14} aria-hidden="true"/>{warning}</li>
      {/each}
    </ul>
  {/if}

  <section class="review-fonts" aria-labelledby={fontTitle}>
    <div class="review-font-heading">
      <h3 id={fontTitle}>Fonts in this document</h3>
      {#if !checking&&!fontError&&affected.size>0}
        <Button variant="secondary" onclick={fonts}>Add source fonts</Button>
      {/if}
    </div>
    {#if checking}
      <FeedbackState state="loading" title="Checking fonts…" density="inline"/>
    {:else if fontError}
      <FeedbackState state="error" title="Fonts could not be checked" description="Reopen the import report to try again." density="inline"/>
    {:else if audit.length}
      <ul class="font-audit">
        {#each inventory as {font, issues} (font.family)}
          {@const weights = [...font.weights].sort((a,b)=>a-b).join(' / ')}
          <li>
            <strong>{font.family}</strong>
            <span data-font-status={font.status}>
              {#if issues.length}<AlertTriangle size={14} aria-hidden="true"/>{/if}
              {({embedded:'Embedded in document',loaded:'Web font loaded',local:'Available on this device',missing:'Missing · Using a fallback',partial:'Incomplete embedded font'})[font.status]}
            </span>
            {#if font.pages.length > 8}
              <details class="font-usage">
                <summary>Used on {countLabel(font.pages.length,'slide')} · {font.weights.length===1?'Weight':'Weights'} {weights}</summary>
                <small>Slides {font.pages.join(', ')}</small>
              </details>
            {:else}
              <small>Used on {font.pages.length===1?'slide':'slides'} {font.pages.join(', ')} · {font.weights.length===1?'Weight':'Weights'} {weights}</small>
            {/if}
            {#each issues as {weight, pages} (weight)}
              {@const target = `${font.family}, weight ${weight}`}
              <div class="font-issue">
                <span>Missing weight {weight}</span>
                {#if pages.length <= 3}
                  {#each pages as page}
                    <Button variant="secondary" size="sm" aria-label={`Slide ${page} · Review ${target}`} onclick={()=>reviewPage(page)}>
                      Slide {page}<ArrowUp size={14} aria-hidden="true"/>
                    </Button>
                  {/each}
                {:else}
                  <form onsubmit={submitPage}>
                    <select class="ui-property-input" name="page" aria-label={`Affected slides for ${target}`}>
                      {#each pages as page}<option value={page}>Slide {page}</option>{/each}
                    </select>
                    <Button variant="secondary" type="submit" aria-label={`Review slide · ${target}`}>Review slide</Button>
                  </form>
                {/if}
              </div>
            {/each}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="hint">This document has no editable text fonts.</p>
    {/if}
  </section>
</div>

<style>
  .fidelity-workspace{display:grid;gap:16px;min-width:0}
  .review-controls{--comparison-height:var(--ctl-md);display:grid;grid-template-columns:minmax(0,1fr) minmax(212px,1fr);align-items:end;gap:16px}
  .review-controls .field-label,.review-opacity{margin:0}
  .review-controls select{height:max(var(--comparison-height),calc(1lh + 16px))}
  .review-origin{display:flex;align-items:baseline;gap:8px;overflow-wrap:anywhere}
  .review-origin>span:first-child{flex:none;white-space:nowrap;font-weight:var(--ui-weight-medium)}
  .review-origin>span+span{min-width:0}
  .review-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
  .review-pair figure{display:grid;gap:8px;margin:0;min-width:0}
  .review-pair figcaption{font-size:var(--ui-label);font-weight:var(--ui-weight-medium)}
  .review-preview{overflow:hidden;border:1px solid var(--border-default);border-radius:var(--r-item);background:var(--surface-sunken)}
  .review-overlay{position:relative}
  .review-source-layer{position:absolute;inset:0;pointer-events:none;forced-color-adjust:none}
  .review-source-layer :global(img){display:block;width:100%;height:100%;object-fit:contain}
  .review-opacity>span{display:flex;justify-content:space-between;gap:12px}
  .review-opacity input{width:100%}
  .review-warnings,.font-audit{list-style:none;padding:0;margin:0}
  .review-warnings{display:grid;gap:8px;font-size:var(--ui-label)}
  .review-warnings li,.font-audit li>span{display:flex;align-items:start;gap:8px;overflow-wrap:anywhere}
  .review-warnings :global(svg),.font-audit :global(svg){flex:none;margin-top:2px}
  .review-warnings li,.font-audit :is([data-font-status="missing"],[data-font-status="partial"]){color:var(--warning-text)}
  .review-fonts{display:grid;gap:12px;padding-top:16px;border-top:1px solid var(--border-subtle);min-width:0}
  .review-font-heading{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 16px}
  .review-font-heading h3,.review-fonts>p{margin:0}
  .font-audit li{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:4px 16px;padding:12px 0;border-top:1px solid var(--border-subtle);font-size:var(--ui-text);overflow-wrap:anywhere}
  .font-audit small,.font-usage,.font-issue{grid-column:1/-1;font-size:var(--ui-label);color:var(--text-secondary)}
  .font-usage summary{width:fit-content;padding-block:6px}
  .font-issue,.font-issue form{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
  .font-issue{padding-top:4px;color:var(--text-primary)}
  .font-issue>span{margin-inline-end:auto}
  .font-issue select{width:auto;max-width:100%}
  .review-controls{scroll-margin-top:12px}
  @media(max-width:760px){.review-controls{--comparison-height:48px}}
  @media(max-width:600px){
    .review-controls,.review-pair,.font-audit li{grid-template-columns:minmax(0,1fr)}
  }
  @media(forced-colors:active){
    .review-preview,.review-fonts,.font-audit li{border-color:CanvasText}
  }
</style>
