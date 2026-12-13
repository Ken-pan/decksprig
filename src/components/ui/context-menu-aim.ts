type Point = {x:number; y:number};
type Panel = {left:number; right:number; top:number; bottom:number};

// Interpolate from the last point on the trigger to the two near corners.
// A reversal or vertical movement should switch rows without a new delay.
export function towardSubmenu(start:Point,previous:Point,current:Point,child:Panel){
  const edge=child.left>start.x?child.left:child.right;
  const span=edge-start.x;
  if((current.x-previous.x)*span<=0)return false;
  const progress=(current.x-start.x)/span;
  if(progress<=0||progress>1)return false;
  const top=start.y+(child.top-start.y)*progress;
  const bottom=start.y+(child.bottom-start.y)*progress;
  return current.y>=top-4&&current.y<=bottom+4;
}
