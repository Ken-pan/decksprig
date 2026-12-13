import test from 'node:test';
import assert from 'node:assert/strict';
import { libraryDate, repeatedLibraryTitles, libraryDocuments, releaseLibraryPreviews, type LibraryDocument } from '../src/core/document-library-view';
import {blankSlide,element} from '../src/core/model';

const documents: LibraryDocument[] = [
  {id:'older', title:'Project 10', updatedAt:'2026-10-11T18:00:00.000Z', width:1440, height:810, count:8},
  {id:'newer', title:'Project 2', updatedAt:'2026-10-13T18:00:00.000Z', width:1440, height:810, count:10},
  {id:'unicode', title:'作品集 · Recovery draft', updatedAt:'2026-10-12T18:00:00.000Z', width:1440, height:810, count:8},
];

test('library sorts copies, preserving documents and ordering numbered titles naturally', () => {
  const before = structuredClone(documents);
  assert.deepEqual(libraryDocuments(documents, '', 'recent').map(d => d.id), ['newer', 'unicode', 'older']);
  assert.deepEqual(libraryDocuments(documents, '', 'oldest').map(d => d.id), ['older', 'unicode', 'newer']);
  assert.deepEqual(libraryDocuments(documents, 'PROJECT', 'title').map(d => d.id), ['newer', 'older']);
  assert.deepEqual(documents, before);
});

test('library search trims whitespace, supports user titles and empty results without losing documents', () => {
  assert.deepEqual(libraryDocuments(documents, '  作品集  ', 'recent').map(d => d.id), ['unicode']);
  assert.deepEqual(libraryDocuments(documents, 'no such title', 'recent'), []);
  assert.equal(libraryDocuments(documents, '  ', 'recent').length, documents.length);
});

test('closing the library drops embedded previews while preserving every summary and its input', () => {
  const preview=blankSlide();preview.elements=[element('image',{src:'data:image/png;base64,'+'A'.repeat(100_000)})];
  const loaded=[{...documents[0],firstSlide:preview},documents[1]];
  const released=releaseLibraryPreviews(loaded);
  assert.deepEqual(released,[documents[0],documents[1]]);
  assert.equal(loaded[0].firstSlide,preview);
  assert(!released.some(document=>'firstSlide' in document));
  assert.equal(releaseLibraryPreviews(released),released);
  assert.equal(libraryDocuments(released,'Project','title')[0].id,'newer');
});

test('matching titles expose edit times in either order without changing authored names',()=>{
  const copies=[{...documents[0],title:'Café'}, {...documents[1],title:'  CAFE\u0301 '},documents[2]];
  const repeated=repeatedLibraryTitles(copies);
  assert.deepEqual(libraryDocuments(copies,'café','oldest').map(d=>d.id),['older','newer']);
  assert.deepEqual(copies.map(repeated),[true,true,false]);
  assert.notEqual(libraryDate(copies[0].updatedAt,true),libraryDate(copies[0].updatedAt));
  assert.equal(libraryDate('invalid',true),'Date unavailable');
  assert.equal(copies[1].title,'  CAFE\u0301 ');
});

test('document failures distinguish stale files from missing media and hide malformed data',async()=>{
  const {libraryReadFailure}=await import('../src/core/library-inspection');
  const failure=(status:number,message:string)=>Object.assign(new Error(message),{status});
  assert.match(libraryReadFailure(failure(404,'Missing')),/or one of its files/);
  assert.match(libraryReadFailure(failure(404,'This document is missing media.')),/missing media/);
  assert.match(libraryReadFailure(failure(409,'Conflict')),/Refresh/);
  assert.doesNotMatch(libraryReadFailure(new SyntaxError('JSON at line 1: private')),/private/);
  assert.doesNotMatch(libraryReadFailure(failure(400,'ENOENT /local/path')),/path/);
  assert.match(libraryReadFailure(new Error('Save your changes and try again.')),/Save your changes/);
});

test('interrupted desktop reads get an ordinary media diagnosis without replaying a completed HTTP error',async()=>{
  const {explainLibraryOpenFailure}=await import('../src/core/library-inspection');
  let calls=0;
  const inspect:typeof fetch=async(url,options)=>{
    calls++;
    assert.equal(url,'/api/decks/test');
    assert.equal(new Headers(options?.headers).get('Accept'),'application/json');
    return Response.json({error:'This document is missing media.'},{status:404});
  };
  assert.match(await explainLibraryOpenFailure('test',new TypeError('Failed to fetch'),inspect),/missing media/);
  const stale=Object.assign(new Error('Expired'),{status:409});
  assert.match(await explainLibraryOpenFailure('test',stale,inspect),/Refresh/);
  assert.equal(calls,1);
  const offline:typeof fetch=async()=>{throw new Error('Network offline');};
  assert.match(await explainLibraryOpenFailure('test',new TypeError('Failed to fetch'),offline),/connection/);
});

test('document matches preserve authored graphemes and distinguish project suffixes',async()=>{
  const {labelParts}=await import('../src/core/search-text');
  const title='Ｆｕｌｌｗｉｄｔｈ　研究 · Oﬃce Cafe\u0301';
  assert.equal(libraryDocuments([{...documents[0],title}],'fullwidth  研究','title')[0].title,title);
  assert.equal(labelParts(title,'office café')?.match,'Oﬃce Cafe\u0301');
  assert.equal(labelParts('Product experience and research · Final · 03','',true)?.after,' · Final · 03');
});
