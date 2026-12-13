export const normalize = (value: string) => value.normalize('NFKC').toLocaleLowerCase();
export const characters = /* @__PURE__ */ new Intl.Segmenter('en', {granularity:'grapheme'});

// Match the same way the index does, but preserve the user's spelling. A
// compatibility ligature or combining mark can change normalized offsets.
export function offsets(text:string, term:string) {
  const normalized=normalize(text), start=normalized.indexOf(term);
  if (start < 0) return;
  const end=start+term.length;
  if (normalized.length===text.length && normalize(text.slice(start,end))===term) return {start,end};
  let offset=0, first=0;
  for (const {segment,index} of characters.segment(text)) {
    if (offset<=start) first=index;
    offset+=normalize(segment).length;
    if (offset>=end) return {start:first,end:index+segment.length};
  }
}

// Library and layer labels collapse whitespace in the browser. Search the
// same visible string while retaining original spelling, width and accents.
export const labelKey=(text:string)=>normalize(text).trim().replace(/\s+/gu,' ');

export function labelParts(value:string,query:string,documentTitle=false) {
  const text=value.trim().replace(/\s+/gu,' '), term=labelKey(query);
  const range=term && offsets(text,term);
  if(range) return {before:text.slice(0,range.start),match:text.slice(range.start,range.end),after:text.slice(range.end)};
  // Reserve a final project/version segment when several titles share a long prefix.
  if(documentTitle && text.length>30){
    const tail=/\s[·–—|/-]\s[^·–—|/]{2,20}(?:\s·\s\d{1,5})?$/u.exec(text);
    if(tail)return {before:text.slice(0,tail.index),match:'',after:text.slice(tail.index)};
  }
}
