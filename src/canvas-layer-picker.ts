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
