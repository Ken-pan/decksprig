import {reorderSelectedSlides} from '../src/core/slide-order';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankSlide, element} from '../src/core/model';
import {sorterPages, sorterDestination} from '../src/core/slide-sorter';

test('sorter searches visible text, preserving document positions and excluding private metadata', () => {
  const first = {...blankSlide('Legacy title'), notes:'Private', elements:[element('text',{text:'Private',hidden:true})]};
  const next = {...blankSlide(), hidden:true, elements:[
    element('text',{text:'Find me',fontSize:50}),
    element('text',{text:' 项目\n   进度 ',design:{text:'title'}}),
  ]};
  const slides = [first,next], original = JSON.stringify(slides);
  assert.deepEqual(sorterPages(slides,'private'),[]);
  assert.deepEqual(sorterPages(slides,'legacy'),[]);
  const result = sorterPages(slides,' FIND Me ');
  assert.equal(result.length,1);
  assert.equal(result[0].label,'Slide 2');
  assert.equal(result[0].caption,'项目 进度');
  assert.equal(result[0].slide.hidden,true);
  assert.equal(sorterPages(slides,'  ')[0].caption,'');
  assert.equal(JSON.stringify(slides),original);
});

test('sorter exact page lookup does not match other positions or slide contents', () => {
  const slides = Array.from({length:500},()=>blankSlide());
  slides[0].elements.push(element('text',{text:'#5'}));
  assert.deepEqual(sorterPages(slides,'#5').map(p=>p.index),[4]);
  assert.deepEqual(sorterPages(slides,'#0500').map(p=>p.index),[499]);
  assert.deepEqual(sorterPages(slides,'#501'),[]);
  assert.deepEqual(sorterPages(slides,'#0'),[]);
});

test('the page number is already shown in the sorter, but an authored number is a caption', () => {
  const number = element('text',{text:'01',pageElement:{kind:'page-number',value:'{page:02}'}});
  const blank = {...blankSlide(),elements:[number]};
  assert.equal(sorterPages([blank],'#1')[0].caption,'');
  const metric = {...blank,elements:[number,element('text',{text:'42',fontSize:12})]};
  assert.equal(sorterPages([metric],'')[0].caption,'42');
});

test('a descriptive heading outranks a numeric section marker or statistic', () => {
  const slide = {...blankSlide(),elements:[
    element('text',{text:'68%',fontSize:120,design:{text:'title'}}),
    element('text',{text:'成果',fontSize:52,design:{text:'heading'}}),
  ]};
  assert.equal(sorterPages([slide],'68%')[0].caption,'成果');
});

test('exact moves preserve the order of every disjoint block and fill the specified positions', () => {
  const order = ['a','b','c','d','e'];
  for (let mask = 1; mask < 32; mask++) {
    const ids = order.filter((_,i) => mask & (1 << i));
    const rest = order.filter(id => !ids.includes(id));
    for (let position = 1; position <= rest.length + 1; position++) {
      const to = sorterDestination(order,ids,position);
      const actual = to ? reorderSelectedSlides(order,ids,to.target,to.after) : order;
      assert.deepEqual(actual,[...rest.slice(0,position-1),...ids,...rest.slice(position-1)]);
    }
  }
  for (const invalid of [0,4,1.5,NaN,Infinity]) assert.equal(sorterDestination(order,['b','d','e'],invalid),undefined);
  assert.equal(sorterDestination(order,['stale'],1),undefined);
  assert.equal(sorterDestination(order,[],1),undefined);
});
