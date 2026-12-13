// The dock surrounds its buttons with padding. Leave the gap outside the
// entire dock, but keep each menu horizontally attached to its own tool.
export function toolbarAnchor(trigger: HTMLElement) {
  const bounds = trigger.getBoundingClientRect();
  const dock = trigger.closest('.canvas-insert-dock, [popover]');
  if (!dock?.classList.contains('canvas-insert-dock')) return {bounds};
  const frame = dock.getBoundingClientRect();
  if (trigger.closest('.insert-secondary')) return {bounds: frame, align: 'end' as const};
  return {
    bounds: new DOMRect(bounds.left, frame.top, bounds.width, frame.height),
    align: 'center' as const,
  };
}
