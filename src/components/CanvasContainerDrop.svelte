<script lang="ts">
  import type {CanvasDrop} from '../core/canvas-container-move';
  import {uiPresence} from '../ui-motion';
  let {drop,scale,page}:{drop:CanvasDrop;scale:number;page:{width:number;height:number}}=$props();
  const box=$derived(drop.box??{x:0,y:0,w:page.width,h:page.height});
  let badgeHeight=$state(0);
  const compact=$derived(page.width*scale<160||page.height*scale<90);
  const positionLabel={before:'Insert before',after:'Insert after',inside:'Place inside'};
  const label=$derived(compact ? drop.reason ? 'Drop blocked' : positionLabel[drop.drop.position] : drop.reason??drop.label);
  const inset=$derived(Math.min(8/scale,page.width/4,page.height/4));
  const badgeWidth=$derived(Math.min(260/scale,page.width-2*inset));
  const availableHeight=$derived(page.height-2*inset);
  const x=$derived(Math.max(inset,Math.min(box.x,page.width-badgeWidth-inset)));
  const y=$derived.by(()=>{
    const gap=6/scale,above=box.y-badgeHeight-gap,below=box.y+box.h+gap;
    if(above>=inset)return Math.min(above,page.height-badgeHeight-inset);
    if(below+badgeHeight<=page.height-inset)return below;
    return inset;
  });
  function measureBadge(node:HTMLElement){
    const update=()=>{badgeHeight=node.offsetHeight;};
    const observer=new ResizeObserver(update);
    observer.observe(node);
    update();
    return {destroy:()=>observer.disconnect()};
  }
</script>
<div class="drop" in:uiPresence={{y:0}} class:compact class:invalid={Boolean(drop.reason)} data-container-drop={drop.parent??'slide'} data-drop-position={drop.drop.position} aria-hidden="true" style:--u="{1/scale}px">
  <div class="boundary" style:left="{box.x}px" style:top="{box.y}px" style:width="{box.w}px" style:height="{box.h}px"></div>
  {#if drop.line&&!drop.reason}<svg width={page.width} height={page.height}><line x1={drop.line.x1} y1={drop.line.y1} x2={drop.line.x2} y2={drop.line.y2}/><circle cx={drop.line.x1} cy={drop.line.y1} r={3/scale}/><circle cx={drop.line.x2} cy={drop.line.y2} r={3/scale}/></svg>{/if}
  <div class="badge" use:measureBadge style:left="{x}px" style:top="{y}px" style:max-width="{badgeWidth}px" style:max-height="{availableHeight}px">{label}</div>
</div>
<style>
  .drop{position:absolute;inset:0;pointer-events:none;z-index:45;color:var(--canvas-selection)}
  .invalid{color:var(--warning-text)}
  .boundary{position:absolute;border:calc(2*var(--u)) dashed currentColor;background:color-mix(in srgb,currentColor 5%,transparent);box-sizing:border-box}
  svg{position:absolute;inset:0;overflow:visible}line{stroke:currentColor;stroke-width:calc(3*var(--u))}circle{fill:currentColor}
  .badge{position:absolute;box-sizing:border-box;padding:calc(5*var(--u)) calc(8*var(--u));border:var(--u) solid currentColor;border-radius:calc(4*var(--u));background:var(--surface-overlay);color:var(--text-primary);font:calc(12*var(--u))/1.4 var(--font-ui);overflow:hidden;overflow-wrap:anywhere;box-shadow:var(--shadow-floating)}
  .compact .badge{padding:calc(2*var(--u)) calc(5*var(--u))}
  .invalid .boundary{border-style:dotted}
  .invalid .badge{border-color:var(--warning-border);color:var(--warning-text)}
  @media(forced-colors:active){
    .drop{color:Highlight}
    .invalid{color:CanvasText}
    .boundary{background:none;filter:drop-shadow(var(--u) var(--u) Canvas)}
    .badge,.invalid .badge{background:Canvas;color:CanvasText;border-color:CanvasText}
  }
</style>
