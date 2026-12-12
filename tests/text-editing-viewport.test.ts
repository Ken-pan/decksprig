import {test} from 'node:test';
import assert from 'node:assert/strict';
import {textEditingOffset} from '../src/text-editing-viewport';

test('editing recovers the lines visible in a centered or bottom-aligned clipped frame',()=>{
  assert.deepEqual(textEditingOffset(-243,0),{scroll:243,inset:0});
  assert.deepEqual(textEditingOffset(-121.5,0),{scroll:121.5,inset:0});
  assert.deepEqual(textEditingOffset(0,0),{scroll:0,inset:0});
});

test('expanded line clamps preserve the visible first line without accumulating offsets',()=>{
  assert.deepEqual(textEditingOffset(92.5,0),{scroll:0,inset:92.5});
  assert.deepEqual(textEditingOffset(46.25,8),{scroll:0,inset:46.25});
  assert.deepEqual(textEditingOffset(24,23.5),{scroll:0,inset:0});
});
