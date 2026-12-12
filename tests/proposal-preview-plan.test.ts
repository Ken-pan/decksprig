import assert from 'node:assert/strict';
import {test} from 'node:test';
import {blankSlide, element, newDeck} from '../src/core/model';
import {DEFAULT_PAGE_ELEMENTS} from '../src/core/page-elements';
import type {Operation, Proposal} from '../src/core/operations';
import {proposalPreviewPlan, proposalReviewChanges} from '../src/core/proposal-review';

function fixture(count = 4) {
  return newDeck('Preview', Array.from({length:count}, (_,i) => {
    const slide = blankSlide();
    slide.id = `s${i+1}`;
    slide.elements = [element('text',{id:`t${i+1}`,text:`Page ${i+1}`})];
    return slide;
  }));
}
const proposal = (...operations:Operation[]):Proposal => ({baseRevision:0,summary:'Review',operations});
const update = (n:number):Operation => ({op:'update_element',slideId:`s${n}`,elementId:`t${n}`,patch:{text:'New text'}});

test('the first affected slide can be beyond the visible change page, without changing the document', () => {
  const deck = fixture(24), before = structuredClone(deck);
  const changes = proposal(...Array.from({length:20},():Operation => ({op:'rename_deck',title:'New title'})),update(19),update(7));
  const plan = proposalPreviewPlan(deck, changes, 's1');
  assert.deepEqual(plan.first, {id:'s19', index:18});
  assert.equal(plan.targets[0], undefined);
  assert.deepEqual(plan.targets[21], {id:'s7',index:6});
  assert.equal(proposalReviewChanges(deck, changes, 1)[0].slide, 'Slide 19');
  assert.deepEqual(deck, before);
});

test('review rows resolve to final positions after insertion, removal and reorder', () => {
  const deck = fixture(), added = blankSlide();
  added.id = 'new';
  const changes = proposal(update(3), {op:'add_slide',slide:added}, {op:'delete_slide',slideId:'s2'},
    {op:'reorder_slides',ids:['s4','new','s1','s3']});
  const plan = proposalPreviewPlan(deck, changes, 's1');
  assert.deepEqual(plan.first, {id:'s3',index:3});
  assert.deepEqual(plan.targets, [plan.first, {id:'new',index:1}, undefined, {id:'s4',index:0}]);
  const rows = proposalReviewChanges(deck, changes, 0);
  assert.match(rows[3].after, /2\. New slide/);
  assert.equal(rows[0].slide, 'Slide 3');
  assert.deepEqual(proposalPreviewPlan(deck,proposal({op:'reorder_slides',ids:['s1','s3','s2','s4']}),'s4').first,
    {id:'s3',index:1});
});

test('removed pages have no preview links, even when a later insertion reuses the ID', () => {
  const deck = fixture(), replacement = blankSlide();
  replacement.id = 's3';
  const remove:Operation = {op:'delete_slide',slideId:'s3'};
  const plan = proposalPreviewPlan(deck,proposal(update(3), remove, {op:'add_slide',slide:replacement}),'s1');
  assert.deepEqual(plan.targets,[undefined,undefined,{id:'s3',index:3}]);
  const deletion = proposalPreviewPlan(deck,proposal(remove),'s3');
  assert.equal(deletion.targets[0], undefined);
  assert.equal(deletion.first.id, 's4');
  assert.equal(proposalPreviewPlan(deck,proposal({op:'rename_deck', title:'Better title'}),'s2').first.id, 's2');
});

test('scoped page elements skip deleted targets, and stale or invalid edits expose no partial preview', () => {
  const deck = fixture();
  const plan = proposalPreviewPlan(deck,proposal(
    {op:'set_page_elements',settings:{...DEFAULT_PAGE_ELEMENTS},slideIds:['s2','s3']},
    {op:'delete_slide',slideId:'s2'}),'s1');
  assert.deepEqual(plan.targets[0], {id:'s3',index:1});
  assert.throws(()=>proposalPreviewPlan(deck,{...proposal(update(3)),baseRevision:1},'s1'),/document has changed/i);
  assert.throws(()=>proposalPreviewPlan(deck,proposal(update(3),update(9)),'s1'));
  assert.equal(deck.slides[2].elements[0].text,'Page 3');
});
