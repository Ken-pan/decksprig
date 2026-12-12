/** Canonical document hex, accepting pasted values with or without #. */
export function propertyColor(raw: string): string | undefined {
  if (raw.trim().toLowerCase() === 'transparent') return 'transparent';
  let hex = raw.trim().replace(/^#/, '').toLowerCase();
  if (!/^(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/.test(hex)) return;
  if (hex.length <= 4) hex = hex.split('').map(c => c + c).join('');
  return '#' + hex;
}

/** Native color pickers edit RGB only; keep the authored alpha channel. */
export function pickedPropertyColor(rgb: string, current: string, mixed = false): string {
  const color = propertyColor(current);
  return rgb.toLowerCase() + (!mixed && color?.length === 9 ? color.slice(7) : '');
}

export function nativePropertyColor(value: string): string {
  const color = propertyColor(value);
  return color && color !== 'transparent' ? color.slice(0, 7) : '#ffffff';
}

// Display a bounded sample, keeping the transparency grid visible under alpha.
export function mixedColorPaint(samples:string[] = []) {
  const colors = new Set<string>();
  for (const sample of samples) {
    const color = propertyColor(sample);
    if (color) colors.add(color);
    if (colors.size === 4) break;
  }
  if (colors.size < 2) return 'linear-gradient(135deg,var(--text-secondary) 50%,var(--surface-chrome) 50%)';
  const stops = [...colors].map((color,i) => `${color} ${i*100/colors.size}% ${(i+1)*100/colors.size}%`);
  return `linear-gradient(90deg,${stops.join(',')})`;
}
