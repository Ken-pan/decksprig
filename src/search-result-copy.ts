import {normalize, characters, offsets} from './core/search-text';
import type {SearchAction} from './search-actions';

type Line = {before: string; match: string; after: string};
const plain = (before = ''): Line => ({before, match: '', after: ''});
function highlight(text:string, terms:string[], limit?:number): Line | undefined {
  for (const term of terms) {
    const range=offsets(text,term);
    if (!range) continue;
    const {start,end}=range;
    if (!limit || text.length<=limit) return {before:text.slice(0,start),match:text.slice(start,end),after:text.slice(end)};
    const segments=characters.segment(text);
    const left=Math.max(0,Math.min(start-Math.floor(limit/3),text.length-limit));
    const right=Math.max(left+limit,end);
    let from=segments.containing(left)?.index??0, to=segments.containing(right)?.index??text.length;
    // Prefer a nearby word break without discarding long identifiers or CJK.
    if (from && !/\s/.test(text[from-1])) {
      const space=text.indexOf(' ',from);
      if (space>=from && space<start && space-from<=12) from=space+1;
    }
    if (to<text.length && !/\s/.test(text[to])) {
      const space=text.lastIndexOf(' ',to);
      if (space>=end && to-space<=12) to=space;
    }
    return {
      before:(from?'…':'')+text.slice(from,start).trimStart(),
      match:text.slice(start,end),
      after:text.slice(end,Math.max(end,to)).trimEnd()+(to<text.length?'…':''),
    };
  }
}

/** Only the mounted results pay for snippets. Ranking and destinations stay unchanged. */
export function searchResultCopy(action:SearchAction, query:string, compact=false) {
  const term=normalize(query).trim().replace(/\s+/g,' ');
  const original={title:plain(action.label), detail:plain(action.detail)};
  if (!term) return original;
  const terms=term.includes(' ')?[term,...term.split(' ')]:[term];
  const limit=compact?52:90;
  const title=highlight(action.label,terms,action.kind==='object'?limit:undefined), detail=highlight(action.detail??'',terms);
  const visible=normalize(action.label+' '+(action.detail??''));
  const missing=term.split(' ').filter(word=>!visible.includes(word));
  if (!missing.length) return {title:title??original.title,detail:detail??original.detail};
  const contextTerms=terms.length>1?[term,...missing]:terms;
  for (const source of action.sources??[]) {
    const hit=highlight(source.text.replace(/\s+/g,' ').trim(),contextTerms,limit);
    if (!hit) continue;
    if (action.kind==='slide') {
      return {title:plain([action.label,source.label,action.hidden?'Hidden from presentation':''].filter(Boolean).join(' · ')),detail:hit,notes:source.notes?source.text:undefined};
    }
    const location=source.label ? action.detail?.replace(/^Object\b/,source.label) : action.detail;
    return {title:hit,detail:plain(location)};
  }
  if (action.kind==='command' && action.searchText) {
    const alias=highlight(action.searchText,contextTerms);
    if (alias) return {title:original.title,detail:{before:'',match:alias.match,after:''}};
  }
  return original;
}

// Resolve at activation so Enter and clicking a row use the same excerpt.
export function searchSelection(action:SearchAction, query:string):SearchAction {
  const reveal=action.revealNotes;
  if (!reveal || action.disabled) return action;
  const copy=searchResultCopy(action,query);
  if (!('notes' in copy) || typeof copy.notes!=='string') return action;
  // The textarea normalizes line endings. Restore spaces collapsed by the excerpt.
  const text=copy.notes.replace(/\r\n?/g,'\n');
  let start=text.replace(/\s+/gu,' ').indexOf(copy.detail.match);
  if (start<0) return action;
  let end=start+copy.detail.match.length;
  for (const whitespace of text.matchAll(/\s+/gu)) {
    if (whitespace.index>=end) break;
    const extra=whitespace[0].length-1;
    if (whitespace.index<start) start+=extra;
    end+=extra;
  }
  return {...action,run:()=>reveal({start,end})};
}
