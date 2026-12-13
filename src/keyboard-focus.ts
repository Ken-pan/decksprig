import {editor} from './core/editor.svelte';
import {availableFocus} from './ui-focus';

export function cyclePanel(target:HTMLElement,backward:boolean){
  const panels=['.slide-rail','.canvas-stage','.property-panel','#workspace-notes'];
  const selectors=['.slide-thumb.current','.canvas-stage','#editing-panel','#slide-notes'];
  const index=panels.findIndex(selector=>target.closest(selector));
  for(let i=1;i<=panels.length;i++){
    const next=((index<0&&backward?0:index)+(backward?-i:i)+panels.length)%panels.length;
    const node=document.querySelector<HTMLElement>(selectors[next]);
    if(availableFocus(node)){node?.focus({preventScroll:true});return;}
  }
}

// Tab follows normal DOM order and leaves the canvas at either edge.
export function tabToObject(target:HTMLElement,backward:boolean){
  const stage=target.closest<HTMLElement>('.canvas-stage');
  if(!stage||target!==stage&&!target.matches('.slide-element'))return false;
  const items=Array.from(stage.querySelectorAll<HTMLElement>('.slide-render.editable .slide-element[tabindex]'))
    .filter(availableFocus);
  const index=items.indexOf(target);
  const next=items[index<0?(backward?items.length-1:0):index+(backward?-1:1)];
  if(!next?.dataset.elementId||target===stage&&backward)return false;
  editor.choose(next.dataset.elementId);
  next.focus();
  return true;
}
