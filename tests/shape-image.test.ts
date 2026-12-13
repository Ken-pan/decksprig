import {shapeFillStyle} from "../src/core/image-style";
import {inspectorCapabilities} from "../src/core/inspector-properties";
import {test} from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {blankSlide,element,newDeck} from '../src/core/model';
import {SHAPE_TOOLS,shapePreset} from '../src/core/shapes';
import {applyOperations} from '../src/core/operations';
import {shapeAtPoint,shapeImageOperation} from '../src/core/shape-image';
import {cornerLimit,cornerOffset,draggedRadius} from '../src/core/rectangle-corner';
import {buildPptx} from '../src/core/pptx-export';
import {buildHtml} from '../src/core/export';

const src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const photo=element('image',{src,imageSize:{w:400,h:200}});
function shapes(){
  const slide=blankSlide();
  slide.elements=SHAPE_TOOLS.filter(kind=>kind!=='line').map((kind,i)=>{
    const preset=shapePreset(kind);
    return element(preset.type,{...preset,x:i%5*240+40,y:50+Math.floor(i/5)*250,w:180,h:180,
      name:kind,fontFamily:'Arial',text:kind==='roundrect'?'Caption':'',stroke:'#096655',strokeWidth:3,fill:'#eeaa11'});
  });
  return newDeck('Shape fills',[slide]);
}
test('a single image changes only the fill in every closed shape, leaving the editable object intact',()=>{
  const original=shapes(),slide=original.slides[0];
  const next=applyOperations(original,slide.elements.map(e=>shapeImageOperation(slide,e.id,photo)),original.revision);
  const filled=next.slides[0];
  assert.equal(filled.elements.length,slide.elements.length);
  for(const [i,e] of filled.elements.entries()){
    assert.deepEqual(JSON.parse(JSON.stringify(e)),JSON.parse(JSON.stringify({...slide.elements[i],src,fit:'cover',imageSize:photo.imageSize})));
  }
  const clear=applyOperations(next,filled.elements.map(e=>shapeImageOperation(filled,e.id)),next.revision);
  assert.deepEqual(JSON.parse(JSON.stringify(clear.slides[0].elements)),JSON.parse(JSON.stringify(slide.elements)));
});
test('hit testing honors the actual contour, locked objects, and foreground layers',()=>{
  const s=blankSlide(),star=element('rect',{shape:'star',x:10,y:10,w:180,h:180}),pt={x:100,y:100};
  assert.equal(shapeAtPoint([star],pt)?.id,star.id);
  assert.equal(shapeAtPoint([star],{x:11,y:11}),undefined);
  for(const e of [element('text',{x:10,y:10,w:180,h:180}),{...star,locked:true},element('line',{x:10,y:10,w:180,h:180})]){
    s.elements=[e];assert.throws(()=>shapeImageOperation(s,e.id,photo));
    assert.equal(shapeAtPoint([star,e],pt),undefined);
  }
});
test('corner drag follows zoom, rotation and reflection and clamps to the visible radius',()=>{
  const r=element('rect',{w:240,h:120,radius:0});
  for(const scale of [1,1.25,2]){
    const delta=cornerOffset({...r,radius:28},scale)-cornerOffset(r,scale);
    assert.equal(draggedRadius(r,scale,delta,delta),28);
    assert.equal(draggedRadius({...r,rotation:90},scale,-delta,delta),28);
    assert.equal(draggedRadius({...r,flipX:true},scale,-delta,delta),28);
    assert.equal(draggedRadius(r,scale,300,300),60);
    assert.equal(draggedRadius({...r,radius:80},scale,-300,-300),0);
  }
  assert.equal(cornerLimit({...r,w:1600,h:1200}),500);
});
test('HTML and PowerPoint keep one editable shape per fill with center crop, stroke and text',async()=>{
  const d=shapes(),slide=d.slides[0],count=slide.elements.length;
  const filled=applyOperations(d,slide.elements.map(e=>shapeImageOperation(slide,e.id,photo)),d.revision);
  const html=await(await buildHtml(filled)).text();
  assert.ok(html.includes('object-fit:cover')&&html.includes('clipPath')&&html.includes(src));
  const zip=await JSZip.loadAsync(await buildPptx(filled));
  const xml=await zip.file('ppt/slides/slide1.xml')!.async('string');
  assert.equal((xml.match(/<p:sp>/g)??[]).length,count);
  assert.equal((xml.match(/<p:pic>/g)??[]).length,0);
  assert.equal((xml.match(/<a:blipFill>/g)??[]).length,count);
  assert.equal((xml.match(/<a:srcRect l="25000" t="0" r="25000" b="0"\/>/g)??[]).length,count);
  assert.ok(xml.includes('Caption')&&xml.includes('a:custGeom')&&xml.includes('roundRect'));
  for(const shape of xml.match(/<p:sp>[\s\S]*?<\/p:sp>/g)??[]){
    assert.match(shape,/<a:blipFill><a:blip r:embed="rId\d+"/);
    assert.match(shape,/<\/a:blipFill><a:ln/);
  }
});

test('off-center fills keep their framing on replacement and export, and clear it with the fill', async()=>{
  const d=shapes(),slide=d.slides[0];
  const placed=applyOperations(d,slide.elements.map(e=>shapeImageOperation(slide,e.id,photo)),d.revision);
  const moved=applyOperations(placed,slide.elements.map(e=>({op:'update_element' as const,slideId:slide.id,elementId:e.id,patch:{imagePosition:{x:.8,y:.5}}})),placed.revision);
  const current=moved.slides[0],id=current.elements[0].id;
  const replaced=applyOperations(moved,[shapeImageOperation(current,id,{...photo,imageSize:{w:800,h:400}})],moved.revision);
  const next=replaced.slides[0];
  assert.deepEqual(next.elements[0].imagePosition,{x:.8,y:.5});
  assert.equal(shapeFillStyle(next.elements[0]),'object-fit:cover;object-position:80% 50%');
  for(const selected of [[next.elements[0]],[next.elements[0],slide.elements[1]],[slide.elements[0],next.elements[1]]]){
    assert.equal(inspectorCapabilities(selected).fill,false);
  }
  const zip=await JSZip.loadAsync(await buildPptx(replaced));
  const xml=await zip.file('ppt/slides/slide1.xml')!.async('string');
  assert.equal((xml.match(/<a:srcRect l="40000" t="0" r="10000" b="0"\/>/g)??[]).length,current.elements.length);
  const cleared=applyOperations(replaced,[shapeImageOperation(next,id)],replaced.revision);
  assert.equal(cleared.slides[0].elements[0].imagePosition,undefined);
  assert.equal(inspectorCapabilities([cleared.slides[0].elements[0]]).fill,true);
});
