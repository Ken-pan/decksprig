// Resize notifications follow the rendering cycle of the owning window.
// An observer in the presentation window can miss speaker-only resizes.
function createObserver(doc: Document) {
  const listeners = new Map<Element, (width: number) => void>();
  const Observer = doc.defaultView?.ResizeObserver ?? ResizeObserver;
  const observer = new Observer(entries => {
    for (const entry of entries) listeners.get(entry.target)?.(entry.contentRect.width);
  });
  return {listeners, observer};
}

const observers = new WeakMap<Document, ReturnType<typeof createObserver>>();

export function observeCanvasWidth(host: Element, update: (width: number) => void) {
  const doc = host.ownerDocument;
  let pool = observers.get(doc);
  if (!pool) {
    pool = createObserver(doc);
    observers.set(doc, pool);
  }
  const {listeners, observer} = pool;
  listeners.set(host, update);
  observer.observe(host);
  return () => {
    if (listeners.get(host) !== update) return;
    listeners.delete(host);
    observer.unobserve(host);
    if (!listeners.size) {
      observer.disconnect();
      observers.delete(doc);
    }
  };
}
