<script module lang="ts">
  import type {CropBox} from '../core/image-crop';
  type CropDraft={id:string;frame:CropBox;image:CropBox;size:{w:number;h:number}};
  // One transient canvas operation, shared with the inspector. Nothing here
  // is part of the document or its history.
  export const cropPreview=$state<{value?:CropDraft}>({});
</script>

<script lang="ts">
  import {Crop} from '@lucide/svelte';
  import type {SlideElement} from '../core/model';
  let {element,draft}:{element:SlideElement;draft:CropDraft}=$props();
  const frame=$derived(draft.frame),image=$derived(draft.image);
</script>

<section class="panel-section crop-preview" data-image-crop aria-label="Crop preview">
  <h3><Crop size={16} aria-hidden="true"/>Crop preview</h3>
  <div class="crop-result" style:transform={`scale(${element.flipX?-1:1},${element.flipY?-1:1})`} style:aspect-ratio={frame.w/frame.h} style:max-width={252*frame.w/frame.h+'px'}>
    <img src={element.src} alt={element.name} draggable="false"
      style:width={100*image.w/frame.w+'%'} style:height={100*image.h/frame.h+'%'}
      style:left={100*(image.x-frame.x)/frame.w+'%'} style:top={100*(image.y-frame.y)/frame.h+'%'}/>
  </div>
  <dl>
    <div><dt>Frame</dt><dd>{Math.round(frame.w)} × {Math.round(frame.h)} px</dd></div>
    <div><dt>Original</dt><dd>{draft.size.w} × {draft.size.h} px</dd></div>
  </dl>
  <p>Drag the image to reposition it. Drag the frame handles to crop or the circles to zoom.</p>
  <dl>
    <div><dt>Keep proportions</dt><dd><kbd>Shift</kbd> + drag</dd></div>
    <div><dt>Crop from center</dt><dd><kbd>Alt</kbd> + drag</dd></div>
    <div><dt>Cancel crop</dt><dd><kbd>Esc</kbd></dd></div>
  </dl>
</section>
<style>
  .crop-preview {display:flex;flex-direction:column;gap:16px;padding-block:20px}
  .crop-preview h3 {display:flex;align-items:center;gap:8px;margin:0;font-size:var(--ui-text)}
  .crop-preview h3 :global(svg){width:var(--workspace-icon,16px);height:var(--workspace-icon,16px)}
  .crop-result {width:100%;flex:none;position:relative;margin:auto;overflow:hidden;border-radius:var(--r-item);background:var(--field-surface)}
  .crop-result img {position:absolute;display:block;max-width:none;pointer-events:none}
  dl,dd,.crop-preview p {margin:0;font-size:var(--ui-label);line-height:var(--ui-line-reading)}
  dl {display:grid;gap:8px}
  dl div {display:flex;gap:4px 8px;align-items:center;justify-content:space-between;flex-wrap:wrap}
  dt,.crop-preview p {color:var(--text-secondary)}
  dd {font-variant-numeric:tabular-nums}
  kbd {font:inherit;padding:2px 6px;border-radius:var(--r-item);background:var(--field-surface)}
</style>
