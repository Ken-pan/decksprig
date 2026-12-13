import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findTokens, tokenGroups } from '../src/components/gallery/tokens';

test('gallery references each token once and the shared cascade declares every token', () => {
  const cascade = readFileSync(new URL('../src/ui-styles.ts', import.meta.url), 'utf8');
  const sheets = [...cascade.matchAll(/import '(.+\.css)'/g)].map(match => match[1]);
  sheets.push('./shared/broadser-tokens.css');
  const css = sheets.map(sheet => readFileSync(new URL('../src/' + sheet, import.meta.url), 'utf8')).join('\n');
  const names = tokenGroups.flatMap(group => [...group.names]);
  assert.equal(names.length, new Set(names).size);
  for (const name of names) assert.match(css, new RegExp('--' + name + '\\s*:'), name);
});

test('token search accepts pasted references, partial words and group filters', () => {
  const names = (text: string, category = '') => findTokens(text, category).flatMap(group => group.names);
  assert.deepEqual(names('var(--dialog-gutter)'), ['dialog-gutter']);
  assert.deepEqual(names('TEXT disabled'), ['text-disabled']);
  assert.deepEqual(names('surface', 'Corners'), []);
  assert.deepEqual(names('  ', 'Elevation'), ['shadow-floating', 'shadow-popover', 'shadow-modal']);
  assert.deepEqual(names('motion exit'), ['ui-motion-exit']);
});
