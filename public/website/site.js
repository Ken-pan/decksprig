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
  const figure = dialog.querySelector('.preview-figure');
  const image = dialog.querySelector('.preview-image');
  const caption = dialog.querySelector('.preview-caption');
  const choices = dialog.querySelector('.preview-choices');
  const previous = dialog.querySelector('.preview-previous');
  const next = dialog.querySelector('.preview-next');
  const position = dialog.querySelector('.preview-position');
  const openInEditor = dialog.querySelector('.preview-open');
  const download = dialog.querySelector('.preview-download');
  const retry = dialog.querySelector('.preview-retry');
  let trigger;
  let selection = 0;
  let revision = 0;

  async function select(index, reload = false) {
    const choice = choices.children[index];
    if (!choice) return;
    selection = index;
    previous.disabled = index === 0;
    next.disabled = index === choices.childElementCount - 1;
    position.textContent = index + 1 + ' / ' + choices.childElementCount;
    for (const option of choices.children) option.setAttribute('aria-pressed', String(option === choice));
    const request = ++revision;
    figure.dataset.state = 'loading';
    caption.textContent = '';
    const frame = new Image();
    const source = new URL(choice.dataset.source, document.baseURI);
    if (reload) source.searchParams.set('retry', String(request));
    frame.src = source.href;
    try {
      await frame.decode();
    } catch {
      if (request === revision && dialog.open) figure.dataset.state = 'error';
      return;
    }
    if (request !== revision || !dialog.open) return;
    image.src = frame.src;
    image.alt = title.textContent + ' · ' + choice.dataset.caption;
    caption.textContent = choice.dataset.caption;
    figure.dataset.state = 'ready';
  }

  for (const button of document.querySelectorAll('.template-cover')) {
    button.hidden = false;
    button.addEventListener('click', () => {
      const card = button.closest('.template-card');
      trigger = button;
      title.textContent = card.querySelector('h3').textContent;
      useCase.textContent = card.querySelector('.template-use-case').textContent;
      openInEditor.href = card.querySelector('.template-use').href;
      download.href = card.querySelector('.template-download').href;
      choices.replaceChildren(card.querySelector('template').content.cloneNode(true));
      dialog.showModal();
      select(0);
    });
  }

  function step(offset, control) {
    select(selection + offset);
    if (control.disabled) choices.children[selection].focus();
  }
  previous.addEventListener('click', () => step(-1, previous));
  next.addEventListener('click', () => step(1, next));
  retry.addEventListener('click', () => {
    choices.children[selection].focus();
    select(selection, true);
  });
  choices.addEventListener('click', event => {
    const choice = event.target.closest('.preview-choice');
    if (choice) select([...choices.children].indexOf(choice));
  });
  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const index = selection + (event.key === 'ArrowLeft' ? -1 : 1);
    event.preventDefault();
    if (!choices.children[index]) return;
    select(index);
    choices.children[index].focus();
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    revision += 1;
    trigger?.focus({ preventScroll: true });
  });
})();
