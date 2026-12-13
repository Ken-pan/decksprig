import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, access, symlink, lstat, readlink, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {galleryThumbnails, runtimePublicAssets} from '../scripts/public-assets.mjs';
import {observeThumbnail} from '../src/core/thumbnail-visibility';
import {iconLibrary, resourceCatalog} from '../server/resource-catalog';
import {ICON_SETS} from '../src/core/resources';

test('runtime builds keep gallery dependencies and fonts but omit duplicate working assets', async () => {
  const root = await mkdtemp(join(tmpdir(), 'deck-runtime-assets-'));
  const keep = ['brand/references/approved-logo-source.png', 'brand/references/header-outline-vector.svg', 'fonts/document.ttf', 'resources/blue-black-v1/png/spot.png', 'resources/blue-black-v1/references/style-master.png', 'resources/blue-black-v1/prompts.json', 'resources/blue-black-v1/jszip.min.js', 'resources/characters-v1/manifest.json', 'resources/deck-graphics-v1/deck-graphics-v1.zip'];
  const omit = ['brand/references/deck-studio-original.png', 'brand/references/header-outline-vector-before-simple-20261025.svg', 'resources/blue-black-ai-v1/source.png', 'resources/blue-black-spots-v2/source.png', 'resources/blue-black-v1/qa/screenshot.png', 'resources/blue-black-v1/blue-black-library-v1.2.zip', '.DS_Store'];
  for (const path of [...keep, ...omit]) {const file=join(root,'public',path);await mkdir(join(file,'..'),{recursive:true});await writeFile(file,path);}
  const plugin = runtimePublicAssets();
  plugin.configResolved({root,build:{outDir:'dist'}});
  await plugin.closeBundle();
  for (const path of keep) assert.equal(await readFile(join(root,'dist',path),'utf8'),path);
  for (const path of omit) await assert.rejects(access(join(root,'dist',path)));
  for (const path of omit) assert.equal(await readFile(join(root,'public',path),'utf8'),path);
});

test('runtime assets copy into a linked build directory without replacing its link or existing files', async t => {
  const root = await mkdtemp(join(tmpdir(), 'deck-linked-build-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  await mkdir(join(root, 'public/fonts'), {recursive:true});
  await mkdir(join(root, 'release/local-build'), {recursive:true});
  await writeFile(join(root, 'public/fonts/document.ttf'), 'document font');
  await writeFile(join(root, 'release/local-build/index.html'), 'built entry');
  await symlink('release/local-build', join(root, 'dist'), 'dir');
  const plugin = runtimePublicAssets();
  plugin.configResolved({root, build:{outDir:'dist'}});
  await plugin.closeBundle();
  assert.equal((await lstat(join(root, 'dist'))).isSymbolicLink(), true);
  assert.equal(await readlink(join(root, 'dist')), 'release/local-build');
  assert.equal(await readFile(join(root, 'dist/index.html'), 'utf8'), 'built entry');
  assert.equal(await readFile(join(root, 'dist/fonts/document.ttf'), 'utf8'), 'document font');
  assert.equal(await readFile(join(root, 'public/fonts/document.ttf'), 'utf8'), 'document font');
});

test('thumbnail canvases leave the viewport and share a lifecycle-safe observer', () => {
  const original = globalThis.IntersectionObserver;
  let created=0, disconnected=0, callback:IntersectionObserverCallback;
  const observed = new Set<Element>();
  class Observer {
    constructor(cb:IntersectionObserverCallback){created++;callback=cb;}
    observe(target:Element){observed.add(target);}
    unobserve(target:Element){observed.delete(target);}
    disconnect(){disconnected++;observed.clear();}
  }
  globalThis.IntersectionObserver=Observer as unknown as typeof IntersectionObserver;
  try {
    const a={} as Element,b={} as Element,updatesA:boolean[]=[],updatesB:boolean[]=[];
    const stopA=observeThumbnail(a,value=>updatesA.push(value)),stopB=observeThumbnail(b,value=>updatesB.push(value));
    assert.equal(created,1);assert.equal(observed.size,2);
    const send=(target:Element,isIntersecting:boolean)=>callback!([{target,isIntersecting} as IntersectionObserverEntry],{} as IntersectionObserver);
    send(a,true);send(a,false);send(b,true);
    assert.deepEqual(updatesA,[true,false]);assert.deepEqual(updatesB,[true]);
    stopA();send(a,true);assert.deepEqual(updatesA,[true,false]);assert.equal(observed.size,1);assert.equal(disconnected,0);
    stopB();assert.equal(disconnected,1);
    const stop=observeThumbnail(a,()=>{});assert.equal(created,2);stop();assert.equal(disconnected,2);
  } finally {globalThis.IntersectionObserver=original;}
});

test('lightweight icon counts match installed bodies and concurrent library reads share ownership', async () => {
  const catalog=await resourceCatalog();
  for (const set of ICON_SETS) {
    const [first, second]=await Promise.all([iconLibrary(set.id),iconLibrary(set.id)]);
    assert.equal(first,second);
    assert.equal(catalog.collections.find(collection=>collection.id===set.id)!.count,Object.keys(first.data.icons).length);
  }
  assert.equal(catalog.iconCount,catalog.collections.reduce((sum,collection)=>sum+collection.count,0));
  await assert.rejects(iconLibrary('../invalid'),/Unsupported/);
});

test('indexed icon search keeps aliases, translated queries, styles and exact/prefix rank', async () => {
  const {searchIcons} = await import('../src/core/icon-search');
  const sets = [
    {prefix: 'lucide', data: {icons: {house: {}, 'home-page': {}, home: {}, 'my-home': {}}, aliases: {'home-solid': {}}}},
    {prefix: 'ph', data: {icons: {'home-duotone': {}, home: {}, 'home-fill': {}}}},
  ];
  const all = searchIcons(sets, 'home', 'all');
  assert.deepEqual(all, ['lucide:home', 'ph:home', 'lucide:home-page', 'ph:home-fill', 'lucide:home-solid',
    'ph:home-duotone', 'lucide:house', 'lucide:my-home']);
  assert.deepEqual(searchIcons(sets, '首页', 'solid'), ['ph:home-fill', 'lucide:home-solid']);
  assert.deepEqual(searchIcons(sets, 'HOME', 'duotone'), ['ph:home-duotone']);
  assert.deepEqual(searchIcons(sets, 'constructor', 'all'), []);
  assert.deepEqual(searchIcons(sets.slice(0, 1), 'home page', 'all'), ['lucide:home-page']);
  assert.deepEqual(searchIcons(sets, 'home', 'all'), all);
  assert.deepEqual(searchIcons([{prefix:'other', data:{icons:{test:{}}}}, sets[1]], 'test', 'all'), ['other:test']);
});

test('gallery starts the first rows, defers offscreen cards and keeps no-script previews and original downloads', async () => {
  const html = await readFile('public/resources/blue-black-v1/index.html', 'utf8');
  const cards = [...html.matchAll(/<img src="(png\/[\w-]+\.png)"/g)];
  assert(cards.length > 0);
  const rendered = galleryThumbnails(html);
  assert.equal(galleryThumbnails(rendered), rendered);
  const deferred = [...rendered.matchAll(/<img hidden data-thumbnail="([^"]+)"([^>]*)><noscript>(.*?)<\/noscript>/g)];
  assert.equal(deferred.length, cards.length - 12);
  for (const [, url, attrs, fallback] of deferred) assert.equal(fallback, `<img src="${url}"${attrs}>`);
  const restored = rendered.replace(/<img hidden data-thumbnail=[^>]+><noscript>(.*?)<\/noscript>/g, '$1');
  assert(rendered.includes("im.src=selected.file+'?display';"));
  assert.equal(restored.replaceAll('?thumbnail', '').replace("+'?display'", ''), html);
  for (const [, file] of cards) {
    assert(rendered.includes(`<img src="${file}?thumbnail"`));
    assert(rendered.includes(`class="download" href="${file}"`));
  }
});
