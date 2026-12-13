/* Keep the equivalent section when changing website language. */
(() => {
  const locale = document.querySelector('[data-site-locale]');
  function syncLocale() {
    if (!locale) return;
    const target = new URL(locale.href);
    target.hash = '';
    if (location.hash) {
      try {
        if (document.getElementById(decodeURIComponent(location.hash.slice(1)))) target.hash = location.hash;
      } catch {}
    }
    locale.href = target.href;
  }
  syncLocale();
  addEventListener('hashchange', syncLocale);
  locale?.addEventListener('click', syncLocale);

  const header = document.querySelector('.site-reading-header');
  if (header) {
    new ResizeObserver(() => {
      document.documentElement.style.setProperty('--reading-header-height', header.offsetHeight + 'px');
    }).observe(header);
  }
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const link = event.target.closest('.guide-outline a[href^="#"], .guide-layout aside a[href^="#"]');
    if (!link) return;
    const section = document.getElementById(link.hash.slice(1));
    const title = section?.querySelector('h2');
    if (!title) return;
    event.preventDefault();
    if (link.hash !== location.hash) history.pushState(null, '', link.hash);
    section.scrollIntoView({block:'start'});
    title.tabIndex = -1;
    title.focus({preventScroll:true});
    syncLocale();
  });
})();
