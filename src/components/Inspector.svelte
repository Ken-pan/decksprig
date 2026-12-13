<script lang="ts">
  import '../desktop-inspector.css';
  import {inspectorViewport} from '../inspector-viewport';
  import {rememberPanelScroll} from '../panel-scroll.svelte';
  import {slideLabel} from '../core/slide-label';
  import { editor } from '../core/editor.svelte';
  import type {TextRole} from '../core/design-system-schema';
  import type { SlideElement } from '../core/model';
  import AsyncFeature from './AsyncFeature.svelte';
  import ImageCropPreview,{cropPreview} from './ImageCropPreview.svelte';
  import LayerBrowser from './LayerBrowser.svelte';
  import SlideStyles from './SlideStyles.svelte';
  import PageLayoutControls from './PageLayoutControls.svelte';
  import { fontStack } from '../core/font-stack';
  import { deckDesignSystem } from '../core/deck-design-system';
  import { Button, IconButton } from './ui';
  import { BookOpen, PanelTop, LayoutTemplate, ChevronRight, ChevronDown, Layers, Maximize2, Minimize2 } from '@lucide/svelte';
  let {active=true,view=$bindable<'properties'|'layers'>('properties'),onfonts,onresources,onprototype,ondraw,onreference,onlayout,ondeckstyles,onpageelements,onviewchange,layoutDisabled=false}: {active?:boolean;view?: 'properties'|'layers';onfonts:()=>void;ondraw?:()=>void;onresources?:(replaceId?:string)=>void;onprototype?:(element:SlideElement)=>void;onreference?:()=>void;onlayout?:()=>void;onpageelements?:()=>void;ondeckstyles?:(role?:TextRole)=>void;onviewchange?:(value:'properties'|'layers')=>void;layoutDisabled?:boolean}=$props();
  let enlarged=$state(false);
  const layersOnly=$derived(enlarged&&view==='layers'&&!editor.sourceMode);
  let properties=$state<HTMLDivElement>();
  const propertyScope=$derived(JSON.stringify([editor.deck?.id,editor.activeId,editor.selectedGroup,editor.selected]));
  rememberPanelScroll(()=>active&&!layersOnly,()=>propertyScope,()=>[properties]);
  // Start each new selection at Layout. Edits to the current selection keep its position.
  $effect(()=>{
    propertyScope;
    if(properties)properties.scrollTop=0;
  });
  let e=$derived(editor.selection.find(e=>!e.locked)??editor.selection[0]);
  let currentStyle=$derived(editor.deck ? deckDesignSystem(editor.deck) : undefined);
  function changeView(value:string){view=value as typeof view;onviewchange?.(view);}
</script>
<div class="inspector-content">
  <div bind:this={properties} class="inspector-properties" use:inspectorViewport hidden={layersOnly} inert={layersOnly}>
  {#if editor.sourceMode && editor.slide?.source?.render}
    <div class="panel-section reference-summary"><BookOpen size={20} /><h3>Source reference</h3><p class="hint">{editor.slide.source.provider} · {slideLabel(editor.deck?.slides.findIndex(s=>s.id===editor.slide?.id)??0)}</p><p class="hint">Switch to Editable version to make changes.</p><Button variant="secondary" onclick={onreference}>View import report</Button></div>
  {:else if e && editor.croppingId===e.id && cropPreview.value?.id===e.id}
    <ImageCropPreview element={e} draft={cropPreview.value}/>
  {:else if e}
    {#if e.pageElement}<div class="page-element-entry"><Button variant="secondary" disabled={layoutDisabled} onclick={onpageelements}><PanelTop size={16} />Slide details</Button></div>{/if}
    <AsyncFeature feature="object-inspector" props={{active,onfonts,onresources,onprototype,ondraw,onstyles:ondeckstyles}} />
  {:else if editor.slide}
    <section class="panel-section slide-properties">
      <div class="section-label">
        <h3>{slideLabel(editor.deck?.slides.findIndex(slide => slide.id === editor.activeId) ?? 0)}</h3>
        <span>{editor.deck?.width} × {editor.deck?.height}</span>
      </div>
      <SlideStyles/>
      <Button class="property-link" disabled={layoutDisabled} onclick={onpageelements}>
        <PanelTop size={16} /><span>Slide details</span><ChevronRight size={14} />
      </Button>
    </section>
    <section class="panel-section slide-layout-section">
      <h3>Layout</h3>
      <PageLayoutControls disabled={layoutDisabled} />
      <Button class="property-link" disabled={layoutDisabled} onclick={onlayout}>
        <LayoutTemplate size={16} /><span>Layout suggestions</span><ChevronRight size={14} />
      </Button>
    </section>
    {#if currentStyle}
      {@const {name, colors, typography} = currentStyle}
      {@const fonts = [...new Set([typography.title.fontFamily, typography.body.fontFamily])].join(' · ')}
      <section class="panel-section document-style-section">
        <div class="section-label"><h3>Document style</h3><span>All slides</span></div>
        <Button variant="secondary" class="current-style" disabled={layoutDisabled} onclick={()=>ondeckstyles?.()}>
          <span aria-hidden="true" class="style-specimen" style:background={colors.background} style:color={colors.ink}
            style:font-family={fontStack(typography.title.fontFamily)} style:font-weight={typography.title.fontWeight}>Aa</span>
          <span class="current-style-info"><span><span class="sr-only">Document styles · </span>{name}</span><small>{fonts}</small></span>
          <ChevronRight size={14} aria-hidden="true" />
          <span class="current-style-colors" aria-hidden="true">
            {#each [colors.ink, colors.accent, colors.muted, colors.line, colors.surface, colors.background] as color}
              <span style:background={color}></span>
            {/each}
          </span>
        </Button>
      </section>
    {/if}
  {/if}

  </div>
  {#if !editor.sourceMode}
    <section class="inspector-layers" class:layersOnly class:expanded={view==='layers'} aria-label="Layers">
      <div class="layers-heading">
      <button class="layers-disclosure" aria-expanded={view==='layers'} aria-controls="inspector-slide-layers" onclick={()=>{enlarged=false;changeView(view==='layers'?'properties':'layers');}}>
        <Layers size={16} aria-hidden="true" /><span>Layers</span><small>{editor.slide?.elements.filter(e=>!e.designPattern).length||0}</small><ChevronDown size={14} aria-hidden="true" />
      </button>
      {#if view==='layers'}
        <IconButton size="sm" label={layersOnly?'Restore properties':'Expand layers panel'} title={layersOnly?'Restore properties':'Expand layers panel'} aria-controls="inspector-slide-layers" aria-expanded={layersOnly} onclick={()=>enlarged=!enlarged}>
          {#if layersOnly}<Minimize2 size={16}/>{:else}<Maximize2 size={16}/>{/if}
        </IconButton>
      {/if}
      </div>
      <div id="inspector-slide-layers" class="inspector-layer-content" hidden={view!=='layers'} inert={view!=='layers'}>
        {#if view==='layers'}<LayerBrowser {active} disabled={layoutDisabled}/>{/if}
      </div>
    </section>
  {/if}
</div>
<style>
  .inspector-content{container-type:inline-size}.page-element-entry{padding:12px}.page-element-entry :global(button){width:100%;justify-content:flex-start}
  .inspector-properties{overscroll-behavior:contain;scroll-padding:12px}
  .inspector-properties:has(:global(.object-summary)){scroll-padding-top:calc(3rem + 24px)}
  .slide-properties, .reference-summary, .slide-layout-section, .document-style-section {
    gap: var(--space-3);
    padding: var(--space-4) var(--space-3);
  }
  .slide-layout-section { gap: var(--space-1); padding-block: var(--space-3) var(--space-2); }
  .slide-layout-section h3 { margin: 0 0 4px; }
  .slide-properties { padding-bottom: var(--space-2); }
  .slide-layout-section > :global(button), .slide-properties > :global(.property-link) {
    justify-content: flex-start;
    text-align: left;
    padding-inline: 8px;
    width: 100%;
    gap: var(--space-2);
    white-space: normal;
  }
  .inspector-properties :global(.property-link > span) { flex: 1; }
  .slide-layout-section > :global(button > svg), .slide-properties > :global(.property-link > svg),
  .document-style-section :global(.current-style > svg) { flex: none; color: var(--text-secondary); }
  .document-style-section :global(.current-style) {
    display: grid;
    grid-template-columns: auto minmax(0,1fr) auto;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3);
    width: 100%;
    height: auto;
    text-align: left;
    white-space: normal;
  }
  .style-specimen {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: var(--r-item);
    border: 1px solid var(--border-default);
    font-size: 22px;
    line-height: 1;
    overflow: hidden;
  }
  .current-style-info { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; font-weight: var(--ui-weight-medium); }
  .current-style-info small { font-size: var(--ui-meta); font-weight: var(--ui-weight-normal); color: var(--text-secondary); }
  .current-style-colors { grid-column: 1 / -1; display: flex; overflow: hidden; height: 12px; border: 1px solid var(--border-default); border-radius: var(--r-item); }
  .current-style-colors span { flex: 1; }
  @container (max-width: 13rem) {
    .style-specimen { display: none; }
    .document-style-section :global(.current-style) { grid-template-columns: minmax(0,1fr) auto; }
  }
  .inspector-layers{display:flex;flex-direction:column;flex:none;min-height:0;border-top:1px solid var(--border-subtle)}
  .inspector-layers.expanded{height:45%;min-height:140px;max-height:60%}
  .inspector-properties[hidden]{display:none}
  .inspector-layers.layersOnly{height:100%;max-height:100%;border-top:0}
  .layers-heading{display:flex;flex:none;align-items:center;padding-right:8px;gap:4px}
  .layers-disclosure{display:flex;align-items:center;gap:8px;min-width:0;min-height:44px;padding:8px 4px 8px 12px;text-align:left;font-size:var(--ui-label);flex:1}
  .layers-disclosure>span{flex:1;font-weight:var(--ui-weight-medium)}
  .layers-disclosure>small{font-size:var(--ui-meta);font-variant-numeric:tabular-nums;color:var(--text-secondary)}
  .layers-disclosure :global(svg){flex:none;color:var(--text-secondary)}
  .expanded .layers-disclosure>:global(svg:last-child){rotate:180deg}
  .layers-disclosure:focus-visible{outline-offset:-2px}
  .inspector-layer-content{display:flex;flex:1;min-height:0;overflow:hidden;container:layer-area / size}
  .inspector-layer-content[hidden]{display:none}
  @media(max-height:520px){.inspector-properties:has(:global(.object-summary)){scroll-padding-top:12px}}
  @media(max-width:760px),(pointer:coarse){
    .inspector-layers.expanded{height:55%;min-height:0;max-height:65%}
    .inspector-properties :global(select),.inspector-properties :global(.font-trigger){min-height:var(--property-control-height)}
    .inspector-properties :global(.ui-button){min-height:44px}
  }
  @media(max-width:760px){
    :global(.editor-app .workspace:not(.inspector-expanded) .property-panel):has(.inspector-layers.expanded){height:clamp(232px,calc(var(--ui-viewport-height)*.48),390px)}
    .inspector-layers.expanded{height:auto;max-height:none;flex:1}
    .inspector-content:has(.inspector-layers.expanded) .inspector-properties{display:none}
  }
</style>
