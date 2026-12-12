import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankSlide,element,newDeck} from '../src/core/model';
import {adoptDeckRevision,isOwnedDeckRevision,validateDeckRevision} from '../src/core/document-revision';
import {draftRecord} from '../src/core/drafts';
import {decodeBrowserRecord,prepareBrowserRecord} from '../src/core/browser-media-store';
import {isStoredDocument,mediaDigest,restoreStoredDocument} from '../src/core/document-storage';

function fixture(src='data:image/png;base64,AQID'){
  const slide=blankSlide();
  slide.source={provider:'PDF',render:src,fidelity:'source-render',warnings:[]};
  slide.elements=[element('image',{src})];
  return newDeck('Draft',[slide]);
}

test('only a primary, editor-owned draft revision shares its frozen data with inline storage',async()=>{
  const initial=adoptDeckRevision(fixture());
  const deck=validateDeckRevision(initial,{...initial,revision:1,title:'Updated'});
  const draft=draftRecord(deck,0,[initial]);
  assert(isOwnedDeckRevision(deck));
  assert(Object.isFrozen(deck.slides[0].elements[0]));
  const {record,media}=await prepareBrowserRecord(draft);
  assert.equal(media.size,0);
  assert.equal(record.deck,deck);
  assert.notEqual(record.recoveries[0],initial);
  assert.deepEqual(record,draft);
  assert.notEqual((await prepareBrowserRecord(deck)).record,deck);
  assert.notEqual((await prepareBrowserRecord({deck})).record.deck,deck);
  const replay=await decodeBrowserRecord(record);
  assert.deepEqual(replay,draft);
  replay.deck.slides[0].elements[0].src='changed';
  assert.equal(deck.slides[0].elements[0].src,'data:image/png;base64,AQID');
});

test('copies, external freezes, replayed drafts and trust flags cannot confer revision ownership',async()=>{
  const owned=adoptDeckRevision(fixture());
  const copy=structuredClone(owned);
  for(const d of [copy,Object.freeze({...owned}),new Proxy(owned,{})]){
    assert.equal(isOwnedDeckRevision(d),false);
    assert.notEqual((await prepareBrowserRecord(draftRecord(d,0))).record.deck,d);
  }
  copy.slides[0].elements[0].src='unknown:media';
  await assert.rejects(prepareBrowserRecord({...draftRecord(copy,0),trusted:true,decoded:true}));
  const frozen=Object.freeze({...owned,width:0});
  await assert.rejects(prepareBrowserRecord(draftRecord(frozen,0)));
  const replay=structuredClone((await prepareBrowserRecord(draftRecord(owned,0))).record);
  replay.deck.slides[0].elements.push(replay.deck.slides[0].elements[0]);
  await assert.rejects(prepareBrowserRecord(replay),/Duplicate element ID/);
});

test('an owned primary does not skip validation of changed or forged recovery branches',async()=>{
  const owned=adoptDeckRevision(fixture()), recovery=structuredClone(owned);
  const draft=draftRecord(owned,0,[recovery]);
  await prepareBrowserRecord(draft);
  recovery.width=0;
  await assert.rejects(prepareBrowserRecord(draft));
  await assert.rejects(prepareBrowserRecord({...draft,recoveries:[{...recovery,trusted:true}]}));
});

test('packing an owned draft preserves frozen sources and authenticates media on replay',async()=>{
  const src='data:image/png;base64,'+'AQID'.repeat(20000);
  const owned=adoptDeckRevision(fixture(src));
  const {record,media}=await prepareBrowserRecord(draftRecord(owned,0));
  const packed:unknown=record.deck;
  assert(isStoredDocument(packed));
  assert.equal(media.size,1);
  assert.equal(media.get(await mediaDigest(src)),src);
  assert.deepEqual(packed.references.map(r=>r.field),['render','src']);
  assert.equal(owned.slides[0].source!.render,src);
  assert.equal(owned.slides[0].elements[0].src,src);
  assert.deepEqual(await restoreStoredDocument(packed,async id=>media.get(id)!),owned);
  await assert.rejects(restoreStoredDocument(packed,async()=>src+'changed'),/damaged/);
});
