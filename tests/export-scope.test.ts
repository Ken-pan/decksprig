import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankSlide, newDeck} from '../src/core/model';
import {exportSelection} from '../src/core/export-scope';
import {visibleDeliveryDeck} from '../src/core/slide-visibility';
import {htmlDownloadNotice} from '../src/components/export-html-scope';
import {buildHtml} from '../src/core/export';

test('export uses the measured slides in source order, without changing the document or retaining whole-document links', () => {
  const slides = [blankSlide(), blankSlide(), blankSlide()];
  const deck = newDeck('Selection', slides);
  const source = {id:crypto.randomUUID(), sha256:'a'.repeat(64)};
  deck.nativeSource = {...source, provider:'Keynote'};
  deck.googleSource = {...source, presentationId:'abcdefghij'};
  const before = structuredClone(deck);
  const ids = [slides[2].id, slides[0].id];
  const select = exportSelection(deck, ids);
  ids.length = 0;
  const measured = structuredClone(deck);
  const copy = select(measured);
  assert.deepEqual(copy.slides.map(s => s.id), [slides[0].id, slides[2].id]);
  assert.equal(copy.slides[0], measured.slides[0]);
  assert.equal(copy.googleSource, undefined);
  assert.equal(copy.nativeSource, undefined);
  assert.deepEqual(deck, before);
});

test('export refuses missing slides, empty selections and changed documents', () => {
  const deck = newDeck('Scope', [blankSlide()]);
  const select = exportSelection(deck, [deck.slides[0].id]);
  assert.throws(() => select({...deck, revision:deck.revision+1}), /Reopen Export/);
  assert.throws(() => select({...deck, id:'other'}), /Reopen Export/);
  assert.throws(() => exportSelection(deck, [])(deck), /Reopen Export/);
  assert.throws(() => exportSelection(deck, [deck.slides[0].id, 'missing'])(deck), /Reopen Export/);
});

test('HTML notices and delivered slides both exclude unselected and hidden content', async () => {
  const deck = newDeck('Scope', [blankSlide(), blankSlide(), blankSlide()]);
  const [visible, hidden, outside] = deck.slides;
  hidden.hidden = true;
  hidden.notes = 'internal hidden notes';
  outside.notes = 'internal unselected notes';
  const copy = exportSelection(deck, [visible.id, hidden.id])(deck);
  assert.equal(copy.slides.length, 2);
  assert.deepEqual(visibleDeliveryDeck(copy).slides, [visible]);
  assert.equal(htmlDownloadNotice(copy), '');
  const html = await (await buildHtml(copy)).text();
  assert.ok(html.includes(visible.id));
  for (const omitted of [hidden, outside]) {
    assert.ok(!html.includes(omitted.id));
    assert.ok(!html.includes(omitted.notes));
  }
  assert.throws(() => visibleDeliveryDeck(exportSelection(deck, [hidden.id])(deck)));
});
