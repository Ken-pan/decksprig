import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { build } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Build independently so the reference never enters the startup path of the editor.
const { output } = await build({
  configFile: false, plugins: [svelte()],
  build: {
    write: false, copyPublicDir: false, cssCodeSplit: false,
    rolldownOptions: { input: 'src/gallery.ts', output: { codeSplitting: false, format: 'iife' } }
  }
});
const js = output.find(item => item.type === 'chunk' && item.isEntry).code;
let css = output.find(item => item.fileName.endsWith('.css')).source;
const template = await readFile('gallery.html', 'utf8');
const entry = '<script type="module" src="/src/gallery.ts"></script>';
const web = process.argv[2] === '--web' ? process.argv[3] : undefined;
if (web) {
  // The website already serves the UI fonts and brand. External scripts keep its script policy intact.
  const asset = async (body, extension) => {
    const hash = createHash('sha256').update(body).digest('hex').slice(0, 12);
    const path = 'assets/gallery-' + hash + '.' + extension;
    await writeFile(join(web, path), body);
    return '/' + path;
  };
  const [style, script] = await Promise.all([asset(css, 'css'), asset(js, 'js')]);
  const html = template.replace('</head>', '<link rel="stylesheet" href="' + style + '"></head>')
    .replace(entry, '<script src="' + script + '"></script>');
  await writeFile(join(web, 'gallery.html'), html);
} else {
  for (const url of new Set(css.match(/\/(?:fonts|brand)\/[\w.-]+\.(?:woff2|svg)(?:\?v=\w+)?/g))) {
    const type = url.includes('.woff2') ? 'font/woff2' : 'image/svg+xml';
    const bytes = await readFile('public' + url.split('?')[0]);
    css = css.replaceAll(url, 'data:' + type + ';base64,' + bytes.toString('base64'));
  }
  const html = template.replace('</head>', () => '<style>' + css + '</style></head>')
    .replace(entry, () => '<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>');
  await mkdir('output/design-system', { recursive: true });
  await writeFile('output/design-system/gallery.html', html);
  console.log('Wrote output/design-system/gallery.html');
}
