import type {Deck, TextRun} from './model';

export type FontAudit = {
  family: string;
  status: 'embedded'|'loaded'|'local'|'missing'|'partial';
  pages: number[];
  weights: number[];
  pagesByWeight: Record<number, number[]>;
  missingWeights?: number[];
};

export function fontInventory(deck: Deck): FontAudit[] {
  const fonts = new Map<string, FontAudit>();
  deck.slides.forEach((slide, index) => {
    const page = index + 1;
    for (const element of slide.elements) {
      if (element.hidden || !['text', 'table'].includes(element.type)) continue;
      function record(run?: TextRun) {
        const family = run?.fontFamily || element.fontFamily;
        const weight = run?.fontWeight ?? (run?.bold === undefined ? element.fontWeight : run.bold ? 700 : 400);
        let font = fonts.get(family);
        if (!font) {
          font = {family, pages: [], status: 'missing', weights: [], pagesByWeight: {}};
          fonts.set(family, font);
        }
        // Pages are traversed in order. Count a repeated run on the same page once.
        if (font.pages.at(-1) !== page) font.pages.push(page);
        if (!font.pagesByWeight[weight]) {
          font.weights.push(weight);
          font.pagesByWeight[weight] = [];
        }
        const pages = font.pagesByWeight[weight];
        if (pages.at(-1) !== page) pages.push(page);
      }
      record();
      for (const run of element.runs ?? []) if (run.text.length) record(run);
      for (const paragraph of element.paragraphs ?? []) {
        for (const run of paragraph.runs) if (run.text.length) record(run);
        if (paragraph.endStyle) record(paragraph.endStyle);
      }
    }
  });
  return [...fonts.values()];
}

/** Page numbers are one-based, just like the document-level font inventory. */
export function missingFontUsage(font: FontAudit) {
  const issues = font.status === 'missing' ? font.weights : font.status === 'partial' ? font.missingWeights ?? [] : [];
  return [...issues].sort((a, b) => a - b).map(weight => ({weight, pages: font.pagesByWeight[weight]}));
}

export async function auditFonts(deck: Deck): Promise<FontAudit[]> {
  await document.fonts.ready;
  return Promise.all(fontInventory(deck).map(async f => {
    const family = f.family.replace(/["\\]/g,'');
    const embedded = deck.fonts?.filter(v=>v.family===f.family) ?? [];
    if (embedded.length) {
      const missingWeights = f.weights.filter(weight=>!embedded.some(v=>{
        const [min,max=min]=v.weight.trim().split(/\s+/).map(Number); return weight>=min && weight<=max;
      }));
      return {...f,status:missingWeights.length?'partial':'embedded',missingWeights};
    }
    if ([...document.fonts].some(face=>face.family.replace(/["']/g,'')===f.family && face.status==='loaded')) return {...f,status:'loaded'};
    try { await new FontFace(`deck-audit-${crypto.randomUUID()}`, `local("${family}")`).load(); return {...f,status:'local'}; }
    catch { return {...f,status:'missing'}; }
  }));
}
