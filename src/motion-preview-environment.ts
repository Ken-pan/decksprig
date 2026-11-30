import { reducedUI } from './ui-motion';

export function watchMotionPreview(update: (visible: boolean, reduced: boolean) => void) {
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const sync = () => update(document.visibilityState !== 'hidden', reducedUI());
  const observer = new MutationObserver(sync);
  observer.observe(document.documentElement, {attributes:true, attributeFilter:['data-ui-motion']});
  preference.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  sync();
  return () => {
    observer.disconnect();
    preference.removeEventListener('change',sync);
    document.removeEventListener('visibilitychange',sync);
  };
}
