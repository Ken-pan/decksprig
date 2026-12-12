import {test} from 'node:test';
import assert from 'node:assert/strict';
import {element, blankSlide, GroupLayoutSchema} from '../src/core/model';
import {textLayoutFingerprint} from '../src/core/native-text-render';
import {inspectFixedText, canUseAutoHeight, verticallyClipped} from '../src/components/text-overflow';

test('fixed text detects clipping at either edge, independent of scaled canvas coordinates', () => {
  for (const top of [0,-68,-136]) assert(verticallyClipped(120,top,256));
  assert(verticallyClipped(120,20,104));
  assert(!verticallyClipped(120,20,100));
  assert(!verticallyClipped(120,0,121));
  assert(!verticallyClipped(120,-1,120));
  assert(!verticallyClipped(0,0,200));
});

test('only content in a fixed, clipping body text box qualifies', () => {
  const text = element('text',{text:'Studio notes',textSizing:'fixed'});
  assert(inspectFixedText(text));
  assert(!inspectFixedText(element('rect')));
  assert(!inspectFixedText({...text,textSizing:'auto-height'}));
  assert(!inspectFixedText({...text,textSizing:'auto-width'}));
  assert(!inspectFixedText({...text,clipText:false}));
  assert(!inspectFixedText({...text,hidden:true}));
  assert(!inspectFixedText({...text,pageElement:{kind:'footer'}}));
  assert(!inspectFixedText({...text,nativeTextLayout:{fingerprint:textLayoutFingerprint(text),runs:[],outline:{src:'data:image/svg+xml,%3Csvg/%3E',x:0,y:0,w:10,h:10}}}));
});

test('locked, line-limited and nested auto layout text cannot be expanded directly', () => {
  const slide = blankSlide(), text = element('text',{text:'Hello',group:'inner'});
  slide.elements.push(text);
  slide.groups = [{id:'inner',name:'Inner',parent:'outer'}];
  assert(canUseAutoHeight(slide,text));
  assert(!canUseAutoHeight(slide,{...text,locked:true}));
  assert(!canUseAutoHeight(slide,{...text,maxLines:1}));
  slide.autoLayouts = [GroupLayoutSchema.parse({
    id:'outer',name:'Layout',direction:'vertical',gap:0,padding:{top:0,left:0,right:0,bottom:0},align:'start',justify:'start',
    columns:1,x:0,y:0,w:500,h:320,widthMode:'fixed',heightMode:'fixed',order:['inner']
  })];
  assert(!canUseAutoHeight(slide,text));
});
