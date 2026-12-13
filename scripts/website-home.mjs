import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import copy from './website-home-copy.json' with { type: 'json' };

const catalog = [
  { id: 'portfolio', name: 'Editorial', file: 'editorial', use: ['Portfolio', '作品集'], pages: [
    [1, 'Cover', '封面'], [12, 'Project evidence', '作品细节'], [19, 'Results', '成果展示'],
  ] },
  { id: 'review', name: 'Studio', file: 'studio', use: ['Project review', '项目评审'], pages: [
    [1, 'Cover', '封面'], [10, 'Research evidence', '研究证据'], [19, 'Progress chart', '进度图表'],
  ] },
  { id: 'minimal', name: 'Minimalist', file: 'minimalist', use: ['General presentation', '通用演示'], pages: [
    [1, 'Cover', '封面'], [10, 'Image detail', '图像细节'], [12, 'Before and after', '前后对比'],
  ] },
  { id: 'proposal', name: 'Monograph', file: 'monograph', use: ['Design proposal', '设计提案'], pages: [
    [1, 'Cover', '封面'], [10, 'Visual direction', '视觉方向'], [11, 'Material studies', '材料研究'],
  ] },
  { id: 'pitch', name: 'Signal', file: 'signal', use: ['Product pitch', '产品路演'], pages: [
    [1, 'Cover', '封面'], [8, 'Product demo', '产品展示'], [24, 'Closing ask', '收尾诉求'],
  ] },
  { id: 'report', name: 'Ledger', file: 'ledger', use: ['Data report', '数据报告'], pages: [
    [1, 'Cover', '封面'], [8, 'Metric dashboard', '指标概览'], [12, 'Data table', '数据表格'],
  ] },
];

const escapeHtml = value => value.replace(/[&<>"']/g, character => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]
));

function templateCard(template, copy, zh) {
  const use = escapeHtml(template.use[Number(zh)]);
  const path = '/app?template=' + template.id;
  const image = number => '/assets/showcase/' + template.file + '-' + number + '.webp';
  const choices = template.pages.map(([number, en, cn]) => {
    const page = zh ? copy.pageNumber.replace('{n}', number) : copy.pageNumber + ' ' + number;
    const label = zh ? cn : en;
    const caption = escapeHtml(page + ' · ' + label);
    return '<button type="button" class="preview-choice" aria-pressed="false" data-source="' +
      image(number) + '" data-caption="' + caption + '">' + escapeHtml(label) + '</button>';
  }).join('');
  return `
    <li class="template-card" id="template-${template.file}">
      <figure class="template-media">
        <img src="/assets/showcase/${template.file}-cover.webp" width="640" height="361" loading="lazy" decoding="async" alt="${template.name} · ${use}">
        <button class="template-cover" type="button" aria-haspopup="dialog" aria-label="${copy.preview} · ${template.name}" hidden>
          <span class="preview-affordance"><svg class="ic" aria-hidden="true"><use href="#expand"/></svg>${copy.preview}</span>
        </button>
      </figure>
      <div class="template-meta"><h3>${template.name}</h3><p class="template-use-case">${use}</p></div>
      <div class="template-actions">
        <a class="template-use" href="${path}" target="_blank" rel="noopener noreferrer" aria-label="${copy.useTemplate}: ${template.name}">${copy.useTemplate}</a>
        <a class="template-download" href="/assets/${template.file}.deck.json" download aria-label="${copy.deckFile} · ${template.name}"><svg class="ic" aria-hidden="true"><use href="#download"/></svg>${copy.deckFile}</a>
      </div>
      <template>${choices}</template>
    </li>`;
}

export async function renderWebsiteHome(out) {
  const source = await readFile(resolve(out, 'index.html'), 'utf8');
  await mkdir(resolve(out, 'zh'), { recursive: true });
  for (const [locale, zh] of [['en', false], ['zh', true]]) {
    const text = copy[locale];
    const page = {
      ...text,
      language: zh ? 'zh-Hans' : 'en',
      homePath: zh ? '/zh/' : '/',
      guidePath: zh ? '/guide.zh-CN.html' : '/guide.html',
      localePath: zh ? '/' : '/zh/',
      localeLanguage: zh ? 'en' : 'zh-Hans',
      toolboxPath: zh ? 'zh/' : '',
    };
    const html = source.replace(/\{\{(\w+)\}\}/g, (_, key) => {
      if (key === 'templateCards') return catalog.map(template => templateCard(template, text, zh)).join('');
      if (!Object.hasOwn(page, key)) throw new Error('Missing homepage copy: ' + key);
      return escapeHtml(page[key]);
    });
    await writeFile(resolve(out, zh ? 'zh/index.html' : 'index.html'), html);
  }
}
