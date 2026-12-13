// Run on a staged hosting directory after build:web. Standalone browser
// archives don't need to carry a second copy of every illustration.
import {readFile, writeFile, unlink, copyFile} from 'node:fs/promises';
import {join} from 'node:path';
import {PNG} from 'pngjs';
import {illustrationThumbnail} from '../../server/illustration-thumbnail.mjs';
import {createThumbnailDecoder} from '../../server/illustration-webp.mjs';
import {distributionOutput} from '../distribution.mjs';
import {parallel, sha256, checkHash} from './archive.mjs';
import {encodePixels} from './row-artwork.mjs';

const [stage, store, encode] = process.argv.slice(2);
if (!stage || !store || !encode) throw new Error('Expected staging directory, packed-images directory and native encoder.');
const dist = distributionOutput(stage);
const path = join(dist, 'resources/catalog.json');
const catalog = JSON.parse(await readFile(path, 'utf8'));
const index = JSON.parse(await readFile(join(store, 'index.json'), 'utf8'));
const decode = createThumbnailDecoder(join(store, 'thumbnail-decoder.wasm.br'));
const items = catalog.items.filter(item => item.id.startsWith('blue-black:'));
let originalBytes = 0, previewBytes = 0;
await parallel(items, async item => {
  if (!/^\/resources\/blue-black-v1\/png\/[\w-]+\.png$/.test(item.file)) throw new Error('Unexpected illustration path.');
  const source = join(dist, item.file);
  await checkHash(source, item.originalSha256);
  const original = await readFile(source);
  const small = illustrationThumbnail(PNG.sync.read(original));
  const existing = index[item.file.slice(1)];
  const candidate = join(dist, 'assets', item.originalSha256 + '.preview.webp');
  if (existing?.previewWebpSha256 && existing.sha256 === item.originalSha256) {
    await copyFile(join(store, existing.sha256 + '.preview.webp'), candidate);
    await checkHash(candidate, existing.previewWebpSha256);
  } else {
    await encodePixels({encode}, small, candidate, 'pack-thumbnail');
  }
  const webp = await readFile(candidate);
  const decoded = decode(webp);
  if (decoded.width !== small.width || decoded.height !== small.height || !decoded.data.equals(small.data)) {
    throw new Error('Invalid web preview for ' + item.id);
  }
  if (webp.length < original.length) {
    const hash = await sha256(candidate);
    item.thumbnail = '/assets/art-' + item.originalSha256 + '-' + hash.slice(0, 8) + '.webp';
    await copyFile(candidate, join(dist, item.thumbnail));
    originalBytes += original.length;
    previewBytes += webp.length;
  }
  await unlink(candidate);
});
await writeFile(path, JSON.stringify(catalog));
console.log({previews:items.filter(item => item.thumbnail).length, originalBytes, previewBytes});
