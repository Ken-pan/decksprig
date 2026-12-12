import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sorterAnchor,sorterColumns,sorterRows,sorterWindow} from '../src/core/sorter-layout';
import {libraryNavigationIndex} from '../src/core/library-navigation';

test('Page Down advances by whole visible rows, not by the height of the entire grid',()=>{
  const rows=sorterRows(615-32,164);
  assert.equal(rows,3);
  assert.equal(libraryNavigationIndex('PageDown',0,500,5,rows),15);
  assert.equal(libraryNavigationIndex('PageUp',499,500,5,rows),484);
  assert.equal(sorterRows(90,278),1);
});
test('a resize keeps the chosen cell size, within usable bounds',()=>{
  assert.deepEqual(sorterColumns(1208),{count:5,maximum:8});
  for(const width of [100,588,768,1208]){
    const {maximum}=sorterColumns(width);
    for(let i=1;i<=maximum;i++)assert.equal(sorterColumns(width,(width+8)/i-8).count,i);
  }
  assert.equal(sorterColumns(1150,300).count,4);
  assert.equal(sorterColumns(50).count,1);
});
test('windowed rows cover partial lines and keep the remote keyboard and drag targets mounted',()=>{
  const list=sorterWindow(500,5,164,580,2000,[499,13,-1,550]);
  assert.deepEqual(list.slice(0,3),[0,13,50]);
  assert.equal(list.at(-1),499);
  for(let i=55;i<75;i++)assert.ok(list.includes(i));
  assert.ok(list.length<45);
  assert.equal(sorterWindow(1,5,164,500,5000,[]).length,1);
  assert.deepEqual(sorterWindow(0,6,200,620,0,[]),[]);
  assert.equal(sorterWindow(61,4,125,400,2000,[59]).at(-1),60);
});
test('a zoom keeps the last slide, or a scrolled location if the selection is elsewhere',()=>{
  assert.equal(sorterAnchor(500,499,5,163.859,583,17383),499);
  assert.equal(sorterAnchor(500,20,5,163.859,583,17383),485);
  assert.equal(sorterAnchor(500,0,5,163.859,583,0),0);
  assert.equal(sorterAnchor(0,-1,3,230,315,0),-1);
});
