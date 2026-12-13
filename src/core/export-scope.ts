import type {Deck} from './model';

// Keep the preview and the measured export tied to the same revision. A missing
// slide must never turn a partial export into a whole-document download.
export function exportSelection(source: Deck, ids: readonly string[]) {
  const {id, revision} = source;
  const selected = new Set(ids);
  return (snapshot: Deck): Deck => {
    const slides = snapshot.slides.filter(slide => selected.has(slide.id));
    if (snapshot.id !== id || snapshot.revision !== revision || !selected.size || slides.length !== selected.size) {
      throw new Error('The slides changed. Reopen Export and check your selection.');
    }
    // Native archives and linked presentations refer to the complete document.
    const {nativeSource, googleSource, ...copy} = snapshot;
    return {...copy, slides};
  };
}
