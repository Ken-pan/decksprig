import type { Slide } from './model';
import {slideLabel, slideSearchText} from './slide-label';

/** A preview caption comes from visible content. Legacy page titles, notes and
 * hidden objects are not search results or captions. Positions stay global. */
export function sorterPages(slides: readonly Slide[], query: string) {
  const term = query.trim().toLowerCase();
  const number = /^#(\d+)$/.exec(term)?.[1];
  return slides.flatMap((slide, index) => {
    if (number ? index + 1 !== Number(number) : term && !slideSearchText(slide, index).toLowerCase().includes(term)) return [];
    const lines = slide.elements.filter(e => e.type === 'text' && !e.hidden && e.pageElement?.kind !== 'page-number' && e.text?.trim());
    // A section number or a prominent statistic can also have the title role.
    const headings = lines.filter(e => /\p{L}/u.test(e.text));
    const heading = headings.find(e => e.design?.text === 'title') ?? headings.find(e => e.design?.text === 'heading')
      ?? lines.reduce<typeof lines[number] | undefined>((best,e) => !best || e.fontSize > best.fontSize ? e : best, undefined);
    const caption = heading?.text?.trim().replace(/\s+/g, ' ').slice(0, 120) || '';
    return [{slide, index, label: slideLabel(index), caption}];
  });
}

/** Convert a one-based final block position into the editor's before/after drop.
 * Remove the moving items first so forward moves don't drift by the selection size. */
export function sorterDestination(order: readonly string[], ids: readonly string[], position: number) {
  if (!ids.length || !Number.isInteger(position) || position < 1) return;
  const selected = new Set(ids);
  const rest = order.filter(id => !selected.has(id));
  if (!rest.length || rest.length + selected.size !== order.length || position > rest.length + 1) return;
  if (ids.every((id, index) => order[position - 1 + index] === id)) return;
  return position > rest.length
    ? {target:rest[rest.length - 1],after:true}
    : {target:rest[position - 1],after:false};
}
