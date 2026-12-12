import type {BodyTextEditor} from './body-text-editor';
import {positionFloating} from './ui-viewport';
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
  const anchor=trigger.getBoundingClientRect();
  const text=editorFor(trigger)?.closest('.text-content')?.getBoundingClientRect();
  const options={preferredHeight,minHeight:160};
  positionFloating(popup,anchor,options);
  if(!text)return;
  const r=popup.getBoundingClientRect();
  if(r.left>=text.right || r.right<=text.left || r.bottom<=text.top || r.top>=text.bottom)return;
  const bar=trigger.closest('.selection-context')!.getBoundingClientRect();
  positionFloating(popup,anchor,{...options,avoid:{left:Math.min(text.left,bar.left),right:Math.max(text.right,bar.right),top:bar.top,bottom:bar.bottom}});
}
