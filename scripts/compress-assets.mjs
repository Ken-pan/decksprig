import { readdir, readFile, writeFile, unlink } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, gzip, constants } from 'node:zlib';

const br = promisify(brotliCompress), gz = promisify(gzip);
const compact = process.env.DECK_STUDIO_COMPACT_BUILD === '1';
const extensions = new Set(['.js', '.mjs', '.css', '.html', '.json', '.svg', '.txt', '.ttf', '.otf']);
const compactExtensions = new Set([...extensions, '.fntdata', '.wasm', '.png']);
compactExtensions.delete('.txt'); // License notices are readable directly on disk.
let files = 0, bytes = 0, compressedBytes = 0, stored = 0;
async function* assets(directory) {
  for (const entry of await readdir(directory, {withFileTypes: true})) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) { yield* assets(path); continue; }
    const extension = extname(path);
    if (!(compact ? compactExtensions : extensions).has(extension)) continue;
    yield {path, extension};
  }
}
async function compress({path, extension}) {
  const original = await readFile(path);
  if (original.length < 1024) return;
  const encode = quality => br(original, {params: {[constants.BROTLI_PARAM_QUALITY]: quality}});
  if (compact) {
    // Screen PNGs cheaply before spending release compression time. Leave
    // hard-to-compress originals available for the lossless artwork codec.
    const trial = extension === '.png' ? await encode(5) : undefined;
    if (trial && trial.length >= original.length * .95) return;
    const candidate = await encode(original.length >= 12_000 ? 11 : 7);
    const brotli = trial && trial.length < candidate.length ? trial : candidate;
    if (brotli.length >= original.length * .95) return;
    await writeFile(path + '.stored.br', brotli);
    await unlink(path);
    stored++;
    compressedBytes += brotli.length;
  } else {
    const [brotli, zipped] = await Promise.all([encode(5), gz(original, {level: 6})]);
    if (brotli.length < original.length) await writeFile(path + '.br', brotli);
    if (zipped.length < original.length) await writeFile(path + '.gz', zipped);
    compressedBytes += Math.min(original.length, brotli.length);
  }
  files++; bytes += original.length;
}
// Workers pull from one iterator to bound peak memory (especially CJK fonts).
const queue = assets(process.env.DECK_STUDIO_BUILD_DIR || 'dist');
async function worker() {
  for await (const entry of queue) await compress(entry);
}
await Promise.all(Array.from({length: 4}, worker));
console.log(`${compact ? 'Stored' : 'Precompressed'} ${compact ? stored : files} assets: ${(bytes / 1e6).toFixed(2)} MB → ${(compressedBytes / 1e6).toFixed(2)} MB (Brotli).`);
