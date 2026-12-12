import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankSlide,element,newDeck,validateDeck,type GroupLayout} from '../src/core/model';
import {applyOperations} from '../src/core/operations';
import {createContainerTree,descendants} from '../src/core/container-tree';
import {layerChildren,layerMove,type LayerDrop} from '../src/core/layer-move';
const flow=(id:string,order:string[]):GroupLayout=>({id,name:id,order,direction:'horizontal',gap:10,padding:{top:0,right:0,bottom:0,left:0},align:'start',justify:'start',columns:2,x:100,y:100,w:500,h:100,widthMode:'fixed',heightMode:'fixed'});
function fixture(){const s=blankSlide();s.id='s';s.groups=[{id:'left',name:'Left'},{id:'nested',name:'Nested',parent:'left'},{id:'right',name:'Right'}];s.elements=[element('rect',{id:'a',group:'left',x:10,y:20,w:50,h:40}),element('rect',{id:'b',group:'nested',x:80,y:20,w:50,h:40}),element('rect',{id:'hidden',group:'nested',hidden:true,x:80,y:70}),element('rect',{id:'c',group:'right',x:200,y:20,w:60,h:40}),element('rect',{id:'d',group:'right',x:300,y:20,w:60,h:40}),element('text',{id:'outside',text:'Preserve me',x:500,y:500})];return s;}
function moved(s=fixture(),ids=['a'],drop:LayerDrop={target:'right',position:'inside'}){const plan=layerMove(s,ids,drop);assert.equal(plan.reason,undefined);const d=newDeck('Layer moves',[s]);return {plan,before:d,after:applyOperations(d,plan.operations)};}
test('plain layer sorting follows front-first display while preserving geometry and source data',()=>{const s=fixture();s.source={provider:'Fixture',render:'data:image/png;base64,iVBORw0KGgo=',warnings:[],fidelity:'converted'};const before=structuredClone(s),{after}=moved(s,['c'],{target:'d',position:'before'});const next=after.slides[0];assert.deepEqual(layerChildren(createContainerTree(next),'right'),['c','d']);for(const e of next.elements)assert.deepEqual(e,before.elements.find(v=>v.id===e.id));assert.deepEqual(next.source,before.source);assert.deepEqual(s,before);});
test('moving a leaf between plain containers preserves absolute geometry and clears parent Fill constraints',()=>{const s=fixture();s.elements[0].layoutItem={widthMode:'fill',heightMode:'fixed',basisW:50};const {after}=moved(s);const a=after.slides[0].elements.find(e=>e.id==='a')!;assert.equal(a.group,'right');assert.equal(a.x,10);assert.equal(a.y,20);assert.equal(a.layoutItem,undefined);assert.equal(a.id,'a');});
test('auto-layout sorting changes flow order and spatial placement in the same transaction',()=>{const s=fixture();s.autoLayouts=[flow('right',['c','d'])];const {after}=moved(s,['d'],{target:'c',position:'before'});const next=after.slides[0];assert.deepEqual(next.autoLayouts![0].order,['d','c']);assert.equal(next.elements.find(e=>e.id==='d')!.x,100);assert.equal(next.elements.find(e=>e.id==='c')!.x,170);validateDeck(after);});
test('cross-flow moves update both direct orders and move a nested container including hidden descendants',()=>{const s=fixture();s.autoLayouts=[flow('left',['a','nested']),flow('right',['c','d']),flow('nested',['b','hidden'])];const internal=s.autoLayouts[2];const {after}=moved(s,['nested'],{target:'c',position:'after'});const next=after.slides[0];assert.equal(next.groups!.find(g=>g.id==='nested')!.parent,'right');assert.deepEqual(next.autoLayouts!.find(l=>l.id==='left')!.order,['a']);assert.deepEqual(next.autoLayouts!.find(l=>l.id==='right')!.order,['c','nested','d']);assert.deepEqual(next.autoLayouts!.find(l=>l.id==='nested')!.order,internal.order);assert.deepEqual(descendants(next,'nested').map(e=>e.id).sort(),['b','hidden']);assert(next.elements.find(e=>e.id==='hidden')!.hidden);validateDeck(after);});
test('moving the last member lifts it out and cleans empty wrappers without invalid destination orders',()=>{const s=fixture();s.elements=s.elements.filter(e=>e.id!=='hidden');s.autoLayouts=[flow('left',['a','nested']),flow('nested',['b'])];const {after}=moved(s,['b'],{target:'a',position:'after'});const next=after.slides[0];assert(!next.groups!.some(g=>g.id==='nested'));assert.deepEqual(next.autoLayouts!.find(l=>l.id==='left')!.order,['a','b']);assert.equal(next.elements.find(e=>e.id==='b')!.group,'left');validateDeck(after);});
test('moving to Slide preserves background paint slots and complete group identity',()=>{const s=fixture();const pattern=element('image',{id:'pattern',src:'data:image/png;base64,iVBORw0KGgo=',designPattern:true,locked:true});s.elements.unshift(pattern);const {after}=moved(s,['nested'],{target:null,position:'inside'});const next=after.slides[0];assert.equal(next.elements[0].id,'pattern');assert.deepEqual(next.elements[0],pattern);assert.equal(next.groups!.find(g=>g.id==='nested')!.parent,undefined);assert.equal(new Set(next.elements.map(e=>e.id)).size,s.elements.length);validateDeck(after);});
test('multi-selection keeps visible order and does not duplicate selected descendants',()=>{const s=fixture();const {plan,after}=moved(s,['a','nested','b'],{target:'right',position:'inside'});assert.deepEqual(plan.ids,['nested','a']);assert.equal(after.slides[0].groups!.find(g=>g.id==='nested')!.parent,'right');assert.equal(after.slides[0].elements.find(e=>e.id==='a')!.group,'right');assert.equal(after.slides[0].elements.length,s.elements.length);});
test('cycles, locked subtrees, affected locked flows and stale target IDs return non-mutating reasons',()=>{const s=fixture(),before=structuredClone(s);assert.match(layerMove(s,['left'],{target:'nested',position:'inside'}).reason!,/descendants/);assert.match(layerMove(s,['left'],{target:'left',position:'inside'}).reason!,/itself/);assert.match(layerMove(s,['a'],{target:'missing',position:'before'}).reason!,/destination/);assert.deepEqual(s,before);s.elements.find(e=>e.id==='hidden')!.locked=true;assert.match(layerMove(s,['nested'],{target:'right',position:'inside'}).reason!,/Unlock/);s.autoLayouts=[flow('left',['a','nested'])];assert.match(layerMove(s,['a'],{target:'right',position:'inside'}).reason!,/auto layout/);});
test('same-position drops are idempotent and a deep subtree cannot exceed nesting limits',()=>{const s=fixture();assert.deepEqual(layerMove(s,['c'],{target:'d',position:'after'}).operations,[]);for(let n=0;n<32;n++)s.groups!.push({id:`g${n}`,name:`G${n}`,parent:n?`g${n-1}`:undefined});s.elements.push(element('rect',{id:'deep',group:'g31'}));assert.match(layerMove(s,['nested'],{target:'g31',position:'inside'}).reason!,/32 levels/);});

test('moving a single layer does not normalize unrelated interleaved and locked objects',()=>{
 const s=blankSlide();
 s.groups=[{id:'stack',name:'Annotations'}];
 s.elements=[element('rect',{id:'low',group:'stack'}),element('rect',{id:'fixed',locked:true}),
  element('rect',{id:'high',group:'stack'}),element('rect',{id:'label'}),element('rect',{id:'title'})];
 for(const [ids,drop,expected] of [
  [['title'],{target:'label',position:'after'},['low','fixed','high','title','label']],
  [['label'],{target:'title',position:'before'},['low','fixed','high','title','label']],
  [['stack'],{target:'title',position:'before'},['fixed','label','title','low','high']],
  [['title'],{target:'stack',position:'after'},['low','fixed','title','high','label']],
  [['label'],{target:'high',position:'after'},['low','fixed','label','high','title']],
 ] as [string[],LayerDrop,string[]][]){
  const {after}=moved(s,ids,drop);
  assert.deepEqual(after.slides[0].elements.map(e=>e.id),expected);
  assert.deepEqual(after.slides[0].elements.find(e=>e.id==='fixed'),s.elements[1]);
 }
});
test('moving the last child beside its former wrapper preserves neighboring stack order',()=>{
 const s=blankSlide();s.groups=[{id:'unit',name:'Single'}];
 s.elements=['back','inside','front'].map(id=>element('rect',{id,...(id==='inside'?{group:'unit'}:{})}));
 const {after}=moved(s,['inside'],{target:'unit',position:'before'});
 assert.deepEqual(after.slides[0].elements.map(e=>e.id),['back','inside','front']);
 assert.equal(after.slides[0].groups?.length??0,0);
});
