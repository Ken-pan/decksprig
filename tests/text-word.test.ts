import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wordAtPointer} from '../src/core/text-word';

test('word entry checks both sides of the nearest caret, including a line break and text run boundaries',()=>{
  const text='Hello, world\n设计';
  for (const [offset,hit,expected] of [[5,4,'Hello'],[5,5,','],[7,7,'world'],[12,11,'world'],[13,13,'设计'],[15,14,'设计']] as const) {
    const {start,end}=wordAtPointer(text,offset,r=>r.start<=hit&&r.end>hit);
    assert.equal(text.slice(start,end),expected);
  }
});
test('whitespace, padding and an empty paragraph keep a caret',()=>{
  assert.deepEqual(wordAtPointer('Text ',4,()=>false),{start:4,end:4});
  assert.deepEqual(wordAtPointer('  ',1,()=>true),{start:1,end:1});
  assert.deepEqual(wordAtPointer('',0,()=>false),{start:0,end:0});
});
test('entry never cuts a flag, emoji sequence or a diacritic in two',()=>{
  for(const symbol of ['👩🏾‍💻','🇨🇳','é']){
    const text=' '+symbol+' ';
    for(let i=1;i<=symbol.length;i++){
      assert.deepEqual(wordAtPointer(text,i,()=>true),{start:1,end:1+symbol.length});
      assert.equal(wordAtPointer(text,i,()=>false).start,i===1?1:1+symbol.length);
    }
  }
});
