import type {SlideElement} from './model';
import {isRegionFill} from './resource-purpose';

export const fitModes = [
  {value:'cover', label:'Fill', description:'Fill the box and crop excess image'},
  {value:'contain', label:'Fit', description:'Keep the entire image visible'},
  {value:'fill', label:'Stretch', description:'Stretch the image to the box'},
] as const;
export type ImageFit = typeof fitModes[number]['value'];

export function hasImageCrop(item:SlideElement) {
  return item.fit==='crop' || !!item.crop;
}

// Source regions and area fills have their own rendering rules. Never decide
// what the whole selection can do from the first item in stacking order.
export function canChangeImageFit(items:readonly SlideElement[]) {
  return items.length>0 && items.every(item=>item.type==='image' && !item.locked &&
    !item.sourceRegion && !isRegionFill(item));
}

export function imageFitPlan(items:readonly SlideElement[], fit:string) {
  const mode=fitModes.find(option=>option.value===fit);
  if (!mode || !canChangeImageFit(items)) return;
  // An identical mode may still have a hand-positioned or imported crop.
  const targets=items.filter(item=>item.fit!==mode.value);
  if (!targets.length) return;
  return {mode,targets,crops:targets.filter(hasImageCrop).length};
}

export function imageFitPatch(fit:ImageFit):Partial<SlideElement> {
  return {fit,crop:undefined,imageZoom:undefined,...(fit==='cover'?{}:{imagePosition:undefined})};
}
