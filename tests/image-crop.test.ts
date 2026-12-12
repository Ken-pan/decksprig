import {test} from 'node:test';
import assert from 'node:assert/strict';
import {element,blankSlide,newDeck,validateDeck} from '../src/core/model';
import {initialCropImage,panCropImage,zoomCropImage,cropZoomRange,resizeCropImage,cropRatioFrame,resizeCropFrame,cropImagePatch} from '../src/core/image-crop';
import {imageLayout} from '../src/core/image-style';
import {applyOperations} from '../src/core/operations';
const size={w:1200,h:800};
const close=(a:number,b:number)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`);

test('entering Crop preserves Fill and Fit picture pixels without committing',()=>{
  for(const fit of ['cover','contain','crop'] as const){
    const e=element('image',{x:30,y:40,w:400,h:400,fit,imagePosition:{x:.2,y:.7},...(fit==='crop'?{crop:{left:.1,right:.2,top:.1,bottom:.1},imageSize:size,imageZoom:1.2}:{})});
    const before=JSON.stringify(e),image=initialCropImage(e,size),patch=cropImagePatch(e,size,{x:0,y:0,w:e.w,h:e.h},image),after=imageLayout({...e,...patch},size);
    close(after.x,image.x);close(after.y,image.y);close(after.w,image.w);close(after.h,image.h);assert.equal(JSON.stringify(e),before);
  }
});
test('dragging crop edges trims the frame while retaining image scale and source pixels',()=>{
  const e=element('image',{x:100,y:80,w:600,h:400,fit:'cover'}),image=initialCropImage(e,size),frame=resizeCropFrame({x:0,y:0,w:e.w,h:e.h},image,'nw',90,60);
  const patch=cropImagePatch(e,size,frame,image),after=imageLayout({...e,...patch},size);
  close(patch.x!,190);close(patch.y!,140);close(patch.w!,510);close(patch.h!,340);close(after.w,image.w);close(after.h,image.h);close(after.x,image.x-frame.x);close(after.y,image.y-frame.y);
});
test('symmetric and ratio crop handles can extend outside the source image',()=>{
  const frame={x:100,y:100,w:600,h:400},image={x:0,y:0,w:800,h:600};
  const symmetric=resizeCropFrame(frame,image,'e',40,0,undefined,true);close(symmetric.x,60);close(symmetric.w,680);
  for(const ratio of [1,16/9,9/16,4/3]){
    const next=resizeCropFrame(frame,image,'se',300,200,ratio);close(next.w/next.h,ratio);assert(next.x+next.w>image.w||next.y+next.h>image.h);
    const preset=cropRatioFrame(frame,image,ratio);close(preset.w/preset.h,ratio);
  }
});
test('pan freely moves both oversized and smaller images beyond every crop edge',()=>{
  const frame={x:0,y:0,w:400,h:400};
  const big=panCropImage({x:-100,y:-100,w:800,h:600},frame,10000,-10000);assert.deepEqual(big,{x:9900,y:-10100,w:800,h:600});
  const small=panCropImage({x:100,y:100,w:200,h:200},frame,1000,-1000);assert.deepEqual(small,{x:1100,y:-900,w:200,h:200});
});
test('Crop mode persists through one guarded operation and retains source bytes',()=>{
  const e=element('image',{src:'data:image/png;base64,AA==',x:100,y:100,w:600,h:400,fit:'cover'}),slide=blankSlide();slide.elements=[e];const deck=newDeck('Crop',[slide]);
  const image=initialCropImage(e,size),patch=cropImagePatch(e,size,{x:60,y:40,w:480,h:320},image),next=applyOperations(deck,[{op:'update_element',slideId:slide.id,elementId:e.id,patch}],0,'manual');
  const saved=validateDeck(JSON.parse(JSON.stringify(next))).slides[0].elements[0];assert.equal(saved.fit,'crop');assert.equal(saved.src,e.src);assert.equal(deck.revision,0);assert.equal(next.revision,1);assert.equal(e.crop,undefined);
});
test('rotated and flipped crop frames preserve their physical center',()=>{
  const e=element('image',{x:100,y:100,w:600,h:400,fit:'cover',rotation:90,flipX:true}),image=initialCropImage(e,size),patch=cropImagePatch(e,size,{x:100,y:0,w:500,h:400},image);
  close(patch.x!,150);close(patch.y!,50);close(patch.w!,500);close(patch.h!,400);
});

test('off-frame positions and blank margins survive save and reopen without clamping',()=>{
  const e=element('image',{src:'data:image/png;base64,AA==',x:100,y:80,w:600,h:400,fit:'cover'}),frame={x:0,y:0,w:e.w,h:e.h};
  for(const image of [{x:180,y:90,w:600,h:400},{x:800,y:-900,w:600,h:400},{x:-900,y:800,w:600,h:400},{x:120,y:100,w:300,h:200}]){
    const patch=cropImagePatch(e,size,frame,image),saved={...e,...patch},slide=blankSlide();slide.elements=[saved];
    const restored=validateDeck(JSON.parse(JSON.stringify(newDeck('Outside crop',[slide])))).slides[0].elements[0],actual=imageLayout(restored,size);
    close(actual.x,image.x);close(actual.y,image.y);close(actual.w,image.w);close(actual.h,image.h);assert.equal(restored.src,e.src);
    assert(actual.visible.w>=0&&actual.visible.h>=0);
    if(image.x>=frame.w||image.y>=frame.h)assert(actual.visible.w===0||actual.visible.h===0);
  }
});
test('original image corner handles scale proportionally with the opposite corner fixed',()=>{
  const image={x:100,y:80,w:600,h:400};
  const larger=resizeCropImage(image,'se',120,0);close(larger.x,100);close(larger.y,80);close(larger.w,720);close(larger.h,480);
  const smaller=resizeCropImage(image,'nw',120,80);close(smaller.x+smaller.w,700);close(smaller.y+smaller.h,480);close(smaller.w/smaller.h,1.5);
});


test('crop zoom fixes the focal point after a pan and reverses without drift',()=>{
  const image={x:-90,y:126,w:870,h:580},frame={x:45,y:14,w:314,h:200};
  const next=zoomCropImage(image,frame,image.w*2.3);
  const cx=frame.x+frame.w/2,cy=frame.y+frame.h/2;
  close((cx-image.x)/image.w,(cx-next.x)/next.w);
  close((cy-image.y)/image.h,(cy-next.y)/next.h);
  close(next.w/next.h,image.w/image.h);
  const restored=zoomCropImage(next,frame,image.w);
  for(const key of ['x','y','w','h'] as const)close(restored[key],image[key]);
  assert.deepEqual(zoomCropImage(image,frame,0),image);
});

test('a crop preset after a free pan outside the photo stays valid',()=>{
  const frame={x:45,y:14,w:314,h:200};
  const next=cropRatioFrame(frame,{x:1800,y:2400,w:320,h:450},1);
  assert.deepEqual(next,{x:102,y:14,w:200,h:200});
});

test('a ratio-locked side handle keeps the opposite edge midpoint fixed',()=>{
  const box={x:40,y:30,w:320,h:180};
  for(const h of ['n','e','s','w']){
    const r=resizeCropFrame(box,box,h,24,-56,16/9);
    close(r.w/r.h,16/9);
    close(r.x+r.w*(h==='e'?0:h==='w'?1:.5),h==='e'?40:h==='w'?360:200);
    close(r.y+r.h*(h==='s'?0:h==='n'?1:.5),h==='s'?30:h==='n'?210:120);
  }
});

test('preset crops stay valid when the photo only grazes the original frame',()=>{
  const frame={x:0,y:0,w:400,h:400};
  for(const [x,y,ratio] of [[399.5,0,1],[398.5,0,16/9],[0,398.5,9/16]]){
    const image={x,y,w:600,h:400};
    const next=cropRatioFrame(frame,image,ratio);
    close(next.w/next.h,ratio);
    close(next.x+next.w/2,200);close(next.y+next.h/2,200);
    const slide=blankSlide(),e=element('image',{...frame,fit:'cover',src:'data:image/png;base64,AA=='});
    slide.elements=[{...e,...cropImagePatch(e,size,next,image)}];
    assert.doesNotThrow(()=>newDeck('Grazing crop',[slide]));
  }
});

test('tiny presets and repeated handle drags keep both dimensions at least one pixel',()=>{
  for(const ratio of [1,16/9,9/16]){
    const tiny={x:0,y:0,w:1,h:1};
    const preset=cropRatioFrame(tiny,tiny,ratio);
    close(preset.w/preset.h,ratio);
    assert(preset.w>=1&&preset.h>=1);
    for(const handle of ['e','s','se']){
      const next=resizeCropFrame(preset,tiny,handle,-100,-100,ratio);
      assert(next.w>=1&&next.h>=1);
      close(next.w/next.h,ratio);
    }
    assert.deepEqual(resizeCropFrame(tiny,tiny,'se',-10,-10),tiny);
  }
});

test('ratio corners accept either local axis and retain the opposite corner',()=>{
  const box={x:40,y:30,w:320,h:180};
  for(const handle of ['nw','ne','se','sw']){
    const sx=handle.includes('w')?-1:1,sy=handle.includes('n')?-1:1;
    for(const [dx,dy] of [[32*sx,0],[0,18*sy],[2*sx,18*sy],[32*sx,2*sy]]){
      const next=resizeCropFrame(box,box,handle,dx,dy,16/9);
      close(next.w,352);close(next.h,198);
      close(next.x,sx<0?8:40);close(next.y,sy<0?12:30);
    }
  }
  // A horizontal screen step on a 90°-rotated image is a vertical local step.
  const rotated=resizeCropFrame(box,box,'se',Math.cos(Math.PI/2),-1,16/9);
  close(rotated.h,179);close(rotated.w,179*16/9);
  const centered=resizeCropFrame(box,box,'nw',0,-9,16/9,true);
  close(centered.h,198);close(centered.x+centered.w/2,200);close(centered.y+centered.h/2,120);
});

test('zoom limits retain the extremes reached in the current crop session',()=>{
  let range=cropZoomRange(400);
  for(const percent of [399,300,100])range=cropZoomRange(percent,range);
  assert.deepEqual(range,{min:10,max:400});
  for(const percent of [5,6,10,100])range=cropZoomRange(percent,range);
  assert.deepEqual(range,{min:5,max:400});
  assert.deepEqual(cropZoomRange(100),{min:10,max:300});
});
