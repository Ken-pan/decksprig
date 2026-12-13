import {tick} from 'svelte';

// beforetoggle runs in the owner's layout, before the browser moves a
// popover to the top layer. Never force display there to measure content.
export function preparePopover(node: HTMLElement, open: boolean) {
  node.inert = !open;
  node.toggleAttribute('data-positioning', open);
}

// A native toggle (or a completed showPopover call) and a Svelte flush
// give us the real, mounted content in viewport coordinates. Do not show
// or focus a popup that closed while its controls were mounting.
export async function revealPopover(node: HTMLElement, position: () => void) {
  await tick();
  if (!node.matches(':popover-open')) return false;
  position();
  node.removeAttribute('data-positioning');
  return true;
}

// A dock can wrap or a pane can resize after the viewport resize event,
// moving the anchor without changing its own dimensions. Observe its layout
// chain only while the popover is open. Coalesce scroll and resize work.
export function watchPopover(node: HTMLElement, anchor: HTMLElement | null | undefined, position: () => void, dismissWhenClipped = true) {
  let frame = 0;
  function schedule(event?: Event) {
    if (frame || (event?.target instanceof Node && node.contains(event.target))) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      position();
    });
  }
  const observer = new ResizeObserver(() => schedule());
  observer.observe(node);
  for (let parent = anchor; parent; parent = parent.parentElement) observer.observe(parent);
  // Top-layer content escapes the inspector's scroll clip. A menu whose
  // trigger has scrolled away must not float over unrelated controls.
  const visibility = anchor && dismissWhenClipped ? new IntersectionObserver(([entry]) => {
    if (entry && !entry.isIntersecting && node.matches(':popover-open')) node.hidePopover();
  }) : null;
  if (anchor) visibility?.observe(anchor);
  const controller = new AbortController();
  for (const target of [window, window.visualViewport]) {
    target?.addEventListener('resize', schedule, {signal: controller.signal});
    target?.addEventListener('scroll', schedule, {capture: true, signal: controller.signal});
  }
  return () => {
    observer.disconnect();
    visibility?.disconnect();
    controller.abort();
    cancelAnimationFrame(frame);
  };
}
