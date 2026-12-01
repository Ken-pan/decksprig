/* The homepage never reads the editor's preferences or document library. */
(() => {
  const root = document.documentElement;
  const header = document.querySelector('.nav');
  const hero = document.querySelector('.hero');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const editorSlot = document.querySelector('.nav-editor-slot');
  const heroAction = hero.querySelector('.button.primary');
  let editorVisible = false;
  let framePending = false;

  function updateHeader() {
    framePending = false;
    const headerBottom = header.getBoundingClientRect().bottom;
    const onHero = hero.getBoundingClientRect().bottom > headerBottom;
    if (onHero) header.dataset.tone = 'hero';
    else delete header.dataset.tone;
    themeColor.content = getComputedStyle(header).getPropertyValue('--page').trim();
    const gap = heroAction.getBoundingClientRect().bottom - headerBottom;
    const visible = editorVisible ? gap < 24 : gap <= 0;
    if (visible === editorVisible) return;

    if (!visible && editorSlot.contains(document.activeElement)) heroAction.focus({ preventScroll: true });
    editorVisible = visible;
    root.classList.toggle('nav-cta-visible', visible);
    editorSlot.inert = !visible;
    editorSlot.setAttribute('aria-hidden', String(!visible));
  }

  function scheduleHeader() {
    if (framePending) return;
    framePending = true;
    requestAnimationFrame(updateHeader);
  }

  updateHeader();
  addEventListener('scroll', scheduleHeader, { passive: true });
  addEventListener('resize', scheduleHeader);
  addEventListener('decksprigappearancechange', scheduleHeader);
  document.fonts.ready.then(scheduleHeader);

  const dialog = document.querySelector('.template-preview');
  if (typeof dialog.showModal !== 'function') return;

  const title = dialog.querySelector('h2');
  const useCase = dialog.querySelector('.preview-type');
  const image = dialog.querySelector('.preview-image');
  const caption = dialog.querySelector('.preview-caption');
  const choices = dialog.querySelector('.preview-choices');
  const openInEditor = dialog.querySelector('.preview-open');
  let trigger;

  function select(choice) {
    for (const option of choices.children) option.setAttribute('aria-pressed', String(option === choice));
    image.src = choice.dataset.source;
    image.alt = title.textContent + ' · ' + choice.dataset.caption;
    caption.textContent = choice.dataset.caption;
  }

  for (const button of document.querySelectorAll('.template-cover')) {
    button.hidden = false;
    button.addEventListener('click', () => {
      const card = button.closest('.template-card');
      trigger = button;
      title.textContent = card.querySelector('h3').textContent;
      useCase.textContent = card.querySelector('.template-use-case').textContent;
      openInEditor.href = card.querySelector('.template-use').href;
      choices.replaceChildren(card.querySelector('template').content.cloneNode(true));
      select(choices.firstElementChild);
      dialog.showModal();
    });
  }

  choices.addEventListener('click', event => {
    const choice = event.target.closest('.preview-choice');
    if (choice) select(choice);
  });
  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const current = choices.querySelector('[aria-pressed="true"]');
    const next = event.key === 'ArrowLeft' ? current.previousElementSibling : current.nextElementSibling;
    event.preventDefault();
    if (!next) return;
    select(next);
    next.focus();
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    trigger?.focus({ preventScroll: true });
  });
})();
