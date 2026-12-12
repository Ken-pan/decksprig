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

export function revealAlignment(ids:string[]) {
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
  if (left||top) stage.scrollBy({left,top,behavior:'instant'});
}
