import {hitElements} from './core/hit-testing';
import type {Point} from './core/interactions';
import type {SlideElement} from './core/model';

export function canvasLayerPick(elements:SlideElement[], scale:number, sizingFrames:ReadonlySet<string>, target:Point|SlideElement, lastPoint?:Point) {
  const at=(point:Point)=>({point,stack:hitElements(elements,point,6/scale).filter(e=>!sizingFrames.has(e.id))});
  if(!('id' in target))return at(target);

  // A toolbar or keyboard request can reuse a partial overlap from this selection.
  // A hit away from an overlap should still find objects under the element's center.
  const containsTarget=(e:SlideElement)=>e.id===target.id;
  const previous=lastPoint&&at(lastPoint);
  if(previous&&previous.stack.length>1&&previous.stack.some(containsTarget))return previous;
  const center=at({x:target.x+target.w/2,y:target.y+target.h/2});
  return previous&&previous.stack.some(containsTarget)&&!center.stack.some(containsTarget)?previous:center;
}

// An Alt pick may start over the floating Unlock button. Intercept only
// pointer activations with a real object underneath, never keyboard clicks.
export function routeUnlockPick(stage:HTMLElement, pick:(x:number,y:number)=>boolean) {
  const unlock=(event:MouseEvent)=>(event.target as Element).closest('.selection-context > button[aria-label="Unlock"]');
  let pressed:Element|null=null;
  function down(event:PointerEvent) {
    pressed=event.button===0&&event.altKey?unlock(event):null;
  }
  function click(event:MouseEvent) {
    const start=pressed;
    pressed=null;
    if(event.button!==0||!event.detail||!event.altKey&&!start)return;
    const button=unlock(event);
    if(!button||!event.altKey&&button!==start||!pick(event.clientX,event.clientY))return;
    event.preventDefault();
    event.stopPropagation();
  }
  stage.addEventListener('pointerdown',down,true);
  stage.addEventListener('click',click,true);
  return ()=>{
    stage.removeEventListener('pointerdown',down,true);
    stage.removeEventListener('click',click,true);
  };
}

type Picker=(client:Point|undefined,id?:string)=>(()=>void)|undefined;
const pickers=new WeakMap<HTMLElement,Picker>();

// Only a live interactive canvas knows the displayed layout and zoom.
export function registerCanvasPicker(host:HTMLElement,resolve:Picker) {
  pickers.set(host,resolve);
  return ()=>pickers.delete(host);
}

export function contextLayerPicker(target:HTMLElement,client:Point|undefined,id?:string) {
  const host=target.closest<HTMLElement>('.canvas-wrap');
  return host?pickers.get(host)?.(client,id):undefined;
}
