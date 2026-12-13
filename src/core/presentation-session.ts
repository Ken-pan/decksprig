import type { Deck, Slide } from './model';
import { objectMotionVisible, resolveObjectMotion } from './motion-sequence';
import { adjacentVisibleSlide } from './slide-visibility';

/** Preserve each slide's builds while skipping hidden pages in either direction. */
export function navigatePresentationCue(slides: Deck['slides'], index: number, step: number, direction: number, counts: number[]) {
  if (direction > 0 && step < counts[index]) return {index, step: step + 1};
  if (direction < 0 && step > 0) return {index, step: step - 1};
  const next = adjacentVisibleSlide(slides, index, direction);
  return next === null ? {index, step} : {index: next, step: direction > 0 ? 0 : counts[next]};
}

/**
 * Static thumbnails show the settled click boundary without playing motion
 * or activating embedded prototypes in a second window.
 */
export function speakerPreview(slide: Slide, step: number, original: boolean): Slide {
  if (original) return slide;
  const hidden = new Set(resolveObjectMotion(slide).entries
    .filter(entry => !objectMotionVisible(entry, step)).map(entry => entry.id));
  if (!hidden.size) return slide;
  return {...slide, elements: slide.elements.map(item => hidden.has(item.id) ? {...item, hidden:true} : item)};
}

/** Presentation state is ephemeral: it never enters a document transaction. */
export interface SpeakerSession {
  deck: Deck;
  original: boolean;
  index: number;
  step: number;
  steps: number;
  elapsed: string;
  timerRunning: boolean;
  blackout: boolean;
  notesSize: number;
}

export function formatPresentationTime(milliseconds: number) {
  const seconds = Math.floor(Math.max(0, milliseconds) / 1000);
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export function presentationSlideNumber(value: string, count: number): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const number = Number(value.trim());
  return Number.isSafeInteger(number) && number >= 1 && number <= count ? number - 1 : null;
}

/** A monotonic clock avoids interval drift and excludes time spent paused. */
export function createPresentationClock(now: () => number) {
  let accumulated = 0, started: number | null = now();
  return {
    get running() { return started !== null; },
    elapsed() { return accumulated + (started === null ? 0 : Math.max(0, now() - started)); },
    toggle() {
      if (started === null) started = now();
      else { accumulated += Math.max(0, now() - started); started = null; }
    },
    reset() { accumulated = 0; if (started !== null) started = now(); },
  };
}
