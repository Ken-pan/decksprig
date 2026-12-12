import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useDesktopToolRow, clearToolEdge, positionEditingToolbar, positionSelectionToolbar, unionRects } from '../src/selection-toolbar-position';

const boundary = {left: 200, top: 100, right: 1100, bottom: 700};
const size = {width: 320, height: 40};
test('object toolbar is centered ten screen pixels above its selection', () => {
  assert.deepEqual(positionSelectionToolbar({left: 400, top: 300, right: 800, bottom: 500}, size, boundary), {x: 440, y: 250, placement: 'top'});
});
test('toolbar flips below an object at the top, and shifts inside the left/right canvas boundaries', () => {
  assert.deepEqual(positionSelectionToolbar({left: 200, top: 100, right: 220, bottom: 130}, size, boundary), {x: 208, y: 140, placement: 'bottom'});
  assert.deepEqual(positionSelectionToolbar({left: 1080, top: 600, right: 1120, bottom: 640}, size, boundary), {x: 772, y: 550, placement: 'top'});
});
test('partially clipped or viewport-filling selections remain reachable; offscreen selections hide', () => {
  const result = positionSelectionToolbar({left: 0, top: 0, right: 1440, bottom: 810}, size, boundary)!;
  assert.ok(result.x >= 208 && result.x + size.width <= 1092 && result.y >= 108 && result.y + size.height <= 692);
  assert.equal(positionSelectionToolbar({left: 0, top: 0, right: 100, bottom: 90}, size, boundary), null);
});
test('a tall narrow object uses the side when neither above nor below fits', () => {
  assert.deepEqual(positionSelectionToolbar({left: 400, top: 105, right: 450, bottom: 695}, size, boundary), {x: 460, y: 380, placement: 'right'});
});
test('mobile toolbar fits a narrow canvas and a keyboard-reduced viewport', () => {
  const result = positionSelectionToolbar({left: 12, top: 120, right: 308, bottom: 160}, {width: 288, height: 52}, {left: 0, top: 96, right: 320, bottom: 280})!;
  assert.deepEqual(result, {x: 16, y: 170, placement: 'bottom'});
  assert.equal(positionSelectionToolbar(boundary, size, {left: 0, top: 0, right: 100, bottom: 100}), null);
});
test('multi-selection uses the union, and a caret with zero width can be an anchor', () => {
  assert.deepEqual(unionRects([{left: 400, top: 300, right: 500, bottom: 350}, {left: 600, top: 400, right: 800, bottom: 500}]), {left: 400, top: 300, right: 800, bottom: 500});
  assert.deepEqual(positionSelectionToolbar({left: 700, top: 300, right: 700, bottom: 325}, size, boundary), {x: 540, y: 250, placement: 'top'});
});

test('inline formatting keeps the whole paragraph visible and avoids the title when possible',()=>{
  const frame={left:400,top:300,right:800,bottom:450};
  const word={left:410,top:365,right:438,bottom:390};
  const title={left:400,top:200,right:800,bottom:270};
  assert.deepEqual(positionEditingToolbar(frame,word,size,boundary,()=>[title]),{x:440,y:460,placement:'bottom'});
  assert.deepEqual(positionEditingToolbar(frame,word,size,boundary,()=>[{...title,right:420}]),{x:440,y:250,placement:'top'});
  assert.deepEqual(positionEditingToolbar(boundary,word,size,boundary,()=>[]),positionSelectionToolbar(word,size,boundary));
});

test('text tools find clear space around a small page with both heading and caption',()=>{
  const frame={left:172,top:194,right:440,bottom:244};
  const title={left:173,top:150,right:493,bottom:184};
  const footer={left:173,top:297,right:420,bottom:308};
  const section={left:172,top:128,right:370,bottom:136};
  const size={width:518,height:46};
  const position=positionEditingToolbar(frame,null,size,{top:56,left:0,right:696,bottom:364},()=>[section,title,footer]);
  assert.ok(position&&position.y+size.height<=section.top);
});

test('compact fit reserves the footer when neither margin clears a desktop toolbar',()=>{
  const page={left:125,right:411,top:141,bottom:302},view={left:0,right:536,top:142,bottom:318};
  assert.equal(useDesktopToolRow(page,view,false),true);
  assert.equal(useDesktopToolRow(page,view,true),true);
  assert.equal(clearToolEdge(page,page,view,{width:288,height:58}),null);
  assert.equal(useDesktopToolRow(page,boundary,true),false);
  const narrow={left:0,right:504,top:140,bottom:710};
  const art={left:32,right:472,top:257,bottom:505};
  assert.equal(useDesktopToolRow(art,narrow,false),true);
  assert.equal(clearToolEdge(art,art,narrow,{width:744,height:58}),null);
});

test('desktop fit uses the nearest margin, respecting both panels and the group path',()=>{
  const slide={left:235,top:169,right:1122,bottom:668},view={left:196,top:46,right:1160,bottom:820};
  const top={left:210,top:200,right:310,bottom:255},bottom={left:1080,top:611,right:1130,bottom:655};
  assert.equal(useDesktopToolRow(slide,view,false),false);
  assert.deepEqual(clearToolEdge(slide,top,view,size),{x:204,y:119,placement:'top'});
  assert.deepEqual(clearToolEdge(slide,bottom,view,size),{x:832,y:678,placement:'bottom'});
  assert.deepEqual(clearToolEdge(slide,top,{...view,top:125},size),{x:204,y:678,placement:'bottom'});
});

test('large desktop object actions stay on the page axis as the selection grows',()=>{
  const slide={left:235,top:169,right:1122,bottom:668},view={left:196,top:46,right:1160,bottom:820};
  const size={width:404,height:46};
  for(const anchor of [slide,{left:210,top:200,right:310,bottom:255},{left:1080,top:611,right:1130,bottom:655}]){
    assert.deepEqual(clearToolEdge(slide,anchor,view,size,true),{x:476.5,y:107,placement:'top'});
    assert.deepEqual(clearToolEdge(slide,anchor,{...view,top:125},size,true),{x:476.5,y:684,placement:'bottom'});
    assert.equal(clearToolEdge(slide,anchor,{...view,top:125,bottom:695},size,true),null);
  }
});
