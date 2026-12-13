import assert from 'node:assert/strict';
import test from 'node:test';
import { commandDestination } from '../src/components/ui/command-navigation';

test('search keeps native caret controls and skips empty results', () => {
  for (const key of ['Home', 'End', 'ArrowLeft', 'ArrowRight']) assert.equal(commandDestination(key, -1, 4, false), undefined);
  for (const key of ['ArrowDown', 'ArrowUp']) assert.equal(commandDestination(key, -1, 0, false), undefined);
});

test('quick and full search navigate enabled rows and return to the input at either edge', () => {
  const move = (key: string, index: number) => commandDestination(key, index, 3, false);
  assert.equal(move('ArrowUp', -1), 2);
  assert.equal(move('ArrowDown', -1), 0);
  assert.equal(move('ArrowDown', 0), 1);
  assert.equal(move('ArrowUp', 0), -1);
  assert.equal(move('ArrowDown', 2), -1);
  assert.equal(move('End', 0), 2);
  assert.equal(move('Home', 2), 0);
  assert.equal(commandDestination('ArrowDown', 2, 3, true), 'more');
});
