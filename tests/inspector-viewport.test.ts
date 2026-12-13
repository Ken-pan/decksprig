import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectorShift} from '../src/inspector-viewport';

test('opening properties moves only the overhanging part of a section into view',()=>{
  assert.equal(inspectorShift(544,712,120,812),0);
  assert.equal(inspectorShift(120,812,120,812),0);
  assert.equal(inspectorShift(724,936,120,812),124);
  assert.equal(inspectorShift(724,936.25,120,812),125);
});

test('a section taller than the usable height starts below the sticky object name',()=>{
  assert.equal(inspectorShift(476,1092,120,512),356);
  assert.equal(inspectorShift(120,1092,120,512),0);
  assert.equal(inspectorShift(476.5,1092,120,512),356);
});

test('backward keyboard navigation clears the sticky heading',()=>{
  assert.equal(inspectorShift(90.5,117,120,812),-30);
  assert.equal(inspectorShift(119,154,120,812),-1);
});

test('hidden or collapsed properties do not move the viewport',()=>{
  assert.equal(inspectorShift(100,180,120,120),0);
  assert.equal(inspectorShift(100,180,126,120),0);
  assert.equal(inspectorShift(0,0,120,812),0);
});
