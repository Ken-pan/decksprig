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
// Persist widths at the default text size. Reserve 480px for the canvas,
// then grow the slide counter and the inspector's five resource categories.
export function displayedPanes(viewport: number, rem: number, left: number, right: number) {
  const room = viewport - 480 - 140 - 260;
  const growth = viewport > 1100 ? Math.max(0, Math.min(rem - 16, 16, room / 16.25)) : 0;
  const rail = Math.round(growth * 3.25), panel = Math.round(growth * 13);
  const available = growth ? viewport - 480 - rail - panel : 760;
  left = Math.min(left, available - 260);
  const rightMax = viewport <= 760 ? Math.max(1, Math.min(304, viewport - 24)) :
    viewport <= 1100 ? 320 : Math.min(440, available - left);
  right = Math.min(right, rightMax);
  return {
    left: left + rail, right: right + panel,
    leftMin: 140 + rail, rightMin: 260 + panel,
    leftMax: Math.min(320, available - right) + rail, rightMax: rightMax + panel,
    rail, panel
  };
}
export function fitScale(width: number, height: number, availableWidth: number, availableHeight: number) { return Math.max(.05, Math.min(availableWidth / width, availableHeight / height)); }
