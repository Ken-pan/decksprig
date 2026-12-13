import {test} from 'node:test';
import assert from 'node:assert/strict';
import {element,blankSlide,newDeck,validateDeck} from '../src/core/model';
import {applyOperations} from '../src/core/operations';
import {canChangeImageFit,fitModes,hasImageCrop,imageFitPlan,imageFitPatch} from '../src/core/image-fit';
import {initialCropImage,unchangedCrop,cropImagePatch,panCropImage} from '../src/core/image-crop';
import {imageLayout} from '../src/core/image-style';
import {choiceTabStop} from '../src/components/ui/exclusive-choice';

const src='data:image/png;base64,AA==';
const crop={left:.2,right:.24,top:.1,bottom:.19};
const size={w:1200,h:800};
const picture=element('image',{src,fit:'contain',w:580,h:434});

test('Crop is an explicit edit action, never an arrow-key fit mode or batch operation',()=>{
  assert.deepEqual(fitModes.map(mode=>mode.label),['Fill','Fit','Stretch']);
  assert.equal(choiceTabStop(fitModes,'contain'),'contain');
  assert.equal(choiceTabStop(fitModes,'crop'),'cover');
  assert.equal(imageFitPlan([picture],'crop'),undefined);
  assert.equal(imageFitPlan([picture,picture],'crop'),undefined);
  assert.equal(imageFitPlan([picture],'contain'),undefined);
  assert.equal(canChangeImageFit([]),false);
});

test('protected selections reject every fit change regardless of stacking order',()=>{
  const area=element('image',{src,fit:'fill',resource:{
    id:'deck-graphics:paper',kind:'illustration',provider:'Fixture',title:'Paper',creator:'Test',
    sourceUrl:'https://example.org/paper',license:'CC0',licenseUrl:'https://example.org/license',
    attribution:'',attributionRequired:false,
  }});
  for(const item of [area,{...picture,sourceRegion:crop},{...picture,locked:true},element('text')]){
    for(const selection of [[item,picture],[picture,item]]) {
      assert.equal(canChangeImageFit(selection),false);
      for(const {value} of fitModes)assert.equal(imageFitPlan(selection,value),undefined);
    }
  }
});

test('a mixed fit changes only different modes, retaining the matching image and its crop',()=>{
  const framed=element('image',{src,fit:'cover',crop,imagePosition:{x:1,y:.5}});
  const custom=element('image',{src,fit:'crop',crop,imageSize:size,imageZoom:2});
  const slide=blankSlide();slide.elements=[framed,picture,custom];
  const deck=newDeck('Framing',[slide]);
  const plan=imageFitPlan(slide.elements,'cover')!;
  assert.equal(plan.crops,1);
  assert.deepEqual(plan.targets.map(e=>e.id),[picture.id,custom.id]);
  const saved=applyOperations(deck,plan.targets.map(e=>({op:'update_element' as const,slideId:slide.id,elementId:e.id,patch:imageFitPatch(plan.mode.value)})),0,'manual');
  assert.equal(saved.revision,1);
  const [retained,...rest]=validateDeck(JSON.parse(JSON.stringify(saved))).slides[0].elements;
  assert.deepEqual(retained.crop,crop);
  assert.deepEqual(retained.imagePosition,{x:1,y:.5});
  for(const image of rest){
    assert.equal(image.fit,'cover');assert(!hasImageCrop(image));assert.equal(image.imageZoom,undefined);
  }
  assert.deepEqual(custom.crop,crop);
  assert.equal(imageFitPlan([custom,framed],'contain')?.crops,2);
});

test('stretched and legacy cropped sources keep the same visible rectangle when opened, panned and saved',()=>{
  for (const fit of ['fill','contain','cover'] as const) {
    const e={...picture,crop,fit};
    const original=imageLayout(e,size);
    const start=initialCropImage(e,size),frame={x:0,y:0,w:e.w,h:e.h};
    assert(unchangedCrop(e,size,frame,start));
    assert(!unchangedCrop(e,size,{...frame,w:frame.w-1},start));
    const moved=panCropImage(start,frame,10,-2);
    assert(!unchangedCrop(e,size,frame,moved));
    const next={...e,...cropImagePatch(e,size,frame,moved)};
    const reopened=initialCropImage(next,size);
    assert.equal(next.fit,'fill');
    for(const key of ['x','y','w','h'] as const){
      assert.equal(start[key],original[key]);
      assert(Math.abs(reopened[key]-moved[key])<1e-7);
    }
    const reset=initialCropImage({...picture,fit:'cover'},size);
    assert.equal(cropImagePatch(next,size,frame,reset).fit,'crop');
  }
});
