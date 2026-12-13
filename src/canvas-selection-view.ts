import type {Bounds} from './core/interactions';

/** Fit rendered, rotated selection bounds without changing document geometry. */
export function selectionView(bounds:Bounds,width:number,height:number) {
  if (![bounds.x,bounds.y,bounds.w,bounds.h,width,height].every(Number.isFinite) || bounds.w<=0 || bounds.h<=0 || width<=0 || height<=0) return null;
  const padding=Math.min(80,width/4,height/4);
  return {x:bounds.x+bounds.w/2,y:bounds.y+bounds.h/2,scale:Math.max(.1,Math.min(4,(width-padding*2)/bounds.w,(height-padding*2)/bounds.h))};
}

/** Constrain a centered desktop zoom-in just enough to keep a visible selection
 * in view. A deliberate pan leaving part of it outside takes precedence. */
export function selectionZoomCenter(bounds:Bounds,center:{x:number;y:number},width:number,height:number,from:number,to:number) {
  if (to<=from || from<=0 || width<=0 || height<=0 || bounds.w<=0 || bounds.h<=0) return center;
  const visible=(start:number,length:number,at:number,pixels:number)=>
    Math.max(at-start,start+length-at)*from<=pixels/2+1;
  if (!visible(bounds.x,bounds.w,center.x,width) || !visible(bounds.y,bounds.h,center.y,height)) return center;

  function axis(start:number,length:number,at:number,pixels:number) {
    // The outer handles need breathing room. When the selection itself
    // exceeds the window, fill the available axis without forcing a recenter.
    const free=pixels-length*to;
    const inset=Math.min(16,Math.max(0,free/2));
    const span=Math.abs(free/2-inset)/to;
    const middle=start+length/2;
    return Math.max(middle-span,Math.min(middle+span,at));
  }
  return {x:axis(bounds.x,bounds.w,center.x,width),y:axis(bounds.y,bounds.h,center.y,height)};
}
