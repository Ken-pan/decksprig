import type {BodyTextEditor} from './body-text-editor';
import {floatingPlacement,positionFloating,visualBounds,type ViewportBounds} from './ui-viewport';
import {restoreFocus} from './ui-focus';

// Preserve the editor's selection, even in engines where focusing a contenteditable
// directly moves the caret. A keyboard-opened dialog returns to its trigger.
export const mountedText = new WeakMap<HTMLElement, BodyTextEditor>();
export function canvasTextEditor(id:string) {
  const node=document.querySelector<HTMLElement>('.canvas-stage .body-text-editor');
  const handle=node && mountedText.get(node);
  if(handle?.current()&&handle.element().id===id)return handle;
}
function editorFor(trigger:HTMLElement) {
  return trigger.closest('.selection-context')?.closest('.canvas-stage')?.querySelector<HTMLElement>('.body-text-editor');
}
export function closeFormatting(trigger?:HTMLElement, fromPointer=false) {
  if (!trigger) return;
  const editor=editorFor(trigger);
  const refocus=editor && mountedText.get(editor)?.focus;
  if (refocus && fromPointer) refocus();
  else restoreFocus(trigger);
}

export function positionFormatting(popup:HTMLElement, trigger:HTMLElement, preferredHeight:number) {
  const button=trigger.getBoundingClientRect();
  const text=editorFor(trigger)?.closest('.text-content,.insertion-text-draft')?.getBoundingClientRect();
  const toolbar=trigger.closest<HTMLElement>('.selection-context');
  if(!text||!toolbar){positionFloating(popup,button,{preferredHeight,minHeight:160});return;}
  const viewport=visualBounds();
  const {anchor,options}=formattingPlacement(button,toolbar.getBoundingClientRect(),text,toolbar.dataset.placement==='dock',
    {width:popup.offsetWidth,height:preferredHeight},viewport);
  positionFloating(popup,anchor,options,viewport);
}

type Bounds=Pick<DOMRect,'left'|'right'|'top'|'bottom'>;

export function formattingPlacement(button:Bounds,bar:Bounds,text:Bounds,inDock:boolean,size:{width:number;height:number},viewport:ViewportBounds){
  const options={preferredHeight:size.height,minHeight:160};
  // Align to the button horizontally and leave the gap outside the toolbar's padding.
  const anchor={left:button.left,right:button.right,top:bar.top,bottom:bar.bottom};
  const docked=inDock&&bar.top>=text.bottom;
  // Keep the same column as a disclosure opens. With room for a header and
  // several rows, let the menu body scroll before moving it to the side.
  const outside=docked ? {...options,topBoundary:text.bottom+8}
    :bar.top>=text.bottom ? {...options,topBoundary:bar.bottom}
    :bar.bottom<=text.top ? {...options,bottomBoundary:bar.top} : null;
  const fit=outside&&floatingPlacement(anchor,size,viewport,outside);
  if(outside&&fit&&fit.placement!=='overlay'&&fit.maxHeight>=260)return {anchor,options:outside};
  const r=floatingPlacement(anchor,size,viewport,options);
  if(r.left>=text.right||r.left+Math.min(size.width,r.maxWidth)<=text.left||
     r.top+Math.min(size.height,r.maxHeight)<=text.top||r.top>=text.bottom)return {anchor,options};
  const beside={...options,avoid:{left:Math.min(text.left,bar.left),right:Math.max(text.right,bar.right),top:bar.top,bottom:bar.bottom}};
  if(floatingPlacement(anchor,size,viewport,beside).placement==='beside')return {anchor,options:beside};
  if(outside&&fit&&fit.placement!=='overlay'&&fit.maxHeight>=options.minHeight)return {anchor,options:outside};
  if(docked&&text.top-viewport.top>options.minHeight+20)return {anchor:{...anchor,top:text.top},options};
  return {anchor,options};
}
