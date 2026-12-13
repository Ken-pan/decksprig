import type {Slide,SlideElement} from './model';
import type {Operation} from './operations';
import {hitElements} from './hit-testing';
import type {Point} from './interactions';

export function canFillShape(e?:SlideElement) {
  return !!e && ['rect','ellipse','diamond'].includes(e.type) && !e.locked && !e.hidden &&
    !e.designPattern && !e.sourceRegion && !e.pageElement;
}

export function shapeAtPoint(elements:SlideElement[],point:Point) {
  // Respect stacking. A locked object or a text layer blocks a shape beneath.
  const top=hitElements(elements,point)[0];
  return canFillShape(top)?top:undefined;
}

export function shapeImageOperation(slide:Slide,id:string,image?:SlideElement):Operation {
  const target=slide.elements.find(e=>e.id===id);
  if(!target||!canFillShape(target)) throw new Error('Select an unlocked shape to fill.');
  if(image&&(!image.src||image.type!=='image'||image.sourceRegion)) throw new Error('Choose an image to fill this shape.');
  return {op:'update_element',slideId:slide.id,elementId:id,
    patch:image?{src:image.src,fit:'cover',imageSize:image.imageSize,resource:image.resource}:{fit:'contain'},
    unset:image?(!image.resource&&target.resource?['resource']:[]):['src','imageSize','resource']};
}
