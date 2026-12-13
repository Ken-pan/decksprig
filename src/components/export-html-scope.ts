import type { Deck } from '../core/model';
import { countLabel } from '../core/ui-copy';

// Local Web page downloads serialize the visible slides, including data the
// player doesn't paint. Publish uses a different copy, and Deck keeps all slides.
export function htmlDownloadNotice(deck: Deck | null, exclude = false): string {
  if (!deck) return '';
  let visibleSlides = 0, slidesWithNotes = 0, hiddenObjects = 0;
  for (const slide of deck.slides) {
    if (slide.hidden) continue;
    visibleSlides++;
    if (slide.notes.trim()) slidesWithNotes++;
    for (const element of slide.elements) if (element.hidden) hiddenObjects++;
  }
  if (!visibleSlides) return '';

  // Describe the kinds of information without displaying the private values.
  const items: string[] = [];
  if (slidesWithNotes) items.push(`speaker notes on ${countLabel(slidesWithNotes, 'slide')}`);
  if (hiddenObjects) items.push(countLabel(hiddenObjects, 'hidden object'));
  if (deck.provenance?.filename?.trim()) items.push('the source filename');
  if (deck.provenance?.url?.trim()) items.push('the source URL');
  if (!items.length) return '';
  const summary = new Intl.ListFormat('en-US').format(items);
  return exclude
    ? `This copy excludes ${summary}. Images and links may still contain private information.`
    : `The downloaded HTML file may include ${summary}.`;
}
