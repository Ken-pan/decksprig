import {canvasOverlayBounds} from './canvas-overlay-layout';
import {intersectRect,unionRects,type ScreenRect,type ToolbarSize} from './selection-toolbar-position';
import {floatingPlacement,positionFloating,visualBounds,type ViewportBounds} from './ui-viewport';

/** All geometry is measured in rendered CSS pixels, including rotation. */
export function alignmentScroll(target:ScreenRect,view:ScreenRect) {
  function shift(start:number,end:number,near:number,far:number) {
    if (far<=near || start>=near && end<=far) return 0;
    const spare=far-near-(end-start);
    // A selection larger than the viewport cannot fit. Keep its visible part
    // steady, or bring the nearest end inside if it is entirely offscreen.
    if (spare<0 && end>near && start<far) return 0;
    const margin=Math.min(12,Math.max(0,spare/2));
    if (start<near) return Math.floor((spare<0?end-far:start-near)-margin);
    return Math.ceil((spare<0?start-near:end-far)+margin);
  }
  return {left:shift(target.left,target.right,view.left,view.right),top:shift(target.top,target.bottom,view.top,view.bottom)};
}

function renderedBounds(stage:HTMLElement,ids?:Set<string>) {
  if (!ids?.size) {
    const outline=stage.querySelector('.stage-canvas .multi-selection-outline');
    if (outline) return outline.getBoundingClientRect();
  }
  const selected=stage.querySelectorAll<HTMLElement>('.stage-canvas .slide-element.is-selected:not([aria-hidden="true"])');
  return unionRects(Array.from(selected).filter(el=>!ids?.size||ids.has(el.dataset.elementId!)).map(el=>el.getBoundingClientRect()));
}

// Reserve the horizontal space of the canvas when a full panel fits beside
// or above/below the selection. Otherwise use the window's ordinary fallback.
export function alignmentPanelArea(anchor:ScreenRect,avoid:ScreenRect,view:ScreenRect,viewport:ViewportBounds,size:ToolbarSize) {
  const area={...viewport,left:view.left,width:view.right-view.left};
  const bounds={left:anchor.left,right:anchor.right,top:Math.min(anchor.top,avoid.top),bottom:Math.max(anchor.bottom,avoid.bottom)};
  const fit=floatingPlacement(bounds,size,area,{avoid,minHeight:160});
  if (fit.placement==='overlay'||fit.maxHeight<size.height||fit.maxWidth<size.width) return;
  return {area,bounds};
}

// A toolbar trigger should open its panel at that row. Only move it aside
// when it would obscure the selection. Keep controls off the inspector.
export function toolbarAlignmentArea(anchor:ScreenRect,toolbar:ScreenRect,target:ScreenRect,view:ScreenRect,viewport:ViewportBounds,size:ToolbarSize) {
  // floatingPlacement insets the viewport by 12px. End the usable column
  // exactly at the stage edge, including when the insert dock stacks.
  const top=Math.max(view.top,viewport.top+12),bottom=Math.min(view.bottom,viewport.top+viewport.height-12);
  const column={left:view.left,width:view.right-view.left,top:top-12,height:bottom-top+24};
  if (column.width<size.width+24) return;
  const near=formattingArea(anchor,toolbar,target,view,column,size);
  const pos=floatingPlacement(near.bounds,size,near.viewport,{minHeight:160});
  const panel={...pos,right:pos.left+size.width,bottom:pos.top+Math.min(pos.maxHeight,size.height)};
  if (pos.placement!=='overlay' && !intersectRect(panel,target)) return near;
  // At large text sizes the area between the tools and selection can be
  // too short. Use the space beyond the selection before covering a rail.
  const bounds={left:anchor.left,right:anchor.right,top:Math.min(toolbar.top,target.top),bottom:Math.max(toolbar.bottom,target.bottom)};
  const outer=floatingPlacement(bounds,size,column,{minHeight:160});
  if (outer.placement!=='overlay' && outer.maxHeight>=size.height) return {bounds,viewport:column};
  const best=[
    {top,bottom:Math.min(target.top,toolbar.top)-8},
    {top:Math.max(target.bottom,toolbar.bottom)+8,bottom},
    {top:toolbar.bottom+8,bottom:target.top-8},
    {top:target.bottom+8,bottom:toolbar.top-8}
  ].sort((a,b)=>(b.bottom-b.top)-(a.bottom-a.top))[0];
  if (best.bottom-best.top>=160) {
    const above=best.bottom<toolbar.top;
    const edge=above?best.bottom+8:best.top-8;
    return {bounds:{...bounds,top:edge,bottom:edge},
      viewport:{...column,top:best.top-12,height:best.bottom-best.top+24}};
  }
  // A zoomed selection can fill the entire stage. Keep the panel attached
  // to the toolbar and inside the canvas even when overlap is unavoidable.
  return near;
}

export function positionAlignmentPanel(popup:HTMLElement,anchor:DOMRect) {
  const stage=document.querySelector<HTMLElement>('.canvas-stage');
  const view=stage&&canvasOverlayBounds(stage), selection=stage&&renderedBounds(stage);
  const avoid=view&&selection?intersectRect(selection,view)??undefined:undefined;
  const toolbar=popup.closest('.selection-context')?.getBoundingClientRect();
  if(toolbar && view && avoid && anchor.left>=toolbar.left && anchor.right<=toolbar.right &&
      matchMedia('(min-width:1101px) and (pointer:fine)').matches) {
    const body=popup.querySelector<HTMLElement>('.selection-format-body');
    const height=popup.offsetHeight+(body?body.scrollHeight-body.clientHeight:0);
    const area=toolbarAlignmentArea(anchor,toolbar,avoid,view,visualBounds(),{width:popup.offsetWidth,height});
    if(area)return positionFloating(popup,area.bounds,{preferredHeight:height,minHeight:160},area.viewport);
  }
  const options={preferredHeight:popup.scrollHeight,minHeight:160,avoid};
  const local=view&&avoid&&alignmentPanelArea(anchor,avoid,view,visualBounds(),{width:popup.offsetWidth,height:options.preferredHeight});
  if (!local) return positionFloating(popup,anchor,options);
  const {area,bounds}=local;
  positionFloating(popup,new DOMRect(bounds.left,bounds.top,anchor.width,bounds.bottom-bounds.top),options,area);
}

// Move sideways only by the amount needed to see the object being formatted.
// Preserve the toolbar gap and prefer keeping the palette inside the canvas.
export function formattingArea(anchor:ScreenRect,toolbar:ScreenRect,target:ScreenRect,view:ScreenRect,viewport:ViewportBounds,size:ToolbarSize,minWidth=size.width) {
  const bounds={left:anchor.left,right:anchor.right,top:toolbar.top,bottom:toolbar.bottom};
  const at=floatingPlacement(bounds,size,viewport,{minHeight:160});
  const panel={...at,right:at.left+size.width,bottom:at.top+Math.min(size.height,at.maxHeight)};
  const normal={bounds,viewport};
  if (!intersectRect(panel,target)) return normal;
  // Each local viewport keeps 12px on both sides. Prefer full size over
  // shrinking, and shrink only flexible panels before using the whole window.
  function beside(left:number,right:number,minimum:number) {
    const areas=[{left:target.right,width:right-target.right},{left,width:target.left-left}]
      .filter(area=>area.width>=minimum+24);
    const distance=(area:typeof areas[number])=>Math.max(0,area.left+12-at.left,panel.right-(area.left+area.width-12));
    const area=areas.sort((a,b)=>distance(a)-distance(b))[0];
    if(area)return {bounds,viewport:{...viewport,...area}};
  }
  return beside(view.left,view.right,size.width)
    ?? (minWidth<size.width?beside(view.left,view.right,minWidth):undefined)
    ?? beside(viewport.left,viewport.left+viewport.width,size.width) ?? normal;
}

export function positionFormattingPanel(popup:HTMLElement,anchor:DOMRect,preferredHeight:number,flexibleWidth?:number) {
  const toolbar=popup.closest('.selection-context');
  const options={preferredHeight,minHeight:160};
  if (toolbar && matchMedia('(min-width:1101px) and (pointer:fine)').matches) {
    const stage=document.querySelector<HTMLElement>('.canvas-stage');
    const view=stage&&canvasOverlayBounds(stage),selection=stage&&renderedBounds(stage);
    const target=view&&selection&&intersectRect(selection,view);
    if (view&&target) {
      const size={width:flexibleWidth??popup.offsetWidth,height:preferredHeight};
      // Allow three 66px channel fields, two gaps and the palette insets.
      const min=flexibleWidth?Math.max(232,parseFloat(getComputedStyle(popup).fontSize)*19):size.width;
      const {bounds,viewport}=formattingArea(anchor,toolbar.getBoundingClientRect(),target,view,visualBounds(),size,min);
      return positionFloating(popup,bounds,options,viewport);
    }
  }
  positionFloating(popup,anchor,options);
}

function scrollView(stage:HTMLElement) {
  const {scrollLeft:left,scrollTop:top,clientWidth,clientHeight,scrollWidth,scrollHeight}=stage;
  return {left,top,clientWidth,clientHeight,scrollWidth,scrollHeight};
}
type ScrollView=ReturnType<typeof scrollView>;
export function sameScrollView(a:ScrollView,b:ScrollView) {
  return a.left===b.left && a.top===b.top && a.clientWidth===b.clientWidth && a.clientHeight===b.clientHeight
    && a.scrollWidth===b.scrollWidth && a.scrollHeight===b.scrollHeight;
}

// Undo moves the same before-context from pastContext to futureBeforeContext.
// Key by its identity so a branch, an evicted entry or a new deck cannot inherit
// another transaction's pan. Toolbar and inspector may both observe the move.
export class AlignmentViews {
  private views=new WeakMap<object,{ids:string[];before:ScrollView;after:ScrollView;applied:boolean}>();
  record(context:object,ids:string[],before:ScrollView,after:ScrollView) {
    if (before.left!==after.left||before.top!==after.top)
      this.views.set(context,{ids,before,after,applied:true});
  }
  take(past?:object,future?:object) {
    const undo=future&&this.views.get(future),redo=past&&this.views.get(past);
    if (undo?.applied) {
      undo.applied=false;
      return {ids:undo.ids,from:undo.after,to:undo.before};
    }
    if (redo&&!redo.applied) {
      redo.applied=true;
      return {ids:redo.ids,from:redo.before,to:redo.after};
    }
  }
}
const views=new AlignmentViews();

export function restoreAlignment(past?:object,future?:object) {
  const change=views.take(past,future);
  if (!change) return;
  const stage=document.querySelector<HTMLElement>('.canvas-stage.manual-zoom');
  if (!stage) return;
  const current=scrollView(stage);
  // Respect a subsequent pan, zoom or pane resize. Only reveal clipped objects
  // in the new view instead of replaying offsets from a different coordinate space.
  if (!sameScrollView(current,change.from)) return revealAlignment(change.ids);
  stage.scrollTo({left:change.to.left,top:change.to.top,behavior:'instant'});
}

export function revealAlignment(ids:string[],context?:object) {
  const stage=document.querySelector<HTMLElement>('.canvas-stage.manual-zoom');
  if (!stage) return;
  const target=renderedBounds(stage,new Set(ids)), view=canvasOverlayBounds(stage);
  if (!target || !view) return;
  const surface=stage.closest('.stage-column');
  const header=surface?.querySelector<HTMLElement>('.canvas-overlay-top');
  const status=surface?.querySelector<HTMLElement>('.canvas-overlay-bottom');
  if (header?.offsetHeight) view.top=Math.max(view.top,header.getBoundingClientRect().bottom+8);
  if (status?.offsetHeight) view.bottom=Math.min(view.bottom,status.getBoundingClientRect().top-8);
  const {left,top}=alignmentScroll(target,view);
  if (!left&&!top) return;
  const before=scrollView(stage);
  stage.scrollBy({left,top,behavior:'instant'});
  if (context) views.record(context,ids,before,scrollView(stage));
}
