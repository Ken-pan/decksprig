import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const sun = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>';

export function websiteAppearance(zh = false) {
  const label = zh ? '外观' : 'Appearance';
  const choices = Object.entries(zh ? {light:'浅色',dark:'深色',system:'跟随系统'} : {light:'Light',dark:'Dark',system:'System'});
  return `<details class="header-preference" data-header-preference data-appearance-control>
    <summary class="header-pref-trigger" aria-label="${label}"><span data-theme-icon>${sun}</span></summary>
    <div class="header-pref-menu"><span class="header-pref-label">${label}</span>
      <div role="group" aria-label="${label}">${choices.map(([key,text]) => `<button type="button" data-appearance-choice="${key}" aria-pressed="${key === 'system'}">${text}</button>`).join('')}</div>
    </div>
  </details>`;
}

export const websiteReadingAssets = '<script src="/appearance.js"></script><link rel="stylesheet" href="/foundation.css"><link rel="stylesheet" href="/reading.css"><link rel="stylesheet" href="/header-controls.css"><script defer src="/header-controls.js"></script><script defer src="/reading.js"></script>';

export function websiteReadingHeader({ zh = false, alternate, action = '/app' } = {}) {
  const home = zh ? '/zh/' : '/';
  return `<header class="site-reading-header">
    <div class="site-reading-bar">
      <a class="site-reading-brand" href="${home}"><span aria-hidden="true"></span>Decksprig</a>
      <nav aria-label="${zh ? '页面导航' : 'Page navigation'}">
        ${alternate ? `<a class="site-reading-locale" data-site-locale href="${alternate}" lang="${zh ? 'en' : 'zh-Hans'}" hreflang="${zh ? 'en' : 'zh-Hans'}">${zh ? 'English' : '中文'}</a>` : ''}
        ${websiteAppearance(zh)}
        <a class="site-reading-action" href="${action}">${zh ? '打开编辑器' : 'Open editor'}</a>
      </nav>
    </div>
  </header>`;
}

const quickPages = [
  ['start','Start a document','创建文稿'],
  ['edit','Make a change','修改内容'],
  ['present','Present','预览演示'],
  ['backup','Back up and share','备份与分享'],
  ['ai','Work with AI','让 AI 帮忙'],
  ['local','Run on your computer','在电脑上运行'],
  ['help','Limits and help','限制与帮助'],
  ['migrate','Moving from Deckleaf','从 Deckleaf 迁移'],
];

export async function prepareWebsiteReading(out) {
  async function render(file, transform) {
    const path = resolve(out,file);
    await writeFile(path,transform(await readFile(path,'utf8')));
  }
  for (const [file,zh] of [['guide.html',false],['guide.zh-CN.html',true],['demo.html',false]]) {
    await render(file, html => {
      const demo = file === 'demo.html';
      const content = html
        .replace('<!--site-reading-assets-->', websiteReadingAssets)
        .replace('<!--site-reading-header-->', websiteReadingHeader({ zh, alternate: demo ? null : zh ? '/guide.html' : '/guide.zh-CN.html' }));
      if (demo) return content;
      for (const [id] of quickPages) {
        if (!content.includes('id="' + id + '"')) throw new Error('Missing guide section: ' + file + ' #' + id);
      }
      const links = quickPages.map(([id,en,cn]) => `<li><a href="#${id}">${zh ? cn : en}</a></li>`).join('');
      return content.replace('<!--guide-outline-->','<nav class="guide-outline" aria-label="' + (zh ? '本页内容' : 'On this page') + '"><h2>' + (zh ? '本页内容' : 'On this page') + '</h2><ul>' + links + '</ul></nav>');
    });
  }

  for (const file of ['privacy.html','licenses.html']) {
    await render(file, html => html.replace(' · Deckleaf</title>',' · Decksprig</title>')
      .replace('<link rel="stylesheet" href="/legal.css">', '<link rel="stylesheet" href="/legal.css">' + websiteReadingAssets)
      .replace('<body><main>', '<body class="site-reading site-legal"><a class="site-reading-skip" href="#main">Skip to content</a>' + websiteReadingHeader() + '<main id="main" tabindex="-1">')
      .replace(/<a class="brand" href="\/">[\s\S]*?<\/a>/,''));
  }
}
