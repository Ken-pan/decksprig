import type {SlideElement} from './model';
import {imageLayout} from './image-style';
export type CropBox={x:number;y:number;w:number;h:number};
export const clampCrop=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function initialCropImage(e:SlideElement,size:{w:number;h:number}):CropBox{
  // Plain Stretch starts at natural proportions. An existing source crop
  // already specifies both axes, including non-proportional imported artwork.
  const source=e.fit==='fill'&&!e.crop?{...e,fit:'cover' as const,crop:undefined,imageZoom:undefined}:e;
  const {x,y,w,h}=imageLayout(source,size);return {x,y,w,h};
}
export function panCropImage(image:CropBox,_frame:CropBox,dx:number,dy:number):CropBox{
  return {...image,x:image.x+dx,y:image.y+dy};
}
export function resizeCropImage(image:CropBox,handle:string,dx:number,dy:number,minSize=1):CropBox{
  const sx=handle.includes('w')?-1:1,sy=handle.includes('n')?-1:1;
  const k=Math.max(minSize/image.w,minSize/image.h,1+(Math.abs(dx/image.w)>Math.abs(dy/image.h)?sx*dx/image.w:sy*dy/image.h));
  const w=image.w*k,h=image.h*k;
  return {x:handle.includes('w')?image.x+image.w-w:image.x,y:handle.includes('n')?image.y+image.h-h:image.y,w,h};
}
/** Zoom around the crop center, keeping the pixel at that point in place. */
export function zoomCropImage(image:CropBox,frame:CropBox,width:number):CropBox{
  if(!Number.isFinite(width)||width<=0||image.w<=0)return image;
  const factor=width/image.w,cx=frame.x+frame.w/2,cy=frame.y+frame.h/2;
  return {x:cx+(image.x-cx)*factor,y:cy+(image.y-cy)*factor,w:width,h:image.h*factor};
}

/** Keep outlying zoom values reachable when stepping the slider back and forth. */
export function cropZoomRange(percent:number,previous={min:10,max:300}){
  return {min:Math.min(previous.min,percent),max:Math.max(previous.max,percent)};
}

export function cropRatioFrame(frame:CropBox,image:CropBox,ratio:number):CropBox{
  if(!Number.isFinite(ratio)||ratio<=0)return frame;
  const l=Math.max(frame.x,image.x),t=Math.max(frame.y,image.y),r=Math.min(frame.x+frame.w,image.x+image.w),b=Math.min(frame.y+frame.h,image.y+image.h);
  // A sliver of overlap can yield a frame smaller than one document pixel.
  // In that case fit the preset to the original frame, just like a full miss.
  const minWidth=Math.max(1,ratio);
  const bounds=Math.min(r-l,(b-t)*ratio)>=minWidth?{x:l,y:t,w:r-l,h:b-t}:frame;
  const w=Math.max(minWidth,Math.min(bounds.w,bounds.h*ratio)),h=w/ratio;
  return {x:bounds.x+(bounds.w-w)/2,y:bounds.y+(bounds.h-h)/2,w,h};
}
export function resizeCropFrame(frame:CropBox,_image:CropBox,handle:string,dx:number,dy:number,ratio?:number,symmetric=false):CropBox{
  const min=Math.max(1,Math.min(8,frame.w/4,frame.h/4)),cx=frame.x+frame.w/2,cy=frame.y+frame.h/2,factor=symmetric?2:1;
  let w=Math.max(min,frame.w+(handle.includes('w')?-dx:handle.includes('e')?dx:0)*factor),h=Math.max(min,frame.h+(handle.includes('n')?-dy:handle.includes('s')?dy:0)*factor);
  if(ratio){
    // Corners follow the larger relative displacement in the image's local axes.
    const useWidth=/[we]/.test(handle)&&(!/[ns]/.test(handle)||Math.abs(dx/frame.w)>=Math.abs(dy/frame.h));
    w=Math.max(1,ratio,useWidth?w:h*ratio);
    h=w/ratio;
  }
  const centerX=symmetric||(ratio&&!/[we]/.test(handle));
  const centerY=symmetric||(ratio&&!/[ns]/.test(handle));
  return {x:centerX?cx-w/2:handle.includes('w')?frame.x+frame.w-w:frame.x,
    y:centerY?cy-h/2:handle.includes('n')?frame.y+frame.h-h:frame.y,w,h};
}
export function unchangedCrop(e:SlideElement,size:{w:number;h:number},frame:CropBox,image:CropBox){
  const initial=imageLayout(e,size);
  return frame.x===0 && frame.y===0 && frame.w===e.w && frame.h===e.h &&
    (['x','y','w','h'] as const).every(key=>Math.abs(image[key]-initial[key])<1e-7);
}

/** Preserve the visible pixels and the frame center through rotation and flips. */
export function cropImagePatch(e:SlideElement,size:{w:number;h:number},frame:CropBox,image:CropBox):Partial<SlideElement>{
  const c={left:(frame.x-image.x)/image.w,top:(frame.y-image.y)/image.h,right:(image.x+image.w-frame.x-frame.w)/image.w,bottom:(image.y+image.h-frame.y-frame.h)/image.h};
  const cw=size.w*(1-c.left-c.right),ch=size.h*(1-c.top-c.bottom),cover=Math.max(frame.w/cw,frame.h/ch),zoom=image.w/size.w/cover;
  const slackX=frame.w-image.w*(1-c.left-c.right),slackY=frame.h-image.h*(1-c.top-c.bottom);
  const p={x:Math.abs(slackX)<1e-6?.5:clampCrop((image.x-frame.x+c.left*image.w)/slackX,0,1),y:Math.abs(slackY)<1e-6?.5:clampCrop((image.y-frame.y+c.top*image.h)/slackY,0,1)};
  const dx=(frame.x+frame.w/2-e.w/2)*(e.flipX?-1:1),dy=(frame.y+frame.h/2-e.h/2)*(e.flipY?-1:1),a=e.rotation*Math.PI/180;
  // A proportional cover cannot reproduce two independent source scales.
  // Keep the stretched rendering until the user resets to natural proportions.
  const stretched=Math.abs(1-image.w*size.h/(image.h*size.w))>1e-7;
  return {x:e.x+e.w/2+dx*Math.cos(a)-dy*Math.sin(a)-frame.w/2,y:e.y+e.h/2+dx*Math.sin(a)+dy*Math.cos(a)-frame.h/2,w:frame.w,h:frame.h,fit:stretched?'fill':'crop',crop:c,imageSize:size,imagePosition:stretched?undefined:p,imageZoom:stretched?undefined:Math.max(.000001,Math.min(20,zoom))};
}
