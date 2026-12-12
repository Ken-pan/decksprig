export {copyDeck} from './document-copy';
export function reorderedSlides(ids: string[], dragged: string, target: string, after = false): string[] {
  if (dragged === target || !ids.includes(dragged) || !ids.includes(target)) return ids;
  const next = ids.filter(id => id !== dragged), index = next.indexOf(target);
  next.splice(index + Number(after), 0, dragged); return next;
}
export function defaultPaneWidths(viewport: number) {
  if (viewport < 1400) return {left: 176, right: 264};
  // Between 1440 and 1920 share a sixth of the additional width across
  // both sidebars. Larger displays give all remaining space to the canvas.
  const extra = 4 * Math.min(10, Math.max(0, Math.round((viewport - 1440) / 48)));
  return {left: 196 + extra, right: 280 + extra};
}
export function clampPaneWidth(side: 'left' | 'right', value: number) { return Math.round(Math.max(side === 'left' ? 140 : 260, Math.min(side === 'left' ? 320 : 440, value))); }
export function fitScale(width: number, height: number, availableWidth: number, availableHeight: number) { return Math.max(.05, Math.min(availableWidth / width, availableHeight / height)); }
