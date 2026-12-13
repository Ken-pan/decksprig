<script lang="ts">
  import {MediaQuery} from 'svelte/reactivity';
  import {X} from '@lucide/svelte';
  import {insertLabels, insertionSizeLabel, type InsertTool} from '../core/insertion';
  import type {Deck, SlideElement} from '../core/model';
  import type {DeckBlock} from '../core/deck-blocks';
  import {isGraphicBackground} from '../core/resource-purpose';
  import Button from './ui/Button.svelte';

  let {tool,deck,block,image,imagePlaced,imageTotal,readout,adjusted,oncancel}: {
    tool:InsertTool; deck:Deck; block:DeckBlock|null; image:SlideElement|null;
    imagePlaced:number; imageTotal:number; readout:string; adjusted:boolean; oncancel:()=>void;
  }=$props();
  const desktop=new MediaQuery('(pointer:fine)');
  const areaFill=$derived(isGraphicBackground(image?.resource?.id));
  const label=$derived(areaFill?'Area fill':image?.resource?.kind==='icon'?'Icon':
    image?.resource?.kind==='illustration'?'Illustration':block?.name??insertLabels[tool]);
  const instruction=$derived(areaFill?'Drag to fill an area · Click for default size':
    tool==='text'?'Click to type · Drag to set width':'Click to place · Drag to size');
  const nominal=$derived(insertionSizeLabel(tool,deck,block??image??undefined).split(' · '));
  const detail=$derived(adjusted?'Kept inside page':nominal[1]);
</script>

{#if desktop.current}
  <span class="sr-only" role="status">{label} {image?.name??''} {imageTotal>1?`${imagePlaced+1} of ${imageTotal}`:''} · {nominal[0]} · {instruction} · Esc to cancel</span>
{:else}
<div class="insertion-status">
  <div class="insertion-context" role="status">
    {#if image}<img class="insertion-thumbnail" src={image.src} alt=""/>{/if}
    <div class="insertion-copy">
      <strong>{label}</strong>
      {#if image}<small title={image.name}>{imageTotal>1?`${imagePlaced+1} of ${imageTotal} · `:''}{image.name}</small>{/if}
    </div>
  </div>
  <span class="insertion-readout">{readout || nominal[0]}</span>
  <Button aria-label="Cancel insertion" title="Cancel placement · Esc" onclick={oncancel}><X size={16} aria-hidden="true"/>Cancel</Button>
  <div class="insertion-guidance">
    <span>{instruction}</span>
    <small class="insertion-adjustment" class:visible={Boolean(detail)}>{detail ?? '\u00a0'}</small>
  </div>
</div>
{/if}

<style>
  .insertion-status{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,16ch) auto;align-items:center;gap:2px 12px;flex:none;width:min(640px,calc(100% - 32px));margin:0 auto;padding:4px 12px 8px;background:var(--surface-chrome);border:1px solid var(--border-default);border-radius:var(--r-control);color:var(--text-secondary);font-size:var(--ui-label);line-height:var(--ui-line-control)}
  .insertion-context{display:flex;align-items:center;gap:8px;min-width:0}
  .insertion-copy{display:grid;min-width:0;gap:2px;overflow-wrap:anywhere}
  .insertion-copy strong{font-weight:var(--ui-weight-medium);color:var(--text-primary)}
  .insertion-copy small{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:var(--ui-meta)}
  .insertion-thumbnail{width:32px;height:32px;object-fit:contain;flex:none}
  .insertion-readout{font-variant-numeric:tabular-nums;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .insertion-guidance{grid-column:1/-1;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:2px 8px}
  .insertion-adjustment{visibility:hidden;inline-size:16ch;white-space:nowrap;font-size:var(--ui-meta);text-align:end}
  .insertion-adjustment.visible{visibility:visible}
  .insertion-status :global(button){min-height:44px}
  @container (max-width:560px){
    .insertion-status{grid-template-columns:minmax(0,1fr) auto;gap:2px 8px}
    .insertion-context{grid-area:1/1}
    .insertion-status :global(button){grid-area:1/2;justify-self:end}
    .insertion-readout{grid-area:2/1}
    .insertion-adjustment{grid-area:2/2}
    .insertion-guidance{display:contents}
    .insertion-guidance>span{grid-area:3/1/3/-1}
  }
  @media (forced-colors:active){
    .insertion-status{border-color:CanvasText}
    .insertion-thumbnail{forced-color-adjust:none}
  }
</style>
