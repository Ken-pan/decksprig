import type {Slide} from './model';

export function slideNavigationName(slide:Slide):string {
  const title=slide.elements.find(e=>e.type==='text'&&!e.hidden&&['title','heading'].includes(e.design?.text??''));
  return slide.navigationTitle?.trim()||(slide.template?.prototype==='cover'?'Cover':slide.pageSection?.trim())||slide.source?.label?.trim()||title?.text.trim().replace(/\s+/g,' ')||'';
}
