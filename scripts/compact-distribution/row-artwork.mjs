import {createHash} from 'node:crypto';
import {readFile, unlink, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {brotliCompressSync, brotliDecompressSync, inflateSync} from 'node:zlib';
import {PNG} from 'pngjs';
import {illustrationThumbnail} from '../../server/illustration-thumbnail.mjs';
import {checkHash, parallel, transformFile} from './archive.mjs';

const limit = 4 * 1024 * 1024;
// Keep the complete header (including provenance), IDAT length/CRC and IEND.
// Accept only known fdeflate or 64 KiB zlib framing. Both require an
// exact reconstruction with the shipped decoder before replacing the source.
export function rowEnvelope(png) {
  if (png.length < 65 || png.length > limit || png.readUInt32BE(0) !== 0x89504e47 ||
      png[24] !== 8 || ![2,6].includes(png[25]) || png[28]) return;
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  if (!w || !h || w > 2048 || h > 2048) return;
  let offset = 8;
  while (offset + 12 <= png.length && offset < 65536) {
    const length = png.readUInt32BE(offset);
    if (png.toString('ascii', offset + 4, offset + 8) === 'IDAT') {
      const start = offset + 8;
      let end = start + length;
      if (start > 65536 || end + 16 > png.length || length < 4) return;
      const chunks = [png.subarray(start, end)];
      if (length === 65536 && png.readUInt16BE(start) === 0x789c) {
        while (end + 16 < png.length) {
          const size = png.readUInt32BE(end + 4);
          if (png.toString('ascii', end + 8, end + 12) !== 'IDAT' ||
              !size || size > 65536 || end + size + 28 > png.length) return;
          chunks.push(png.subarray(end + 12, end + 12 + size));
          end += size + 12;
          if (size < 65536) break;
        }
        if (chunks.length < 2) return;
      } else if (png.readUInt32BE(start) !== 0x7801edc0) return;
      if (end + 16 !== png.length) return;
      const stride = w * (png[25] === 2 ? 3 : 4) + 1;
      const filtered = inflateSync(Buffer.concat(chunks), {maxOutputLength: stride * h});
      if (filtered.length !== stride * h) return;
      const header = Buffer.alloc(8), filters = Buffer.alloc(h);
      header.write(chunks.length === 1 ? 'DSR1' : 'DSR2');
      header.writeUInt32BE(start, 4);
      for (let i = 0; i < h; i++) filters[i] = filtered[i * stride];
      return Buffer.concat([header, png.subarray(0, start), png.subarray(end), filters]);
    }
    offset += length + 12;
  }
}

export async function encodePixels(codec, image, path, mode) {
  const size = Buffer.alloc(8);
  size.writeUInt32LE(image.width, 0);
  size.writeUInt32LE(image.height, 4);
  const raw = path + '.rgba';
  await writeFile(raw, Buffer.concat([size, image.data]));
  try {
    await transformFile(codec.encode, [mode], raw, path);
    return await readFile(path);
  } finally {
    await unlink(raw);
  }
}

const hash = data => createHash('sha256').update(data).digest('hex');
// Files shared with template previews or reference masters cost nothing extra
// once linkDuplicateArtwork runs. Repacking one copy would defeat that sharing.
export function rowCandidates(files, index) {
  const counts = new Map();
  for (const [path, file] of Object.entries(files)) {
    if (/^(examples|resources)\/.*\.png(\.stored\.br)?$/.test(path)) counts.set(file.sha256, (counts.get(file.sha256) ?? 0) + 1);
  }
  return Object.keys(files).filter(path =>
    /^(?:resources\/blue-black-v1\/png|examples\/template-assets\/originals)\/[\w-]+\.png(?:\.stored\.br)?$/.test(path)
    && files[path].bytes >= 64_000 && files[path].bytes <= limit && counts.get(files[path].sha256) === 1 && !index[path]);
}

export async function packRows({files, dist, store, codec, decodeThumbnail, selected}) {
  const used = new Set();
  const paths = new Set(rowCandidates(files, {}));
  for (const {paths: group} of selected) {
    if (group.length === 1) paths.add(group[0]);
  }
  return (await parallel([...paths], async path => {
    const source = join(dist, path), key = path.replace(/\.stored\.br$/, '');
    const bytes = await readFile(source);
    const original = key === path ? bytes : brotliDecompressSync(bytes, {maxOutputLength: limit});
    const header = rowEnvelope(original);
    if (!header) return;
    const sha256 = hash(original);
    if (used.has(sha256)) return;
    used.add(sha256);
    const image = PNG.sync.read(original), base = join(store, sha256);
    const webp = await encodePixels(codec, image, base + '.webp', 'pack-pixels');
    await unlink(base + '.webp');
    const packed = Buffer.concat([header, webp]);
    if (packed.length >= bytes.length * .95) return;
    const preview = key.startsWith('resources/');
    let thumbnail;
    if (preview) {
      const small = illustrationThumbnail(image);
      thumbnail = await encodePixels(codec, small, base + '.preview.webp', 'pack-thumbnail');
      const decoded = decodeThumbnail(thumbnail);
      if (decoded.width !== small.width || decoded.height !== small.height || !decoded.data.equals(small.data)) {
        throw new Error('Preview mismatch: ' + key);
      }
    }
    const stored = packed.length + (thumbnail?.length ?? 0);
    // Compare against the actual prior storage, including Brotli compression.
    if (stored >= bytes.length * .95) {
      if (preview) await unlink(base + '.preview.webp');
      return;
    }
    await writeFile(base + '.bin', packed);
    try {
      await transformFile(process.execPath, codec.rows, base + '.bin', base + '.png');
      await checkHash(base + '.png', sha256);
    } catch (error) {
      console.warn('Keeping original ' + key + ': ' + error.message);
      await unlink(base + '.bin');
      if (preview) await unlink(base + '.preview.webp');
      return;
    } finally {
      await unlink(base + '.png').catch(error => { if (error.code !== 'ENOENT') throw error; });
    }
    await unlink(source);
    return {key, stored, saved: bytes.length - stored, header, entry: {
      sha256, bytes: original.length, displayBytes: webp.length, displaySha256: hash(webp), preview, previewWebpSha256: thumbnail && hash(thumbnail),
    }};
  })).filter(Boolean);
}

// PNG provenance repeats across the collection. Compress the exact headers
// together after round-trip validation, leaving the WebP payloads directly
// readable. Only original-file requests need to inflate this bounded table.
export async function shareRowHeaders(store, rows) {
  const selected = [];
  let size = 0;
  for (const {entry, header} of rows) {
    if (header.length < 8192 || size + header.length > limit) continue;
    selected.push({entry, header});
    size += header.length;
  }
  if (selected.length < 2) return 0;
  const raw = Buffer.concat(selected.map(row => row.header));
  const compressed = brotliCompressSync(raw);
  if (compressed.length >= size * .9) return 0;
  const table = join(store, 'headers.br');
  await writeFile(table, compressed);
  const restored = brotliDecompressSync(await readFile(table), {maxOutputLength: limit});
  if (!restored.equals(raw)) throw new Error('Artwork header table mismatch');
  let offset = 0;
  for (const {entry, header} of selected) {
    const file = join(store, entry.sha256 + '.bin');
    const packed = await readFile(file);
    const pixels = packed.subarray(header.length);
    if (!packed.subarray(0, header.length).equals(header) || hash(pixels) !== entry.displaySha256) {
      throw new Error('Artwork payload mismatch');
    }
    await writeFile(file, pixels);
    entry.headerOffset = offset;
    entry.headerBytes = header.length;
    offset += header.length;
  }
  return size - compressed.length;
}
