import test from 'node:test';
import assert from 'node:assert/strict';
import {ICON_SETS} from '../src/core/resources';
import {browserResourcePreview} from '../src/core/web/resources';

test('hosted illustration previews use small assets and honor cancellation without fetching the original', async t => {
  const id = 'blue-black:test', file = '/resources/blue-black-v1/png/test.png';
  const thumbnail = '/assets/art-' + 'a'.repeat(64) + '-01234567.webp';
  const icons = Object.fromEntries(ICON_SETS.map(({id}) => [id, {author:'test', license:'test', licenseUrl:'test', notice:'test'}]));
  const paths:string[] = [];
  const prior = globalThis.fetch;
  t.after(() => {globalThis.fetch = prior;});
  const controller = new AbortController();
  let cancel = false;
  globalThis.fetch = async input => {
    const path = String(input);
    paths.push(path);
    if (path === '/resources/catalog.json') return Response.json({
      items:[{id, file, thumbnail}], icons, catalog:{iconCount:0, illustrationCount:1, collections:[]},
    });
    if (cancel) { controller.abort(); throw controller.signal.reason; }
    return new Response('preview', {headers:{'Content-Type':'image/webp'}});
  };
  const params = new URLSearchParams({id});
  const response = await browserResourcePreview(params);
  assert.equal(await response.text(), 'preview');
  assert.equal(response.headers.get('content-type'), 'image/webp');
  cancel = true;
  await assert.rejects(browserResourcePreview(params,controller.signal), {name:'AbortError'});
  assert.deepEqual(paths, ['/resources/catalog.json',thumbnail,thumbnail]);
});
