import {workspaceBindings,commandKey} from '../src/command-bindings';
import {applyAppearance,captureAppearance,transformSelection} from '../src/core/shortcut-operations';
import {blankSlide,element,newDeck,validateDeck} from '../src/core/model';
import {applyImmutableOperations} from '../src/core/operations';
import {searchShortcuts} from '../src/shortcut-search';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {editorShortcut} from '../src/editor-shortcuts';

const canvas={canvas:true,objects:true,slides:false},rail={canvas:false,objects:false,slides:true};
const key={key:'®',code:'KeyR',shiftKey:false,altKey:true,metaKey:false,ctrlKey:false};
test('Option alignment uses physical keys, respects scope and leaves AltGr alone',()=>{
  assert.deepEqual(editorShortcut(key,canvas),{kind:'arrange',direction:'right'});
  assert.deepEqual(editorShortcut({...key,code:'KeyV',shiftKey:true},canvas),{kind:'arrange',direction:'y'});
  assert.equal(editorShortcut(key,rail),undefined);
  assert.equal(editorShortcut({...key,ctrlKey:true},canvas),undefined);
  assert.equal(editorShortcut({...key,metaKey:true},canvas),undefined);
});
test('tools and stacking require object scope and distinguish shifted keys',()=>{
  const line={...key,key:'l',code:'KeyL',altKey:false};
  assert.deepEqual(editorShortcut(line,canvas),{kind:'insert',tool:'line'});
  assert.deepEqual(editorShortcut({...line,key:'L',shiftKey:true},canvas),{kind:'insert',tool:'arrow'});
  assert.equal(editorShortcut(line,rail),undefined);
  assert.deepEqual(editorShortcut({...line,key:'}',code:'BracketRight',shiftKey:true,metaKey:true},canvas),{kind:'stack',direction:'front'});
  assert.deepEqual(editorShortcut({...line,key:'Enter',ctrlKey:true},rail),{kind:'addSlide'});
});

test('each documented workspace binding resolves to just one command, never from an unrelated control',()=>{
  assert.equal(new Set(workspaceBindings.map(([k])=>k)).size,workspaceBindings.length);
  for(const [chord,label] of workspaceBindings){
    const letter=chord.slice(-1);
    const event={...key,key:letter,code:'Key'+letter,altKey:false,metaKey:chord.includes('⌘'),shiftKey:chord.includes('⇧')};
    assert.equal(commandKey(label),chord);
    assert.deepEqual(editorShortcut(event,canvas),{kind:'workspace',label});
    assert.equal(editorShortcut(event,{...rail,slides:false}),undefined);
  }
});
test('style shortcuts handle Option characters and numeric opacity is limited to the canvas',()=>{
  for(const [code,symbol,kind] of [['KeyC','ç','copyStyle'],['KeyV','√','pasteStyle']]){
    const event={...key,key:symbol,code,metaKey:true};
    assert.deepEqual(editorShortcut(event,canvas),{kind});
    assert.equal(editorShortcut(event,rail),undefined);
  }
  const digit={...key,key:'5',code:'Digit5',altKey:false};
  assert.deepEqual(editorShortcut(digit,canvas),{kind:'opacity',value:.5});
  assert.equal(editorShortcut(digit,rail),undefined);
  assert.equal(editorShortcut({...digit,metaKey:true},canvas),undefined);
});
test('copying appearance preserves content, geometry, links and incompatible or locked elements',()=>{
  const source=element('text',{text:'Source',fontSize:44,fill:'#441155',x:20});
  const target=element('text',{text:'Target',x:165,link:'https://example.org/'});
  const slide=blankSlide();slide.elements=[target,element('text',{locked:true}),element('rect')];
  const ops=applyAppearance(slide,slide.elements,captureAppearance(source));
  assert.equal(ops.length,1);
  const doc=newDeck('Styles',[slide]),next=applyImmutableOperations(doc,ops,doc.revision,'manual');
  validateDeck(next);
  const result=next.slides[0].elements[0];
  assert.equal(result.fontSize,44);assert.equal(result.fill,source.fill);
  for(const field of ['text','link','x','id'] as const)assert.equal(result[field],target[field]);
});
test('flipping reflects a selection around its center and never partially moves a locked selection',()=>{
  const slide=blankSlide(),a=element('rect',{x:10,w:50}),b=element('rect',{x:120,w:40});
  slide.elements=[a,b];const ids=[a.id,b.id],doc=newDeck('Transforms',[slide]);
  const ops=transformSelection(slide,ids,'','flipX');
  const next=applyImmutableOperations(doc,ops,doc.revision,'manual');validateDeck(next);
  assert.deepEqual(next.slides[0].elements.map(e=>[e.x,e.flipX]),[[110,true],[10,true]]);
  b.locked=true;assert.deepEqual(transformSelection(slide,ids,'','rotate'),[]);
});
test('help finds translated actions and physical key names independently of modifier order',()=>{
  const sections=[['Tools',[['⌥⌘C','Copy style'],['⇧⌘C','Other'],['Option + Drag','Duplicate objects']]]] as const;
  for(const q of ['cmd+option+c','Alt Ctrl C','⌘⌥C'])assert.deepEqual(searchShortcuts(sections,q)[0][1],[sections[0][1][0]]);
  assert.equal(searchShortcuts(sections,'复制')[0][1].length,2);
  assert.deepEqual(searchShortcuts(sections,'not-a-command'),[]);
});
