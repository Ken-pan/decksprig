/** Indexes refer to enabled rows only. -1 is the search field. */
export function commandDestination(key: string, index: number, length: number, more: boolean) {
  if (index === -1) {
    if (key === 'ArrowDown' && length) return 0;
    if (key === 'ArrowUp' && length) return length - 1;
    return;
  }
  if (key === 'Home') return 0;
  if (key === 'End') return length - 1;
  if (key === 'ArrowUp') return index - 1;
  if (key === 'ArrowDown') return index + 1 < length ? index + 1 : more ? 'more' : -1;
}
