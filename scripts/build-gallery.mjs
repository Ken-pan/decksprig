import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// A standalone reference that can run offline, outside the editor's data origin.
const { output } = await build({
  configFile: false, plugins: [svelte()],
  build: {
    write: false, copyPublicDir: false, cssCodeSplit: false,
    rolldownOptions: { input: 'src/gallery.ts', output: { codeSplitting: false, format: 'iife' } }
  }
});
const js = output.find(item => item.type === 'chunk' && item.isEntry).code;
let css = output.find(item => item.fileName.endsWith('.css')).source;
for (const url of new Set(css.match(/\/(?:fonts|brand)\/[\w.-]+\.(?:woff2|svg)(?:\?v=\w+)?/g))) {
  const type = url.includes('.woff2') ? 'font/woff2' : 'image/svg+xml';
  const bytes = await readFile('public' + url.split('?')[0]);
  css = css.replaceAll(url, 'data:' + type + ';base64,' + bytes.toString('base64'));
}
const template = await readFile('gallery.html', 'utf8');
const html = template.replace('</head>', () => '<style>' + css + '</style></head>')
  .replace('<script type="module" src="/src/gallery.ts"></script>',
    () => '<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>');
await mkdir('output/design-system', { recursive: true });
await writeFile('output/design-system/gallery.html', html);
console.log('Wrote output/design-system/gallery.html');
