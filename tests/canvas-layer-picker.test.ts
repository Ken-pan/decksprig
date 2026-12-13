import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canvasLayerPick,routeUnlockPick} from '../src/canvas-layer-picker';
import {element} from '../src/core/model';

const back=element('rect',{id:'back',x:100,y:204,w:620,h:310,group:'research'});
const front=element('rect',{id:'front',x:560,y:326,w:570,h:290,group:'delivery'});
const mark=element('rect',{id:'mark',x:606,y:397,w:84,h:84,locked:true});
const elements=[back,front,mark,{...mark,id:'hidden',hidden:true},{...mark,id:'artwork',designPattern:true},{...mark,id:'frame'}];
const frames=new Set(['frame']);

test('a pointer pick keeps locked objects in stacking order and skips hidden, decorative and layout-only items',()=>{
  const point={x:648,y:438};
  const pick=canvasLayerPick(elements,.6,frames,point);
  assert.deepEqual(pick.point,point);
  assert.deepEqual(pick.stack.map(e=>[e.id,e.locked]),[['mark',true],['front',false],['back',false]]);
  assert.deepEqual(canvasLayerPick(elements,1,frames,{x:50,y:50}).stack,[]);
});

test('a toolbar or keyboard pick reuses the selection point when only the edges overlap',()=>{
  const point={x:645,y:364};
  const pick=canvasLayerPick(elements,1,frames,front,point);
  assert.deepEqual(pick.point,point);
  assert.deepEqual(pick.stack,[front,back]);
  assert.deepEqual(canvasLayerPick(elements,1,frames,front).stack,[front]);
});

test('a stale hit or a point without overlap falls back to the selected object center',()=>{
  const inset=element('rect',{id:'inset',x:810,y:435,w:72,h:72});
  const all=[...elements,inset];
  for(const point of [{x:1110,y:590},{x:200,y:240}]) {
    const pick=canvasLayerPick(all,1,frames,front,point);
    assert.deepEqual(pick.point,{x:845,y:471});
    assert.deepEqual(pick.stack,[inset,front]);
  }
  assert.deepEqual(canvasLayerPick(all,1,frames,inset,{x:645,y:364}).stack,[inset,front]);
});

test('pointer tolerance remains six screen pixels at different zoom levels',()=>{
  const near={x:730,y:364};
  assert.deepEqual(canvasLayerPick(elements,.5,frames,near).stack,[front,back]);
  assert.deepEqual(canvasLayerPick(elements,2,frames,near).stack,[front]);
});

test('only Alt pointer clicks on Unlock over artwork are claimed by the canvas',()=>{
  const listeners=new Map<string,(event:Partial<MouseEvent>)=>void>();
  const stage={
    addEventListener:(type:string,handler:(event:Partial<MouseEvent>)=>void)=>listeners.set(type,handler),
    removeEventListener:(type:string)=>listeners.delete(type),
  } as unknown as HTMLElement;
  const picked:number[][]=[];
  const dispose=routeUnlockPick(stage,(x,y)=>{
    if(!canvasLayerPick(elements,1,frames,{x,y}).stack.length)return false;
    picked.push([x,y]);return true;
  });
  const unlock={closest:()=>unlock} as unknown as Element;
  const other={closest:()=>null} as unknown as Element;
  const activate=(downAlt:boolean,altKey:boolean,detail=1,target=unlock,button=0,x=645)=>{
    let prevented=false,stopped=false;
    listeners.get('pointerdown')!({target,button,altKey:downAlt});
    listeners.get('click')!({target,button,altKey,detail,clientX:x,clientY:364,preventDefault:()=>{prevented=true;},stopPropagation:()=>{stopped=true;}});
    assert.equal(prevented,stopped);
    return prevented;
  };
  assert.equal(activate(true,true),true);
  assert.equal(activate(true,false),true); // Alt released between press and release.
  assert.equal(activate(false,false),false);
  assert.equal(activate(false,true,0),false); // Keyboard activation.
  assert.equal(activate(true,true,1,other),false);
  assert.equal(activate(true,true,1,unlock,2),false);
  assert.equal(activate(true,true,1,unlock,0,40),false);
  assert.deepEqual(picked,[[645,364],[645,364]]);
  dispose();
  assert.equal(listeners.size,0);
});
