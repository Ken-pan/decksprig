import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankSlide,element} from '../src/core/model';
import {createContainerTree} from '../src/core/container-tree';
import {browseLayers,layerCaption,layerRangeSelection} from '../src/core/layer-browser';

function makeTree(){
 const s=blankSlide();
 s.groups=[{id:'parent',name:'Research'},{id:'nested',parent:'parent',name:'Details'}];
 s.elements=[
   element('rect',{id:'swatch',name:'Chip',x:40,y:32,hidden:true}),
   element('text',{id:'body',name:'Findings',group:'nested',text:'Early '.repeat(65)+'Café 系列',locked:true}),
   element('rect',{id:'token',name:'Chip',x:60,y:48,group:'nested',text:'Shape label'}),
   element('text',{id:'heading',name:'Note',text:'Discovery',group:'parent'}),
 ];
 return createContainerTree(s);
}
test('layer search skips contextual ancestors and finds a single nested result even when collapsed',()=>{
 const tree=makeTree(), folded=['parent'];
 assert.deepEqual(browseLayers(tree,folded,'').map(row=>row.id),['parent','swatch']);
 const results=browseLayers(tree,folded,' CAFe\u0301 ');
 assert.deepEqual(results.map(row=>row.id),['body']);
 assert.equal(results[0].depth,0);
 assert.equal(results[0].context,'Details');
 assert.match(layerCaption(results[0],'  CAFÉ '),/^…Café 系列$/);
 assert.deepEqual(layerRangeSelection(results,'body','body',tree),['body']);
 assert.ok(tree.elements.get('body')?.locked);
 assert.deepEqual(browseLayers(tree,folded,'Research').map(row=>row.id),['parent']);
 assert.deepEqual(browseLayers(tree,[],'').map(row=>row.depth),[0,1,1,2,2,0]);
});
test('same-name objects retain stack order, coordinates and visibility with no source changes',()=>{
 const tree=makeTree(),before=JSON.stringify([...tree.elements.values()]);
 const hits=browseLayers(tree,[],'chip');
 assert.deepEqual(hits.map(row=>[row.id,layerCaption(row,'chip')]),[['token','X 60 · Y 48'],['swatch','X 40 · Y 32']]);
 assert.equal(hits[1].layer?.hidden,true);
 assert.equal(JSON.stringify([...tree.elements.values()]),before);
 assert.deepEqual(browseLayers(tree,[],'no match'),[]);
});

test('text inside a shape remains searchable even under a collapsed group',()=>{
 const [match]=browseLayers(makeTree(),['parent'],'shape lab');
 assert.equal(match.id,'token');
 assert.equal(layerCaption(match,'shape lab'),'Shape label');
});

test('late layer matches survive compatibility characters and whitespace normalization',()=>{
 const s=blankSlide(),text='A long introduction to '.repeat(5)+'Ｏﬃce　研究';
 s.elements=[element('text',{name:'Title',text})];
 const rows=browseLayers(createContainerTree(s),[],'office 研究');
 assert.equal(rows.length,1);
 assert.equal(layerCaption(rows[0],'office 研究'),'…Ｏﬃce 研究');
});
