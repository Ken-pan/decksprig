import { test } from 'node:test';
import assert from 'node:assert/strict';
import { speakerPreview, createPresentationClock, formatPresentationTime, presentationSlideNumber } from '../src/core/presentation-session';
import { blankSlide, element } from '../src/core/model';
import { defaultAnimation } from '../src/core/motion';

test('presentation clock excludes paused time and resets in either running state', () => {
  let now = 100;
  const clock = createPresentationClock(() => now);
  now = 2500; assert.equal(clock.elapsed(), 2400);
  clock.toggle(); now = 20000; assert.equal(clock.elapsed(), 2400);
  clock.toggle(); now = 23000; assert.equal(clock.elapsed(), 5400);
  clock.reset(); now = 24000; assert.equal(clock.elapsed(), 1000);
  clock.toggle(); clock.reset(); now = 90000;
  assert.equal(clock.elapsed(), 0); assert.equal(clock.running, false);
});

test('timer is readable across minute and hour boundaries without negative values', () => {
  assert.equal(formatPresentationTime(-100), '00:00');
  assert.equal(formatPresentationTime(59999), '00:59');
  assert.equal(formatPresentationTime(60000), '01:00');
  assert.equal(formatPresentationTime(3600000), '60:00');
});

test('typed slide navigation is one-based, bounded and rejects malformed input', () => {
  assert.equal(presentationSlideNumber('1', 5), 0);
  assert.equal(presentationSlideNumber(' 05 ', 5), 4);
  for (const value of ['0', '6', '-1', '1.5', '2x', '', 'Infinity', '9007199254740992'])
    assert.equal(presentationSlideNumber(value, 5), null, value);
});

test('speaker previews track each settled build without altering authored visibility', () => {
  const slide = blankSlide();
  const click = {...defaultAnimation, trigger:'click' as const, effect:'fade' as const};
  slide.elements = [
    element('rect',{id:'content'}),
    element('rect',{id:'first',animation:click}),
    element('rect',{id:'out',animation:{...click,order:1,trigger:'after-previous',phase:'out'}}),
    element('rect',{id:'second',animation:{...click,order:2}}),
    element('rect',{id:'hidden',hidden:true,animation:click})
  ];
  const original = structuredClone(slide);
  const visible = (step: number) => speakerPreview(slide,step,false).elements.filter(e=>!e.hidden).map(e=>e.id);
  assert.deepEqual(visible(0), ['content','out']);
  assert.deepEqual(visible(1), ['content','first']);
  assert.deepEqual(visible(2), ['content','first','second']);
  assert.deepEqual(visible(0), ['content','out']);
  assert.equal(speakerPreview(slide,0,true),slide);
  assert.deepEqual(slide,original);
});

test('speaker previews apply automatic exits even on slides without click builds', () => {
  const slide = blankSlide();
  assert.equal(speakerPreview(slide,0,false),slide);
  slide.elements = [element('rect',{animation:{...defaultAnimation,effect:'fade',phase:'out'}})];
  assert.equal(speakerPreview(slide,0,false).elements[0].hidden,true);
});
