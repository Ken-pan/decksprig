type Choice = {value: string; disabled?: boolean};

export function choiceTabStop(options: readonly Choice[], value: string) {
  return options.find(option => option.value === value && !option.disabled)?.value
    ?? options.find(option => !option.disabled)?.value;
}

export function navigateChoice(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const {key} = event;
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key)) return;

  const current = event.currentTarget as HTMLButtonElement;
  const choices = [...(current.parentElement?.querySelectorAll<HTMLButtonElement>(':scope > button:enabled') ?? [])];
  const index = choices.indexOf(current);
  if (index < 0) return;
  const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
  const next = choices[key === 'Home' ? 0 : key === 'End' ? choices.length - 1 : (index + step + choices.length) % choices.length];
  event.preventDefault();
  event.stopPropagation();
  next.focus();
  if (next.getAttribute('aria-checked') !== 'true') next.click();
}
