import type {SlideElement} from './model';

type Rectangle=Pick<SlideElement,'w'|'h'|'radius'|'rotation'|'flipX'|'flipY'>;
export function cornerLimit(e:Rectangle) {
  return Math.min(500,e.w/2,e.h/2);
}

// Leave the resize handle free at zero and keep the dot on the filled side
// of the arc. The same travel maps pointer movement back to document units.
export function cornerOffset(e:Rectangle,scale:number) {
  const inset=17/scale,limit=cornerLimit(e);
  return inset+Math.min(e.radius,limit)*(1-inset/limit);
}

export function draggedRadius(e:Rectangle,scale:number,dx:number,dy:number) {
  const angle=e.rotation*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  const x=(c*dx+s*dy)*(e.flipX?-1:1), y=(c*dy-s*dx)*(e.flipY?-1:1);
  const limit=cornerLimit(e),travel=Math.max(.25,1-17/scale/limit);
  const value=Math.min(e.radius,limit)+(x+y)/2/travel;
  return Math.max(0,Math.min(limit,Math.round(value)));
}
