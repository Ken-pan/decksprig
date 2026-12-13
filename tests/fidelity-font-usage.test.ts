import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankSlide, element, newDeck} from '../src/core/model';
import {auditFonts, fontInventory, missingFontUsage} from '../src/core/fidelity';

test('an incomplete embedded family flags only the slides using missing weights', async () => {
  const family = 'Audit Example';
  const slides = Array.from({length: 19}, () => blankSlide());
  slides[1].elements = [element('text', {fontFamily: family, fontWeight: 400, text:'Body'})];
  slides[18].elements = [element('text', {fontFamily: family, fontWeight: 700, text:'Heading'})];
  const deck = newDeck('Weight coverage', slides);
  deck.fonts = [{family, name:'Example.ttf', data:'data:font/ttf;base64,AAAA', style:'normal', weight:'300 500'}];
  const before = JSON.stringify(deck);
  // Both audit paths use embedded metadata and only await font readiness.
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {configurable:true, value:{fonts:{ready: Promise.resolve()}}});
  try {
    const [partial] = await auditFonts(deck);
    assert.equal(partial.status, 'partial');
    assert.deepEqual(partial.pages, [2,19]);
    assert.deepEqual(partial.missingWeights, [700]);
    assert.deepEqual(missingFontUsage(partial), [{weight:700, pages:[19]}]);
    assert.equal(JSON.stringify(deck), before);
    const [complete] = await auditFonts({...deck, fonts:[{...deck.fonts[0], weight:'400 700'}]});
    assert.equal(complete.status, 'embedded');
    assert.deepEqual(missingFontUsage(complete), []);
  } finally {
    if (original) Object.defineProperty(globalThis, 'document', original);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

test('run overrides, duplicate uses and hidden objects keep weight pages distinct', () => {
  const slide = blankSlide();
  slide.elements = [
    element('text', {fontFamily:'Body',fontWeight:600, text:'A B', runs:[
      {text:'A', fontFamily:'Missing', bold:true},
      {text:' ', fontFamily:'Missing', bold:false},
      {text:'B', fontFamily:'Missing', bold:true, fontWeight:500},
      {text:'', fontFamily:'Empty'},
    ]}),
    element('text', {fontFamily:'Missing', fontWeight:700, text:'Heading'}),
    element('text', {fontFamily:'Hidden', hidden:true, text:'Omit'}),
  ];
  const last = blankSlide();
  last.elements = [element('text', {fontFamily:'Body', fontWeight:600, text:'Title', paragraphs:[{
    runs:[{text:'Title',fontFamily:'Missing',bold:true}],
    endStyle:{text:'',fontFamily:'Missing',fontWeight:500},
    align:'left',spaceBefore:0,spaceAfter:0,indent:0,firstLineIndent:0,
  }]})];
  const inventory = fontInventory(newDeck('Runs', [slide,blankSlide(),last]));
  assert.deepEqual(inventory.map(f=>f.family), ['Body','Missing']);
  const font = inventory[1];
  assert.deepEqual(font.pages, [1,3]);
  assert.deepEqual(missingFontUsage(font), [
    {weight:400, pages:[1]}, {weight:500, pages:[1,3]}, {weight:700, pages:[1,3]},
  ]);
  assert.deepEqual(font.weights, [700,400,500]);
  assert.deepEqual(missingFontUsage({...font, status:'loaded'}), []);
  assert.deepEqual(missingFontUsage({...font, status:'local'}), []);
});

test('long documents retain ordered page numbers for each affected weight', () => {
  const slides = Array.from({length:500}, (_,index) => {
    const slide = blankSlide();
    slide.elements = [element('text', {fontFamily:'Example',fontWeight:index%2 ? 700 : 400,text:'Text'})];
    return slide;
  });
  const [font] = fontInventory(newDeck('Long document', slides));
  const [issue] = missingFontUsage({...font, status:'partial', missingWeights:[700]});
  assert.deepEqual(issue.pages, Array.from({length:250}, (_,i)=>2*(i+1)));
});
