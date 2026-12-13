/** Classic scrollbars consume part of the trailing gutter. Overlay scrollbars
 * consume none. Measure each scrollport independently, including split panes. */
export function alignDialogGutter(node: HTMLElement) {
  const style = getComputedStyle(node);
  const border = parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
  const track = Math.max(0, node.offsetWidth - node.clientWidth - border) + 'px';
  if (node.style.getPropertyValue('--dialog-track') !== track) {
    node.style.setProperty('--dialog-track', track);
  }
}

export function dialogPane(node: HTMLElement) {
  let frame = 0;
  const resize = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => alignDialogGutter(node));
  });
  resize.observe(node);
  return { destroy() { resize.disconnect(); cancelAnimationFrame(frame); } };
}

/** Leave room for inset actions even when a message or the buttons wrap. */
export function insetFooter(node: HTMLElement, inset: boolean) {
  const body = inset && node.closest<HTMLElement>('.modal-body');
  if (!body) return;
  const resize = new ResizeObserver(() => {
    body.style.setProperty('--dialog-inset-height', node.offsetHeight + 'px');
  });
  resize.observe(node);
  return { destroy() {
    resize.disconnect();
    body.style.removeProperty('--dialog-inset-height');
  } };
}

/** Reveal the label and help with a focused input if they fit in its own scrollport. */
export function revealDialogControl(active: HTMLElement, body: HTMLElement) {
  const field = active.closest<HTMLElement>('.ui-field');
  let target = active;
  if (field) {
    let port = field.parentElement;
    while (port && port !== body && !/^(auto|scroll)$/.test(getComputedStyle(port).overflowY)) {
      port = port.parentElement;
    }
    if (port && field.offsetHeight <= port.clientHeight) target = field;
  }
  target.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'instant'});
}
