import {encodePixels, packRows, shareRowHeaders} from './row-artwork.mjs';
import {mkdir, readFile, stat, unlink, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {brotliDecompressSync} from 'node:zlib';
import {PNG} from 'pngjs';
import {illustrationThumbnail} from '../../server/illustration-thumbnail.mjs';
import {createThumbnailDecoder} from '../../server/illustration-webp.mjs';
import {inventory} from '../distribution.mjs';
import {checkHash, parallel, transformFile} from './archive.mjs';
import {stageCodec} from './codec.mjs';

const gallery = 'resources/blue-black-v1/png/';
const characters = 'resources/characters-v1/png/';
const provenance = 'examples/template-assets/originals/';

export async function packArtwork(app, buildDir) {
  const dist = join(app, 'dist');
  const store = join(app, 'runtime', 'packed-images');
  const files = await inventory(dist);
  const groups = new Map();
  for (const [path, {bytes, sha256}] of Object.entries(files)) {
    if (!path.endsWith('.png') || bytes < 150_000 || bytes > 4 * 1024 * 1024) continue;
    const entry = groups.get(sha256) ?? {sha256, bytes, paths: []};
    entry.paths.push(path);
    groups.set(sha256, entry);
  }
  // Keep each character's default pose directly readable on first open.
  const manifest = 'resources/characters-v1/manifest.json';
  const masters = new Set();
  if (files[manifest] || files[manifest + '.stored.br']) {
    const bytes = files[manifest] ? await readFile(join(dist, manifest))
      : brotliDecompressSync(await readFile(join(dist, manifest + '.stored.br')));
    const catalog = JSON.parse(bytes);
    const ids = new Set(catalog.characters.map(character => character.masterVariantId));
    for (const variant of catalog.variants) if (ids.has(variant.id)) masters.add(variant.sha256);
  }
  // Preserve the ordinary editor's and template previews' existing image paths.
  const selected = [...groups.values()].filter(({paths, sha256}) => !masters.has(sha256) && paths.every(path => path.startsWith(gallery) || path.startsWith(characters) || path.startsWith(provenance)));
  await mkdir(store);
  const codec = await stageCodec(store, buildDir, {thumbnail:true});
  const decodeThumbnail = createThumbnailDecoder(codec.thumbnailDecoder);
  const rows = await packRows({files, dist, store, codec, decodeThumbnail, selected});
  const sharedHeaderBytes = await shareRowHeaders(store, rows);
  const rowKeys = new Set(rows.map(row => row.key));
  const remaining = selected.filter(entry => !rowKeys.has(entry.paths[0]));
  const packed = await parallel(remaining, async ({sha256, bytes, paths}) => {
    const original = join(dist, paths[0]);
    const encoded = join(store, sha256 + '.bin');
    const roundtrip = encoded + '.png';
    const preview = paths.some(path => path.startsWith(gallery) || path.startsWith(characters));
    const thumbnail = preview ? illustrationThumbnail(PNG.sync.read(await readFile(original))) : undefined;
    const png = thumbnail ? PNG.sync.write(thumbnail) : undefined;
    await transformFile(codec.encode, ['pack'], original, encoded);
    const packedBytes = (await stat(encoded)).size;
    if (packedBytes+(png?.length??0) >= bytes * .95) { await unlink(encoded); return null; }
    try {
      await transformFile(process.execPath, codec.decode, encoded, roundtrip);
      await checkHash(roundtrip, sha256);
    } catch (error) {
      console.warn(`Keeping original ${paths[0]}: ${error.message}`);
      await unlink(encoded);
      return null;
    } finally {
      await unlink(roundtrip).catch(error => { if (error.code !== 'ENOENT') throw error; });
    }
    let webp;
    if (thumbnail && png) {
      const previewPath = join(store, sha256 + '.preview');
      const candidate = previewPath + '.webp';
      await writeFile(previewPath + '.png', png);
      const encoded = await encodePixels(codec, thumbnail, candidate, 'pack-thumbnail');
      if (encoded.length < png.length) {
        const decoded = decodeThumbnail(encoded);
        if (decoded.width === thumbnail.width && decoded.height === thumbnail.height && decoded.data.equals(thumbnail.data)) {
          webp = {bytes: encoded.length, sha256: createHash('sha256').update(encoded).digest('hex')};
        }
      }
      if (!webp) await unlink(candidate);
    }
    return {sha256, bytes, paths, preview, packedBytes, pngBytes: png?.length ?? 0, webp};
  });
  const index = {};
  let savedBytes = 0;
  const entries=packed.filter(Boolean);
  const rawPreviewBytes=entries.reduce((total,entry)=>total+entry.pngBytes,0);
  const optimizedPreviewBytes=entries.reduce((total,entry)=>total+(entry.webp?.bytes??entry.pngBytes),0);
  const decoderBytes=(await stat(codec.thumbnailDecoder)).size;
  const useWebp=rawPreviewBytes-optimizedPreviewBytes>decoderBytes;
  let webpPreviews=0,packedMediaBytes=0;
  for (const entry of entries) {
    const webp=useWebp?entry.webp:undefined;
    if(entry.webp)await unlink(join(store,entry.sha256+(webp?'.preview.png':'.preview.webp')));
    if(webp)webpPreviews++;
    for (const path of entry.paths) {
      index[path] = {sha256: entry.sha256, bytes: entry.bytes, preview: entry.preview,previewWebpSha256:webp?.sha256};
      await unlink(join(dist, path));
    }
    const stored=entry.packedBytes+(webp?.bytes??entry.pngBytes);
    savedBytes += entry.bytes - stored;
    packedMediaBytes+=stored;
  }
  for (const {key, entry, stored, saved} of rows) {
    index[key] = entry;
    if (entry.preview) webpPreviews++;
    savedBytes += saved;
    packedMediaBytes += stored;
  }
  packedMediaBytes -= sharedHeaderBytes;
  savedBytes += sharedHeaderBytes;
  if (!entries.length) {
    await unlink(join(store, 'decoder.wasm.br'));
    await unlink(join(store, 'decode.mjs'));
  }
  if (!rows.length) {
    if (!useWebp) await unlink(codec.thumbnailDecoder);
    await unlink(join(store, 'restore-rows.mjs'));
    await unlink(join(store, 'pako-deflate.cjs'));
  }
  const sorted = Object.fromEntries(Object.keys(index).sort().map(key => [key, index[key]]));
  await writeFile(join(store, 'index.json'), JSON.stringify(sorted));
  const supportBytes = Object.values(await inventory(store)).reduce((sum, file) => sum + file.bytes, 0);
  return {files: Object.keys(index).length, packedMediaBytes, supportBytes: supportBytes - packedMediaBytes, savedBytes: savedBytes - (supportBytes - packedMediaBytes),
    sharedHeaderBytes, rowImages:rows.length,webpPreviews,previewBytesSaved:useWebp?rawPreviewBytes-optimizedPreviewBytes-decoderBytes:0};
}
