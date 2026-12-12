let segmenter: Intl.Segmenter | undefined;

/** Segment indexes are UTF-16 offsets, just like selections and native range edits. */
export function textGraphemes(text: string) {
  return (segmenter ??= new Intl.Segmenter(undefined, {granularity: 'grapheme'})).segment(text);
}

/** WebKit may return the preceding segment when asked about a high surrogate.
 * The low surrogate belongs to the same scalar and gives the original offsets. */
export function segmentAt(text:string, segments:Intl.Segments, index:number){
  const code=text.codePointAt(index);
  return segments.containing(code!==undefined&&code>0xffff?index+1:index);
}
