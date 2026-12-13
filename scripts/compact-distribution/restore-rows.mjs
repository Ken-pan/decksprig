import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {isMainThread, parentPort} from 'node:worker_threads';
import {brotliDecompressSync, crc32, deflateSync} from 'node:zlib';
import {WASI} from 'node:wasi';

const options = {level: 6, strategy: 1, memLevel: 9};
const limit = 4 * 1024 * 1024;
const load = createRequire(import.meta.url);
const wasi = new WASI({version: 'preview1', returnOnExit: true});
const wasm = brotliDecompressSync(readFileSync(new URL('thumbnail-decoder.wasm.br', import.meta.url)));
const instance = new WebAssembly.Instance(new WebAssembly.Module(wasm), wasi.getImportObject());
wasi.initialize(instance);
const {memory, artwork_input, artwork_output, artwork_decode} = instance.exports;

function frame(packed, compressed) {
  const prefix = packed.readUInt32BE(4);
  const chunks = Math.ceil(compressed.length / 65536);
  const size = prefix - 8 + compressed.length + chunks * 12 + 12;
  if (size > limit) throw new Error('Oversized PNG');
  const png = Buffer.allocUnsafeSlow(size);
  let offset = packed.copy(png, 0, 8, prefix);
  for (let i = 0; i < compressed.length; i += 65536) {
    const data = compressed.subarray(i, i + 65536);
    png.writeUInt32BE(data.length, offset);
    png.write('IDAT', offset + 4);
    png.set(data, offset + 8);
    const end = offset + 8 + data.length;
    png.writeUInt32BE(crc32(png.subarray(offset + 4, end)), end);
    offset = end + 4;
  }
  packed.copy(png, offset, prefix + 12, prefix + 24);
  return png;
}

function restore(packed, sha256) {
  if (packed.length > limit) throw new Error('Oversized artwork');
  new Uint8Array(memory.buffer, artwork_input(), packed.length).set(packed);
  const size = artwork_decode(packed.length);
  if (!size) throw new Error('Invalid artwork');
  const data = Buffer.from(memory.buffer, artwork_output(), size);
  if (packed.toString('ascii', 0, 4) === 'DSR1') return Buffer.from(data);
  // Native zlib can differ between Node distributions. Always prove the
  // portable path at package time, and use it if native bytes differ.
  if (sha256) {
    const png = frame(packed, deflateSync(data, options));
    if (createHash('sha256').update(png).digest('hex') === sha256) return png;
  }
  return frame(packed, load('./pako-deflate.cjs').deflate(data, options));
}

if (isMainThread) {
  process.stdout.write(restore(readFileSync(0)));
} else {
  // Each idle decoder is retired by the server, releasing its header table.
  let headers;
  parentPort.on('message', ({file, sha256, headerOffset, headerBytes}) => {
    let packed = readFileSync(file);
    if (headerBytes !== undefined) {
      headers ??= brotliDecompressSync(readFileSync(new URL('headers.br', import.meta.url)), {maxOutputLength: limit});
      if (!Number.isSafeInteger(headerOffset) || headerOffset < 0 || !Number.isSafeInteger(headerBytes) ||
          headerBytes < 1 || headerOffset + headerBytes > headers.length || headerBytes + packed.length > limit) {
        throw new Error('Invalid artwork header range');
      }
      packed = Buffer.concat([headers.subarray(headerOffset, headerOffset + headerBytes), packed]);
    }
    const png = restore(packed, sha256);
    parentPort.postMessage(png, [png.buffer]);
  });
}
