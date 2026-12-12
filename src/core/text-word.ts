import type {TextRange} from './text-range-format';
import {segmentAt,textGraphemes} from './text-graphemes';

let words: Intl.Segmenter | undefined;

/** The closest insertion point can fall on either side of the clicked glyph.
 * A hit on the margin or on whitespace places a caret, never a word selection. */
export function wordAtPointer(text: string, offset: number, hit: (range: TextRange) => boolean): TextRange {
  const graphemes = textGraphemes(text);
  const segments = (words ??= new Intl.Segmenter(undefined, {granularity: 'word'})).segment(text);
  const char = segmentAt(text,graphemes,offset);
  const caret = char && char.index < offset ? char.index + char.segment.length : offset;
  for (const index of [offset, offset - 1]) {
    const part = segmentAt(text,segments,index);
    if (!part || !part.segment.trim()) continue;
    const unit = part.isWordLike ? part : segmentAt(text,graphemes,index)!;
    const range = {start:unit.index, end:unit.index + unit.segment.length};
    if (hit(range)) return range;
  }
  return {start:caret, end:caret};
}
