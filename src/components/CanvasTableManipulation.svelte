<script lang="ts">
  import {onMount,tick} from 'svelte';
  import type {SlideElement} from '../core/model';
  import type {CellRange} from '../core/table-grid';
  import {cellBounds} from '../core/table-grid';
  import {tablePresentation} from '../core/table-rendering';
  import {autofillTableRange,reorderTableAxis,tableAxisBlock,tableAxisDropAllowed,type TableAxis} from '../core/table-manipulation';
  import {editor} from '../core/editor.svelte';
  import {holdPointerCursor} from '../pointer-cursor';
  let {element,root,scale,range,onrange,onapply,onstatus,onpreview,onmenu}:{element:SlideElement;root:HTMLElement;scale:number;range?:CellRange;onrange:(range:CellRange,axis?:TableAxis)=>void;onapply:(patch:Partial<SlideElement>,revision:number)=>boolean;onstatus:(status:string)=>void;onpreview:(element:SlideElement|null)=>void;onmenu:(axis:TableAxis,anchor:HTMLElement,event?:MouseEvent)=>void}=$props();
  let overlay=$state<HTMLDivElement>(),fillHandle=$state<HTMLButtonElement>(),heights=$state<number[]>([]),gesture=$state<Gesture|null>(null),drop=$state<number|null>(null),fill=$state<CellRange|null>(null),message=$state('');
  let release:(()=>void)|undefined,rowRailVisible=$state(true),columnRailVisible=$state(true);
  let focusedRow=$state<number>(),focusedColumn=$state<number>();
  const p=$derived(tablePresentation(element)),b=$derived(range?cellBounds(range):undefined);
  const xs=$derived([0,...p.widths.map((_,i)=>p.widths.slice(0,i+1).reduce((a,v)=>a+v,0)*element.w)]),ys=$derived([0,...heights.map((_,i)=>heights.slice(0,i+1).reduce((a,v)=>a+v,0))]);
  const rowStop=$derived(Math.min(heights.length-1,focusedRow??b?.top??0));
  const columnStop=$derived(Math.min(p.widths.length-1,focusedColumn??b?.left??0));
  const allRows=$derived(b?.top===0&&b.bottom===heights.length-1);
  const allColumns=$derived(b?.left===0&&b.right===p.widths.length-1);
  const tinySingleCell=$derived(Boolean(b&&b.left===b.right&&b.top===b.bottom&&(xs[b.right+1]-xs[b.left])*scale<44&&(ys[b.bottom+1]-ys[b.top])*scale<44));
  $effect(()=>{if(tinySingleCell&&range&&fillHandle&&matchMedia('(pointer:coarse)').matches&&(document.activeElement===fillHandle||document.activeElement===document.body))focusCells(range);});
  type Gesture={id:number;node:HTMLElement;revision:number;deckId:string;slideId:string;kind:'fill'|TableAxis;x:number;y:number;cx:number;cy:number;scale:number;viewportWidth:number;viewportHeight:number;base:SlideElement;source:CellRange;start:number;end:number;active:boolean};
  function measure(){if(gesture)return;heights=Array.from(root.querySelectorAll<HTMLTableRowElement>('.slide-table tr'),row=>row.offsetHeight);const rect=root.getBoundingClientRect(),stage=root.closest('.canvas-stage')?.getBoundingClientRect(),slide=root.closest('.slide-render')?.getBoundingClientRect(),coarse=matchMedia('(pointer:coarse)').matches;rowRailVisible=heights.every(h=>h*scale>=(coarse?44:20))&&(!coarse||rect.left-48>=Math.max(12,stage?.left??0,slide?.left??0));columnRailVisible=p.widths.every(w=>w*element.w*scale>=(coarse?44:28))&&(!coarse||rect.top-48>=Math.max(12,stage?.top??0,slide?.top??0));}
  function valid(g:Gesture){return editor.deck?.id===g.deckId&&editor.slide?.id===g.slideId&&editor.deck?.revision===g.revision&&!element.locked&&scale===g.scale&&innerWidth===g.viewportWidth&&innerHeight===g.viewportHeight;}
  function reset(){const g=gesture;gesture=null;drop=null;fill=null;message='';onpreview(null);release?.();release=undefined;if(g?.node.hasPointerCapture(g.id))g.node.releasePointerCapture(g.id);}
  function focusCells(source:CellRange){void tick().then(()=>{if(root.isConnected)root.querySelector<HTMLElement>(`[data-table-row="${source.anchor.row}"][data-table-column="${source.anchor.column}"]`)?.focus({preventScroll:true});});}
  function focusHeader(axis:TableAxis,index:number){
    void tick().then(()=>overlay?.querySelector<HTMLElement>(`[data-axis="${axis}"][data-index="${index}"]`)?.focus({preventScroll:true}));
  }
  function axisRange(axis:TableAxis,index:number,keepRange=true):CellRange{
    const selected=keepRange&&b&&(axis==='row'?b.left===0&&b.right===p.widths.length-1&&index>=b.top&&index<=b.bottom:b.top===0&&b.bottom===heights.length-1&&index>=b.left&&index<=b.right),block=tableAxisBlock(element,axis,selected?(axis==='row'?b!.top:b!.left):index,selected?(axis==='row'?b!.bottom:b!.right):index);
    return {anchor:{row:axis==='row'?block.start:0,column:axis==='column'?block.start:0},head:{row:axis==='row'?block.end:heights.length-1,column:axis==='column'?block.end:p.widths.length-1}};
  }
  function start(event:PointerEvent,kind:'fill'|TableAxis,index=0){
    if(!event.isPrimary||event.button!==0||gesture||element.locked)return;event.preventDefault();event.stopPropagation();measure();if(event.pointerType==='touch'&&kind!=='fill'){const rect=root.getBoundingClientRect(),angle=element.rotation*Math.PI/180,dx=(event.clientX-rect.left-rect.width/2)/scale,dy=(event.clientY-rect.top-rect.height/2)/scale,point=kind==='row'?(-dx*Math.sin(angle)+dy*Math.cos(angle))*(element.flipY?-1:1)+element.h/2:(dx*Math.cos(angle)+dy*Math.sin(angle))*(element.flipX?-1:1)+element.w/2,coords=kind==='row'?ys:xs;index=closest(coords.slice(0,-1).map((v,i)=>(v+coords[i+1])/2),point);}const focusNode=kind==='fill'?event.currentTarget as HTMLElement:overlay?.querySelector<HTMLElement>(`[data-axis="${kind}"][data-index="${index}"]`);focusNode?.focus({preventScroll:true});
    const source=kind==='fill'?range:axisRange(kind,index);if(!source)return;
    onrange(source,kind==='fill'?undefined:kind);const box=cellBounds(source),rect=root.getBoundingClientRect(),node=overlay!;
    gesture={id:event.pointerId,node,revision:editor.deck!.revision,deckId:editor.deck!.id,slideId:editor.slide!.id,kind,x:event.clientX,y:event.clientY,cx:rect.left+rect.width/2,cy:rect.top+rect.height/2,scale,viewportWidth:innerWidth,viewportHeight:innerHeight,base:element,source,start:kind==='column'?box.left:box.top,end:kind==='column'?box.right:box.bottom,active:false};
    node.setPointerCapture(event.pointerId);release=holdPointerCursor(kind==='fill'?'crosshair':'grabbing');
  }
  function local(event:PointerEvent,g:Gesture){const angle=g.base.rotation*Math.PI/180,dx=(event.clientX-g.cx)/g.scale,dy=(event.clientY-g.cy)/g.scale;return {x:(dx*Math.cos(angle)+dy*Math.sin(angle))*(g.base.flipX?-1:1)+g.base.w/2,y:(-dx*Math.sin(angle)+dy*Math.cos(angle))*(g.base.flipY?-1:1)+g.base.h/2};}
  function closest(values:number[],point:number){return values.reduce((best,v,i)=>Math.abs(v-point)<Math.abs(values[best]-point)?i:best,0);}
  function move(event:PointerEvent){
    const g=gesture;if(!g||event.pointerId!==g.id)return;event.preventDefault();event.stopPropagation();if(!valid(g)){reset();return;}
    if(!g.active&&Math.hypot(event.clientX-g.x,event.clientY-g.y)<(event.pointerType==='touch'?8:4))return;g.active=true;const point=local(event,g);
    if(g.kind==='fill'){
      const source=cellBounds(g.source),row=Math.max(0,Math.min(heights.length-1,ys.findIndex((v,i)=>i>0&&v>point.y)-1)),column=Math.max(0,Math.min(p.widths.length-1,xs.findIndex((v,i)=>i>0&&v>point.x)-1));
      const r=point.y>=ys.at(-1)!?heights.length-1:row,c=point.x>=xs.at(-1)!?p.widths.length-1:column,vertical=Math.max(ys[source.top]-point.y,point.y-ys[source.bottom+1],0)>=Math.max(xs[source.left]-point.x,point.x-xs[source.right+1],0);
      fill={anchor:{row:vertical?Math.min(source.top,r):source.top,column:vertical?source.left:Math.min(source.left,c)},head:{row:vertical?Math.max(source.bottom,r):source.bottom,column:vertical?source.right:Math.max(source.right,c)}};
      try{const patch=autofillTableRange(g.base,g.source,fill,event.altKey),end=cellBounds(fill),last=patch.cells[end.bottom]?.[end.right]??'';onpreview({...g.base,...patch});message=`${event.altKey?'Copy':'Fill'} → ${last||'blank'} · Release to apply`;onstatus('');}catch(error){onpreview(null);message=(error as Error).message;}
    }else{
      const coords=g.kind==='row'?ys:xs,pointAxis=g.kind==='row'?point.y:point.x;
      const allowed=coords.map((_,i)=>i).filter(i=>tableAxisDropAllowed(g.base,g.kind as TableAxis,i)&&!(g.kind==='row'&&p.headerRow&&(g.start===0||i===0)));
      if(!allowed.length){message='The header stays at the top.';drop=null;return;}
      drop=allowed[closest(allowed.map(i=>coords[i]),pointAxis)];message=drop>=g.start&&drop<=g.end+1?'Keep current order':`Move ${g.kind}${g.end>g.start?'s':''} ${g.start+1}${g.end>g.start?'–'+(g.end+1):''} ${drop===coords.length-1?'to end':'before '+(drop+1)}`;
    }
  }
  function finish(event:PointerEvent){const g=gesture;if(!g||g.id!==event.pointerId)return;event.preventDefault();event.stopPropagation();const target=fill,boundary=drop,allowed=valid(g),active=g.active;reset();if(!allowed)return;
    try{if(active&&g.kind==='fill'&&target){if(onapply(autofillTableRange(g.base,g.source,target,event.altKey),g.revision)){onrange(target);focusCells(target);onstatus('Filled cells · Undo available');}}
    else if(active&&g.kind!=='fill'&&boundary!==null){const result=reorderTableAxis(g.base,g.kind,g.start,g.end,boundary);if(onapply({cells:result.cells,tableStyle:result.tableStyle},g.revision)){onrange({anchor:{row:g.kind==='row'?result.start:0,column:g.kind==='column'?result.start:0},head:{row:g.kind==='row'?result.start+result.count-1:heights.length-1,column:g.kind==='column'?result.start+result.count-1:p.widths.length-1}},g.kind);focusHeader(g.kind,result.start);onstatus('Reordered · Undo available');}}}catch(error){onstatus((error as Error).message);}
  }
  function headerKey(event:KeyboardEvent,axis:TableAxis,index:number){
    if(event.isComposing)return;
    if(event.key==='Escape'||event.key==='F6'&&!event.shiftKey&&!event.altKey&&!event.ctrlKey&&!event.metaKey){
      event.preventDefault();
      event.stopPropagation();
      focusCells(range??axisRange(axis,index));
      return;
    }
    if(['Enter',' '].includes(event.key)){event.preventDefault();event.stopPropagation();onrange(axisRange(axis,index),axis);onmenu(axis,event.currentTarget as HTMLElement);return;}
    if(['Delete','Backspace'].includes(event.key)){onrange(axisRange(axis,index),axis);return;}
    const keys=axis==='row'?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight'];
    const boundaryKey=event.key==='Home'||event.key==='End';
    if(!keys.includes(event.key)&&!boundaryKey)return;
    if(event.altKey&&boundaryKey||event.ctrlKey||event.metaKey)return;
    event.preventDefault();event.stopPropagation();
    const forward=event.key===keys[1],count=axis==='row'?heights.length:p.widths.length;
    if(event.altKey){const source=axisRange(axis,index),box=cellBounds(source),start=axis==='row'?box.top:box.left,end=axis==='row'?box.bottom:box.right,neighbor=forward?end+1:start-1;if(neighbor<0||neighbor>=count)return;const block=tableAxisBlock(element,axis,neighbor),boundary=forward?block.end+1:block.start;if(axis==='row'&&p.headerRow&&(start===0||boundary===0))return;try{const result=reorderTableAxis(element,axis,start,end,boundary);if(onapply({cells:result.cells,tableStyle:result.tableStyle},editor.deck!.revision)){onrange({anchor:{row:axis==='row'?result.start:0,column:axis==='column'?result.start:0},head:{row:axis==='row'?result.start+result.count-1:heights.length-1,column:axis==='column'?result.start+result.count-1:p.widths.length-1}},axis);focusHeader(axis,result.start);onstatus('Reordered · Undo available');}}catch(error){onstatus((error as Error).message);}}
    else{
      const next=boundaryKey?(event.key==='Home'?0:count-1):Math.max(0,Math.min(count-1,index+(forward?1:-1)));
      onrange(axisRange(axis,next,false),axis);
      focusHeader(axis,next);
    }
  }
  $effect(()=>{scale;element.x;element.y;element.cells;element.tableStyle;void tick().then(measure);if(gesture&&!valid(gesture))reset();});
  onMount(()=>{const observer=new ResizeObserver(measure);observer.observe(root);const cancel=()=>reset();window.addEventListener('blur',cancel);window.addEventListener('resize',cancel);const key=(e:KeyboardEvent)=>{if(gesture&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();const source=gesture.kind==='fill'?gesture.source:undefined;reset();if(source)focusCells(source);}};window.addEventListener('keydown',key,true);return()=>{reset();observer.disconnect();window.removeEventListener('blur',cancel);window.removeEventListener('resize',cancel);window.removeEventListener('keydown',key,true);};});
</script>
<div bind:this={overlay} class="table-manipulation" style:--unit={`${1/scale}px`} onpointermove={move} onpointerup={finish} onpointercancel={reset} onlostpointercapture={()=>{if(gesture)reset();}} ondblclick={e=>e.stopPropagation()} role="group" aria-label="Table row, column and fill controls">
  <div class="column-headings" role="group" aria-label="Table columns" style:display={columnRailVisible?undefined:'none'}>{#each p.widths as width,i}<button data-axis="column" data-index={i} class:in-range={b&&i>=b.left&&i<=b.right} aria-pressed={Boolean(allRows&&b&&i>=b.left&&i<=b.right)} tabindex={i===columnStop?0:-1} onfocus={()=>focusedColumn=i} style:left={`${xs[i]}px`} style:width={`${width*element.w}px`} style:--col-width={`${width*element.w}px`} aria-label={`Column ${String.fromCharCode(65+i)}`} title="Click to select · Drag to reorder · Enter for actions · Alt+arrow moves" onpointerdown={e=>start(e,'column',i)} onkeydown={e=>headerKey(e,'column',i)} oncontextmenu={e=>{e.preventDefault();e.stopPropagation();onrange(axisRange('column',i),'column');onmenu('column',e.currentTarget,e);}}>{String.fromCharCode(65+i)}</button>{/each}</div>
  <div class="row-headings" role="group" aria-label="Table rows" style:display={rowRailVisible?undefined:'none'}>{#each heights as height,i}<button data-axis="row" data-index={i} class:in-range={b&&i>=b.top&&i<=b.bottom} aria-pressed={Boolean(allColumns&&b&&i>=b.top&&i<=b.bottom)} tabindex={i===rowStop?0:-1} onfocus={()=>focusedRow=i} style:top={`${ys[i]}px`} style:height={`${height}px`} style:--row-height={`${height}px`} aria-label={`Row ${i+1}`} title="Click to select · Drag to reorder · Enter for actions · Alt+arrow moves" onpointerdown={e=>start(e,'row',i)} onkeydown={e=>headerKey(e,'row',i)} oncontextmenu={e=>{e.preventDefault();e.stopPropagation();onrange(axisRange('row',i),'row');onmenu('row',e.currentTarget,e);}}>{i+1}</button>{/each}</div>
  {#if b&&ys.length>1}<div class="range-outline" style:left={`${xs[b.left]}px`} style:top={`${ys[b.top]}px`} style:width={`${xs[b.right+1]-xs[b.left]}px`} style:height={`${ys[b.bottom+1]-ys[b.top]}px`}></div><button bind:this={fillHandle} class="fill-handle" class:tiny-single-cell={tinySingleCell} aria-label="Autofill selected cells" title="Drag to extend a series or repeat values · Alt repeats · Esc cancels" style:left={`${xs[b.right+1]}px`} style:top={`${ys[b.bottom+1]}px`} onpointerdown={e=>start(e,'fill')} onkeydown={e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();onmenu('row',e.currentTarget);}}}></button>{/if}
  {#if gesture&&drop!==null&&gesture.kind!=='fill'}<div class="insertion-line" class:vertical={gesture.kind==='column'} style:left={gesture.kind==='column'?`${xs[drop]}px`:'0'} style:top={gesture.kind==='row'?`${ys[drop]}px`:'0'}></div>{/if}
  {#if message}<div class="drag-feedback" role="status">{message}</div>{/if}
</div>
<style>
.table-manipulation{position:absolute;inset:0;pointer-events:none;--rail:24}.column-headings{position:absolute;left:0;right:0;top:calc(-1 * (var(--rail) + 4) * var(--unit));height:calc(var(--rail) * var(--unit))}.row-headings{position:absolute;top:0;bottom:0;left:calc(-1 * (var(--rail) + 4) * var(--unit));width:calc(var(--rail) * var(--unit))}.column-headings button,.row-headings button{position:absolute;pointer-events:auto;touch-action:none;user-select:none;min-width:0;min-height:0;padding:0;border:var(--unit) solid var(--component-border);border-radius:calc(var(--r-item) / var(--canvas-scale,1));background:var(--surface-overlay);color:var(--text-secondary);font:calc(12 * var(--unit))/1 var(--font-ui);cursor:grab;z-index:4}.column-headings button{height:100%}.row-headings button{width:100%}.table-manipulation .in-range{color:var(--text-primary);font-weight:500}
.table-manipulation :is(.column-headings,.row-headings) button[aria-pressed=true]{background:var(--control-selected-surface);border-color:var(--control-selected-border);color:var(--control-selected-text)}
@media(hover:hover) and (pointer:fine){.table-manipulation :is(.column-headings,.row-headings) button:hover{background-image:linear-gradient(var(--state-hover),var(--state-hover));color:var(--text-primary)}.table-manipulation :is(.column-headings,.row-headings) button[aria-pressed=true]:hover{background:var(--control-selected-hover)}}.table-manipulation button:focus-visible{outline:calc(2 * var(--unit)) solid var(--canvas-selection);outline-offset:var(--unit)}.range-outline{position:absolute;outline:calc(2 * var(--unit)) solid var(--canvas-selection);outline-offset:calc(-1 * var(--unit));pointer-events:none;z-index:3}.fill-handle{position:absolute;width:calc(18 * var(--unit));height:calc(18 * var(--unit));transform:translate(-50%,-50%);border:0;background:transparent;pointer-events:auto;touch-action:none;z-index:6;cursor:crosshair;padding:0;min-width:0;min-height:0}.fill-handle::after{content:'';position:absolute;inset:calc(5 * var(--unit));background:var(--canvas-selection);border:var(--unit) solid var(--surface-overlay);border-radius:var(--unit)}.insertion-line{position:absolute;width:100%;height:calc(3 * var(--unit));background:var(--canvas-selection);z-index:7;transform:translateY(-50%)}.insertion-line.vertical{height:100%;width:calc(3 * var(--unit));transform:translateX(-50%)}.drag-feedback{position:absolute;top:calc(100% + 8 * var(--unit));left:0;font:calc(12 * var(--unit))/1.5 var(--font-ui);background:var(--surface-overlay);color:var(--text-primary);box-shadow:var(--shadow-floating);padding:calc(4 * var(--unit)) calc(8 * var(--unit));border-radius:calc(var(--r-item) / var(--canvas-scale,1));white-space:nowrap;z-index:8}
@media(pointer:coarse){.table-manipulation{--rail:44}.table-manipulation .column-headings button{min-width:calc(44 * var(--unit));transform:translateX(min(0px,calc((var(--col-width) - 44 * var(--unit)) / 2)))}.table-manipulation .row-headings button{min-height:calc(44 * var(--unit));transform:translateY(min(0px,calc((var(--row-height) - 44 * var(--unit)) / 2)));background:transparent;border:0}.row-headings{background:var(--surface-overlay);border-radius:calc(4 * var(--unit))}.fill-handle{width:calc(44 * var(--unit));height:calc(44 * var(--unit))}.fill-handle::after{inset:calc(16 * var(--unit));border-radius:calc(3 * var(--unit))}.column-headings button,.row-headings button{font-size:calc(12 * var(--unit))}}
@media(pointer:coarse){.fill-handle.tiny-single-cell{display:none}}
@media(forced-colors:active){
  .table-manipulation{forced-color-adjust:auto}
  .table-manipulation :is(.column-headings,.row-headings) button{background:Canvas;color:CanvasText;border-color:CanvasText}
  .table-manipulation :is(.column-headings,.row-headings) button[aria-pressed=true]{forced-color-adjust:none;background:Highlight;color:HighlightText;border-color:Highlight}
  .table-manipulation :is(.column-headings,.row-headings) button:hover{border-color:Highlight}
  .table-manipulation button:focus-visible{outline-color:Highlight}
  .table-manipulation button[aria-pressed=true]:focus-visible{box-shadow:0 0 0 var(--unit) Canvas}
  .range-outline{forced-color-adjust:none;outline-color:Highlight;box-shadow:0 0 0 var(--unit) Canvas}
  .fill-handle::after,.insertion-line{forced-color-adjust:none;background:Highlight;border:var(--unit) solid Canvas;box-sizing:border-box}
  .drag-feedback{border:var(--unit) solid CanvasText;background:Canvas;color:CanvasText}
}
</style>
