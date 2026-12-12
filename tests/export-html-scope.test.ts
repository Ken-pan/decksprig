import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankSlide, element, newDeck} from '../src/core/model';
import {buildHtml} from '../src/core/export';
import {publicationDocument} from '../src/core/publication';
import {htmlDownloadNotice} from '../src/components/export-html-scope';

function fixture() {
  const first = blankSlide(), second = blankSlide();
  first.notes = 'Private speaker cue';
  first.elements.push(
    element('text', {text:'Visible headline', fontFamily:'Arial'}),
    element('text', {text:'Private alternate', fontFamily:'Arial', hidden:true}),
  );
  second.notes = 'Second cue';
  second.elements.push(element('text', {text:'Second alternate', fontFamily:'Arial', hidden:true}));
  const deck = newDeck('Download scope', [first, second]);
  deck.provenance = {provider:'PDF', filename:'internal-only.pdf'};
  return deck;
}

test('a clean document and an unavailable export do not show a disclosure', () => {
  const deck = newDeck('Document', [blankSlide()]);
  deck.slides[0].notes = '  \n';
  deck.provenance = {provider:'PDF', filename:' '};
  assert.equal(htmlDownloadNotice(null), '');
  assert.equal(htmlDownloadNotice(deck), '');
  const hidden = fixture();
  for (const slide of hidden.slides) slide.hidden = true;
  assert.equal(htmlDownloadNotice(hidden), '');
});

test('slides omitted from HTML never inflate note or hidden object counts', () => {
  const deck = fixture();
  deck.slides[1].hidden = true;
  const before = structuredClone(deck);
  assert.equal(htmlDownloadNotice(deck),
    'The downloaded HTML file may include speaker notes on 1 slide, 1 hidden object, and the source filename.');
  assert.deepEqual(deck, before);
  deck.slides[0].notes = '';
  deck.slides[0].elements.pop();
  assert.equal(htmlDownloadNotice(deck), 'The downloaded HTML file may include the source filename.');
  delete deck.provenance;
  assert.equal(htmlDownloadNotice(deck), '');
});

test('the disclosure distinguishes source links from filenames and never quotes private values', () => {
  const deck = fixture();
  deck.provenance = {provider:'Google Slides', url:'https://example.org/private-slide'};
  assert.equal(htmlDownloadNotice(deck),
    'The downloaded HTML file may include speaker notes on 2 slides, 2 hidden objects, and the source URL.');
  deck.provenance.filename = 'internal-only.pptx';
  assert.match(htmlDownloadNotice(deck), /the source filename, and the source URL\.$/);
});

test('the notice reflects local HTML in both rendering modes, separately from the publication copy', async () => {
  const deck = fixture();
  deck.slides[1].hidden = true;
  for (const slide of deck.slides) {
    slide.source = {provider:'PDF', fidelity:'source-render', render:'data:image/png;base64,AA==', warnings:[]};
  }
  const before = structuredClone(deck);
  for (const original of [false, true]) {
    const html = await (await buildHtml(deck, original)).text();
    const data = JSON.parse(html.match(/<script type="application\/json" id="deck">([\s\S]*?)<\/script>/)![1]);
    assert.equal(data.slides.length, 1);
    assert.equal(htmlDownloadNotice(deck), htmlDownloadNotice(data));
  }
  assert.equal(htmlDownloadNotice(publicationDocument(deck)), '');
  assert.deepEqual(deck, before);
});
