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

export function positionAlignmentPanel(popup:HTMLElement,anchor:DOMRect) {
  const stage=document.querySelector<HTMLElement>('.canvas-stage');
  const view=stage&&canvasOverlayBounds(stage), selection=stage&&renderedBounds(stage);
  const avoid=view&&selection?intersectRect(selection,view)??undefined:undefined;
  const options={preferredHeight:popup.scrollHeight,minHeight:160,avoid};
  const local=view&&avoid&&alignmentPanelArea(anchor,avoid,view,visualBounds(),{width:popup.offsetWidth,height:options.preferredHeight});
  if (!local) return positionFloating(popup,anchor,options);
  const {area,bounds}=local;
  positionFloating(popup,new DOMRect(bounds.left,bounds.top,anchor.width,bounds.bottom-bounds.top),options,area);
}

// Move sideways only by the amount needed to see the object being formatted.
// Preserve the toolbar gap and prefer keeping the palette inside the canvas.
export function formattingAnchor(anchor:ScreenRect,toolbar:ScreenRect,target:ScreenRect,view:ScreenRect,viewport:ViewportBounds,size:ToolbarSize) {
  const bounds={left:anchor.left,right:anchor.right,top:toolbar.top,bottom:toolbar.bottom};
  const at=floatingPlacement(bounds,size,viewport,{minHeight:160});
  const panel={...at,right:at.left+size.width,bottom:at.top+Math.min(size.height,at.maxHeight)};
  if (!intersectRect(panel,target)) return bounds;
  const sides=[target.right+12,target.left-size.width-12].sort((a,b)=>Math.abs(a-at.left)-Math.abs(b-at.left));
  const within=(left:number,right:number)=>sides.find(x=>x>=left+12&&x+size.width<=right-12);
  const left=within(view.left,view.right)??within(viewport.left,viewport.left+viewport.width);
  return left===undefined?bounds:{...bounds,left,right:left+anchor.right-anchor.left};
}

export function positionFormattingPanel(popup:HTMLElement,anchor:DOMRect,preferredHeight:number) {
  const toolbar=popup.closest('.selection-context');
  const options={preferredHeight,minHeight:160};
  if (toolbar && matchMedia('(min-width:1101px) and (pointer:fine)').matches) {
    const stage=document.querySelector<HTMLElement>('.canvas-stage');
    const view=stage&&canvasOverlayBounds(stage),selection=stage&&renderedBounds(stage);
    const target=view&&selection&&intersectRect(selection,view);
    if (view&&target) {
      const size={width:popup.offsetWidth,height:preferredHeight};
      const bounds=formattingAnchor(anchor,toolbar.getBoundingClientRect(),target,view,visualBounds(),size);
      return positionFloating(popup,bounds,options);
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
