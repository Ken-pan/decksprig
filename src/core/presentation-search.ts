import type {Deck} from './model';
import {slideSearchText} from './slide-label';

function normalizeQuery(value:string) {
  return value.normalize('NFKC').toLocaleLowerCase().trim().replace(/\s+/g,' ');
}

/** Keep page order for browsing and put an exact page ahead of incidental digits. */
export function presentationSearch(slides:Deck['slides']) {
  const pages=slides.map((slide,index)=>({slide,index,text:normalizeQuery(slideSearchText(slide,index))}));
  return (query:string) => {
    const term=normalizeQuery(query);
    if (!term) return pages;
    const number=/^(?:slide )?([0-9]+)$/.exec(term);
    const exact=number ? pages[Number(number[1])-1] : undefined;
    const matches=pages.filter(page=>page!==exact && page.text.includes(term));
    return exact ? [exact,...matches] : matches;
  };
}
