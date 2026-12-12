import {test} from 'node:test';
import assert from 'node:assert/strict';
import {alignmentPanelArea,alignmentScroll,AlignmentViews,sameScrollView} from '../src/alignment-viewport';
import {floatingPlacement} from '../src/ui-viewport';

const view={left:196,top:60,right:1160,bottom:820};
const aligned={left:262,top:-197,right:1054,bottom:-38};

const original={left:1111,top:640,clientWidth:536,clientHeight:225,scrollWidth:2776,scrollHeight:1490};
const atTop={...original,top:132};

test('undo and redo restore the exact alignment pan once across multiple controls',()=>{
  const views=new AlignmentViews(),context={activeId:'page'},ids=['a','b','c'];
  views.record(context,ids,original,atTop);
  assert.equal(views.take(context),undefined);
  assert.deepEqual(views.take(undefined,context),{ids,from:atTop,to:original});
  assert.equal(views.take(undefined,context),undefined);
  assert.deepEqual(views.take(context),{ids,from:original,to:atTop});
  assert.equal(views.take(context),undefined);
});

test('adjacent alignments follow their own entries while a new branch discards redo',()=>{
  const views=new AlignmentViews(),first={},second={},other={},left={...atTop,left:120};
  views.record(first,['a'],original,atTop);
  views.record(second,['b'],atTop,left);
  assert.equal(views.take(first,second)?.to,atTop);
  assert.equal(views.take(undefined,first)?.to,original);
  assert.equal(views.take(first,second)?.to,atTop);
  assert.equal(views.take(other),undefined);
  assert.equal(views.take(first,other),undefined);
  assert.equal(views.take(undefined,{...first}),undefined);
  assert.equal(views.take(undefined,first)?.to,original);
});

test('stationary alignments leave no pan and subsequent navigation invalidates the saved view',()=>{
  const views=new AlignmentViews(),context={};
  views.record(context,[],original,{...original});
  assert.equal(views.take(undefined,context),undefined);
  assert(sameScrollView(original,{...original}));
  for(const key of Object.keys(original) as (keyof typeof original)[]){
    assert(!sameScrollView(original,{...original,[key]:original[key]+30}),key);
  }
});

test('aligning to the slide top at 150% reveals only the clipped axis',()=>{
  const {left,top}=alignmentScroll(aligned,view);
  assert.equal(left,0);
  assert.equal(aligned.top-top,view.top+12);
  assert.deepEqual(alignmentScroll({...aligned,top:aligned.top-top,bottom:aligned.bottom-top},view),{left:0,top:0});
});

test('visible geometry and wide selections spanning the stage keep their existing scroll position',()=>{
  for(const target of [view,{left:200,top:61,right:1158,bottom:799},{left:-10,top:35,right:1200,bottom:910}]){
    assert.deepEqual(alignmentScroll(target,view),{left:0,top:0});
  }
});

test('fractional bounds clear the closest edge without scrolling unrelated axes',()=>{
  assert.deepEqual(alignmentScroll({left:195.6,right:480,top:240,bottom:819},view),{left:-13,top:0});
  assert.deepEqual(alignmentScroll({left:1120,right:1178.2,top:720,bottom:860},view),{left:31,top:52});
  assert.deepEqual(alignmentScroll({left:193,right:1153,top:200,bottom:400},view),{left:-5,top:0});
});

test('an oversized result fully outside the stage reveals its nearest end',()=>{
  assert.deepEqual(alignmentScroll({left:-1000,right:150,top:880,bottom:1800},view),{left:-1010,top:820});
});

test('the panel fits beside a small selection and below a large one without covering either inspector',()=>{
  const viewport={left:0,top:0,width:1440,height:900},size={width:284,height:271};
  const anchor={left:564,right:636,top:115,bottom:160};
  for(const [avoid,expected] of [
    [{left:506,top:323,right:833,bottom:465},'beside'],
    [{left:262,top:200,right:1054,bottom:544},'below'],
  ] as const){
    const result=alignmentPanelArea(anchor,avoid,view,viewport,size);
    assert(result);
    const pos=floatingPlacement(result.bounds,size,result.area,{avoid,minHeight:160});
    assert.equal(pos.placement,expected);
    assert(pos.left>=view.left&&pos.left+size.width<=view.right);
    assert(pos.left>=avoid.right||pos.top>=avoid.bottom);
  }
  assert.equal(alignmentPanelArea(anchor,view,view,viewport,size),undefined);
});
