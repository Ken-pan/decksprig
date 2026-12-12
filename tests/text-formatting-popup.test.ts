import test from 'node:test';
import assert from 'node:assert/strict';
import {formattingPlacement} from '../src/text-formatting-popup';
import {floatingPlacement} from '../src/ui-viewport';

const viewport={left:0,top:0,width:1440,height:900};
const dock={left:410,right:946,top:833,bottom:887};
const wide={left:18,right:1338,top:340,bottom:500};
function place(height:number,bar=dock,text=wide){
  const size={width:320,height};
  const button={left:bar.left+140,right:bar.left+200,top:bar.top+9,bottom:bar.bottom-9};
  const {anchor,options}=formattingPlacement(button,bar,text,bar===dock,size,viewport);
  const r=floatingPlacement(anchor,size,viewport,options);
  return {...r,bottom:r.top+Math.min(height,r.maxHeight)};
}

test('opening text presets keeps the menu column and the gap outside the whole dock',()=>{
  const closed=place(230),open=place(610);
  assert.equal(closed.left,open.left);
  assert.equal(closed.bottom,dock.top-8);
  assert.equal(open.bottom,closed.bottom);
  assert.equal(open.top,wide.bottom+8);
});

test('a floating text bar protects the paragraph at manual zoom',()=>{
  const bar={left:419,right:936,top:508,bottom:554};
  const r=place(610,bar);
  assert.equal(r.top,bar.bottom+8);
  assert.equal(r.bottom,viewport.height-12);
});

test('a footer paragraph leaves a menu beside a short line or above a full-width one',()=>{
  const line={...wide,top:620,bottom:760};
  assert.equal(place(460,dock,{...line,right:740}).left,dock.right+8);
  assert.equal(place(460,dock,line).bottom,line.top-8);
});
