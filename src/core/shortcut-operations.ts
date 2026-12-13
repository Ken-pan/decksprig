import type {Slide,SlideElement} from './model';
import type {Operation} from './operations';
import {isShape} from './shapes';
import {selectionFrame,selectionMembers} from './selection-transform';
import {rotationTools,normalizeRotation} from './rotation';
import {textStylePatch} from './text-style';
import {textSelectionState} from './text-properties';

// Explicit allowlist. Never carry text, links, media, geometry or source IDs.
export function captureAppearance(e:SlideElement){
  const kind=isShape(e)?'shape':e.type;
  const patch:Partial<SlideElement>={opacity:e.opacity,shadow:e.shadow,blendMode:e.blendMode};
  if(kind==='text'){
    const {properties}=textSelectionState([e]);
    for(const [key,state] of Object.entries(properties)){
      if(!state.mixed&&state.value!==undefined)Object.assign(patch,{[key]:state.value});
    }
  }
  if(kind==='shape')Object.assign(patch,{fill:e.fill,stroke:e.stroke,strokeWidth:e.strokeWidth,radius:e.radius});
  if(kind==='image')patch.radius=e.radius;
  return {kind,patch};
}
export function applyAppearance(slide:Slide,targets:SlideElement[],appearance:ReturnType<typeof captureAppearance>):Operation[]{
  return targets.flatMap(e=>{
    if(e.locked||e.designPattern||e.sourceRegion||appearance.kind!==(isShape(e)?'shape':e.type))return [];
    const patch=e.type==='text'?textStylePatch(e,appearance.patch):{...appearance.patch};
    return [{op:'update_element' as const,slideId:slide.id,elementId:e.id,patch}];
  });
}
export function transformSelection(slide:Slide,ids:string[],scope:string,kind:'flipX'|'flipY'|'rotate'):Operation[]{
  const members=selectionMembers(slide,ids,true,scope),single=members.length===1;
  const frame=selectionFrame(slide,ids,scope);
  if(!frame||!rotationTools.allowed(slide,members,single))return [];
  const center={x:frame.x+frame.w/2,y:frame.y+frame.h/2};
  if(kind==='rotate')return rotationTools.operations(slide,{members,center,single,lastAngle:0,delta:90,angle:90});
  // Reflect the whole selection in slide coordinates, including rotated members.
  return members.map(e=>({op:'update_element',slideId:slide.id,elementId:e.id,patch:{
    [kind]:!e[kind],rotation:normalizeRotation(-e.rotation),
    ...(kind==='flipX'?{x:2*center.x-e.x-e.w}:{y:2*center.y-e.y-e.h})
  }}));
}
