import { searchResultCopy, searchSelection } from '../src/search-result-copy';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { documentSearchActions, blockSearchActions, findSearchActions, selectionSearchActions, workspaceSearchActions, workspaceCommandBlocked, type SearchAction } from '../src/search-actions';
import { templateDeck } from '../src/core/templates';
import { blankSlide, element, newDeck } from '../src/core/model';
const action = (id: string, label: string, extra: Partial<SearchAction> = {}): SearchAction => ({id, label, kind: 'command', disabled: false, run() {}, ...extra});

test('search accepts Unicode and spaced queries and prioritizes exact labels over content matches', () => {
  const actions = [action('content', 'Other', {searchText: 'budget 图表'}), action('prefix', 'Budget review'), action('exact', 'Budget')];
  assert.deepEqual(findSearchActions(actions, '  ＢＵＤＧＥＴ ').map(a => a.id), ['exact','prefix','content']);
  assert.deepEqual(findSearchActions(actions, 'budget   图表').map(a => a.id), ['content']);
});
test('quick suggestions do not restrict typed queries or the full command browser', () => {
  const actions = [action('common','Insert text',{suggested:true}),action('more','Insert table'),action('blocked','Export',{disabled:true})];
  assert.deepEqual(findSearchActions(actions,'','all',true).map(a=>a.id),['common']);
  assert.deepEqual(findSearchActions(actions,'insert','all',true).map(a=>a.id),['common','more']);
  assert.equal(findSearchActions(actions,'').length,3);
  assert.equal(findSearchActions(actions,'export')[0].disabled,true);
});
test('duplicate object labels retain distinct slide destinations and navigation does not change documents', () => {
  const deck=templateDeck('portfolio'), calls: string[][]=[];
  deck.slides=deck.slides.slice(0,2);
  deck.slides[0].title='First evidence';deck.slides[1].title='Second evidence';
  deck.slides.forEach(slide=>{slide.elements=slide.elements.filter(e=>e.type==='text').slice(0,1);slide.elements[0].name='Evidence';slide.elements[0].text='Find this evidence';slide.elements[0].hidden=true;});
  deck.slides[0].id='source:slide';deck.slides[1].id='source';
  deck.slides[0].elements[0].id='object';deck.slides[1].elements[0].id='slide:object';
  const before=JSON.stringify(deck), actions=documentSearchActions(deck,(slide,id)=>calls.push([slide,id??'']));
  const objects=findSearchActions(actions,'find this','object');assert.equal(objects.length,2);assert.notEqual(objects[0].id,objects[1].id);
  objects[1].run();assert.deepEqual(calls,[[deck.slides[1].id,deck.slides[1].elements[0].id]]);
  assert.match(objects[1].detail!,/Slide 2 · Hidden/);assert.equal(JSON.stringify(deck),before);
  assert.equal(documentSearchActions(deck,()=>{},true).every(a=>a.disabled),true);
  assert.equal(findSearchActions(actions,'Second evidence').length,0);
  assert.equal(actions.find(a=>a.kind==='slide')!.label,'Slide 1');
});

test('deferred block search preserves aliases, availability and the selected destination', () => {
  const opened: string[] = [], actions = blockSearchActions(id => opened.push(id));
  assert.equal(actions.length, 12);
  const [architecture] = findSearchActions(actions, '架构', 'command');
  assert.equal(architecture.id, 'block:architecture');
  architecture.run();
  assert.deepEqual(opened, ['architecture']);
  assert.equal(findSearchActions(actions, 'Gantt plan')[0].id, 'block:gantt');
  assert.equal(blockSearchActions(() => {}, true).every(action => action.disabled), true);
});

test('reused search actions reflect edited text, scope, suggestions and availability', () => {
  const item = action('mutable', 'Original', {detail: 'First detail', searchText: 'Old alias', suggested: true});
  const actions = [item];
  assert.equal(findSearchActions(actions, 'old alias')[0], item);
  item.label = 'Updated'; item.detail = 'New detail'; item.searchText = '新别名'; item.kind = 'object';
  item.suggested = false; item.disabled = true;
  for (const old of ['Original', 'First detail', 'Old alias']) assert.equal(findSearchActions(actions, old).length, 0);
  for (const text of ['updated', 'new detail', '新别名']) assert.equal(findSearchActions(actions, text, 'object')[0], item);
  assert.equal(findSearchActions(actions, 'updated', 'command').length, 0);
  assert.equal(findSearchActions(actions, '', 'all', true).length, 0);
  assert.equal(findSearchActions(actions, 'updated')[0].disabled, true);
});

test('slide results show a visible heading and hidden status without changing page identity', () => {
  const deck = templateDeck('portfolio');
  deck.slides = deck.slides.slice(0, 1);
  const slide = deck.slides[0];
  const text = slide.elements.find(object => object.type === 'text')!;
  slide.elements = [{...text, id:'hidden', text:'Private heading', fontSize:200, hidden:true},
    {...text, id:'caption', text:'Small caption', fontSize:12, hidden:false},
    {...text, id:'heading', text:'Quarterly\n  results', fontSize:48, hidden:false}];
  slide.hidden = true;
  const before = JSON.stringify(deck), actions = documentSearchActions(deck, () => {});
  const [result] = findSearchActions(actions, 'quarterly', 'slide');
  assert.equal(result.label, 'Slide 1');
  assert.equal(result.detail, 'Quarterly results · Hidden from presentation');
  assert.equal(JSON.stringify(deck), before);
  assert.equal(findSearchActions(actions, 'Private heading', 'slide').length, 1);
  assert.equal(result.detail?.includes('Private'), false);
});


test('workspace aliases preserve quick suggestions, disabled state and the selected destination', () => {
  const calls: string[] = [];
  const commands = ['Slide sorter', 'Undo', 'Redo', 'Open layers', 'Open document library', 'Hide current slide', 'Exit AI preview', 'Import report']
    .map(label => ({label, key: '', run: () => calls.push(label)}));
  const actions = workspaceSearchActions(commands, {
    preview: false, hasImportReport: false, multiple: true, hidden: true,
    blocked: command => command.label === 'Undo', run: command => command.run(),
  });
  assert.deepEqual(findSearchActions(actions, '', 'all', true).map(a => a.label), ['Document library']);
  assert.deepEqual(findSearchActions(actions, 'preview'), []);
  assert.deepEqual(findSearchActions(actions, 'import'), []);
  assert.equal(findSearchActions(actions, 'skip')[0].label, 'Unhide selected slides');
  assert.equal(findSearchActions(actions, '撤销')[0].disabled, true);
  assert.equal(findSearchActions(actions, 'redo')[0].disabled, false);
  for (const query of ['grid', 'overview', 'organize', 'reorder slides', '幻灯片排序', '总览']) {
    assert.equal(findSearchActions(actions, query)[0].label, 'Slide sorter');
  }
  findSearchActions(actions, 'search layers')[0].run();
  findSearchActions(actions, '图层')[0].run();
  assert.deepEqual(calls, ['Open layers', 'Open layers']);
});

function selectionFixture() {
  const slide = blankSlide(), calls: string[] = [];
  slide.elements = [element('text', {id:'a'}), element('text', {id:'b'}), element('text', {id:'c'})];
  const editor = {slide, selected: ['a','b'], selectedContainer:'', selectionScope:'',
    commandContext() { return this.selected.join(',') + this.selectedContainer; }};
  let blocked = false;
  const actions = () => selectionSearchActions(editor, {
    blocked: () => blocked,
    group: ungroup => calls.push(ungroup ? 'ungroup' : 'group'),
    lock: locked => calls.push(locked ? 'lock' : 'unlock'),
  });
  return {editor, calls, actions, block: () => { blocked = true; }};
}

test('selection commands use eligible roots, skip opposite verbs and verify the original selection on dispatch', () => {
  const {editor, calls, actions, block} = selectionFixture();
  const [group] = findSearchActions(actions(), 'group objects');
  assert.equal(group.key, '⌘G');
  group.run();
  const [lock] = findSearchActions(actions(), '锁定');
  lock.run();
  editor.selected = ['a'];
  assert.deepEqual(actions().map(a => a.label), ['Lock selection']);
  group.run();
  editor.selected = [];
  assert.deepEqual(actions(), []);
  editor.selected = ['a', 'b'];
  block();
  assert.deepEqual(actions(), []);
  lock.run();
  assert.deepEqual(calls, ['group', 'lock']);
});

test('a hidden locked group member prevents grouping and ungrouping until explicitly unlocked', () => {
  const {editor, calls, actions} = selectionFixture();
  const [a, b] = editor.slide.elements;
  a.group = b.group = 'pair';
  b.hidden = true;
  b.locked = true;
  editor.selected = ['a', 'c'];
  assert.deepEqual(findSearchActions(actions(), 'group'), []);
  editor.selected = ['a'];
  editor.selectionScope = editor.selectedContainer = 'pair';
  assert.deepEqual(actions().map(a => a.label), ['Unlock selection']);
  const results = [...actions(), action('insert', 'Insert blocks'), ...blockSearchActions(() => {}),
    action('shape', 'Block frame', {kind:'object'})];
  assert.deepEqual(findSearchActions(results, 'lock', 'command'), []);
  assert.equal(findSearchActions(results, 'lock', 'object')[0].label, 'Block frame');
  assert.equal(findSearchActions(results, 'blocks', 'command')[0].label, 'Insert blocks');
  findSearchActions(actions(), 'unlock')[0].run();
  b.locked = false;
  assert.deepEqual(findSearchActions(actions(), 'group'), []);
  findSearchActions(actions(), 'ungroup')[0].run();
  assert.deepEqual(calls, ['unlock', 'ungroup']);
});

test('editor-only commands require an open document and respect history, source and proposal state', () => {
  const deck = newDeck('Review',[blankSlide()]);
  const empty = {deck:null, sourceMode:false, past:[], future:[]};
  const editing = {...empty,deck,past:[deck]};
  for (const label of ['Slide sorter','Open layers','Undo','Redo']) {
    assert.equal(workspaceCommandBlocked(label,empty,false),true);
    assert.equal(workspaceCommandBlocked(label,{...editing,future:[deck]},true),true);
  }
  assert.equal(workspaceCommandBlocked('Open layers',editing,false),false);
  assert.equal(workspaceCommandBlocked('Open layers',{...editing,sourceMode:true},false),true);
  assert.equal(workspaceCommandBlocked('Slide sorter',editing,false),false);
  assert.equal(workspaceCommandBlocked('Undo',editing,false),false);
  assert.equal(workspaceCommandBlocked('Redo',editing,false),true);
  assert.equal(workspaceCommandBlocked('Redo',{...editing,future:[deck]},false),false);
});

test('visible search hits identify notes, names and body text beyond the heading cutoff', () => {
  const deck=templateDeck('portfolio'), slide=deck.slides[0];
  deck.slides=[slide];
  const text=slide.elements.find(e=>e.type==='text' && !e.hidden)!;
  slide.elements=[text];
  slide.hidden=true;
  slide.notes='Discussion '.repeat(18)+'Operational readiness';
  text.name='Layout '.repeat(21)+'Launch panel';
  text.text='Intro '.repeat(28)+'Regional forecast';
  text.locked=true;
  const before=JSON.stringify(deck), actions=documentSearchActions(deck,()=>{});
  const [page,object]=actions;
  const notes=searchResultCopy(page,'readiness');
  assert.match(notes.title.before,/Slide 1 · Speaker notes · Hidden from presentation/);
  assert.equal(notes.detail.match,'readiness');
  assert.equal(searchResultCopy(page,'forecast').detail.match,'forecast');
  const name=searchResultCopy(object,'Launch 1',true);
  assert.equal(name.title.match,'Launch');
  assert.match(name.detail.before,/Object name · Slide 1 · Locked/);
  const body=searchResultCopy(object,'forecast',true);
  assert.equal(body.title.match,'forecast');
  assert(body.title.before.startsWith('…') && body.title.before.length<52);
  assert.equal(JSON.stringify(deck),before);
});

test('search excerpts preserve user spelling and do not import unrelated hidden text', () => {
  const source=action('unicode','Ｓｔｕｄｉｏ  ﬃ  e\u0301quipe');
  assert.equal(searchResultCopy(source,'studio').title.match,'Ｓｔｕｄｉｏ');
  assert.equal(searchResultCopy(source,'ffi').title.match,'ﬃ');
  assert.equal(searchResultCopy(source,'équipe').title.match,'e\u0301quipe');
  const deck=templateDeck('portfolio'),slide=deck.slides[0];
  const text=slide.elements.find(e=>e.type==='text' && !e.hidden)!;
  slide.elements=[{...text,text:'Heading',fontSize:60},{...text,id:'second',text:'Visible phrase',fontSize:12},{...text,id:'secret',hidden:true,text:'Other content'}];
  const result=searchResultCopy(documentSearchActions(deck,()=>{})[0],'phrase');
  assert.equal(result.detail.match,'phrase');
  assert(!result.detail.after.includes('Other content'));
  const hidden=searchResultCopy(documentSearchActions(deck,()=>{})[0],'Other content');
  assert(!JSON.stringify(hidden).includes('Other content'));
});

test('translated command aliases keep the actual action name', () => {
  const [entry]=findSearchActions(blockSearchActions(()=>{}),'架构');
  const copy=searchResultCopy(entry,'架构');
  assert.equal(copy.title.before,'Insert architecture');
  assert.equal(copy.detail.match,'架构');
  assert.equal(searchResultCopy(entry,'').detail.match,'');
});

test('only a speaker note excerpt reveals its original range in the textarea', () => {
  const deck=templateDeck('portfolio'),slide=deck.slides[0];
  slide.notes='Summit kickoff.\r\n   Ｓｕｍｍｉｔ kickoff.\r\n Ｓｕｍｍｉｔ\n   findings — closing.';
  const destinations:string[]=[];
  const [page]=documentSearchActions(deck,(id,_,range)=>{
    assert.equal(id,slide.id);
    destinations.push(range?slide.notes.replace(/\r\n?/g,'\n').slice(range.start,range.end):'slide');
  });
  searchSelection(page,'summit findings').run();
  searchSelection(page,'Slide 1').run();
  searchSelection(page,'').run();
  assert.deepEqual(destinations,['Ｓｕｍｍｉｔ\n   findings','slide','slide']);
});
