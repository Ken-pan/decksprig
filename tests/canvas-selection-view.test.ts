import {test} from 'node:test';
import assert from 'node:assert/strict';
import {selectionView,selectionZoomCenter} from '../src/canvas-selection-view';

test('desktop selection fitting preserves the center and reserves room for handles',()=>{
  assert.deepEqual(selectionView({x:800,y:500,w:200,h:100},900,600),{x:900,y:550,scale:3.7});
  const wide=selectionView({x:-100,y:40,w:1200,h:800},900,600)!;
  assert.equal(wide.x,500);assert.equal(wide.y,440);assert.equal(wide.scale,.55);
  assert(wide.scale*1200<=900-160+1e-8&&wide.scale*800<=600-160+1e-8);
});

test('selection navigation keeps existing zoom limits and rejects unavailable geometry',()=>{
  assert.equal(selectionView({x:0,y:0,w:1,h:1},900,600)!.scale,4);
  assert.equal(selectionView({x:0,y:0,w:20000,h:20000},900,600)!.scale,.1);
  for(const bounds of [{x:NaN,y:0,w:1,h:1},{x:0,y:Infinity,w:1,h:1},{x:0,y:0,w:0,h:1},{x:0,y:0,w:1,h:-1}])assert.equal(selectionView(bounds,900,600),null);
  assert.equal(selectionView({x:0,y:0,w:1,h:1},0,600),null);
});

const pageCenter={x:720,y:405};
const heading={x:90,y:138,w:830,h:116};
test('preset zoom retains the left title or right image with only the necessary pan',()=>{
  assert.deepEqual(selectionZoomCenter(heading,pageCenter,942,820,.62,1),{x:545,y:405});
  assert.deepEqual(selectionZoomCenter({x:1037,y:0,w:403,h:810},pageCenter,942,820,.62,1),{x:985,y:405});
});
test('centered and already panned selections do not cause an unsolicited jump',()=>{
  assert.deepEqual(selectionZoomCenter({x:382,y:475,w:265,h:122},pageCenter,942,820,.62,1),pageCenter);
  const pan={x:1300,y:530};
  assert.equal(selectionZoomCenter(heading,pan,942,820,.8,1.25),pan);
  assert.equal(selectionZoomCenter(heading,pageCenter,942,820,1.5,.8),pageCenter);
});
test('a zoomed selection wider than the viewport fills it while keeping the other axis visible',()=>{
  const c=selectionZoomCenter(heading,pageCenter,942,820,.62,2);
  assert.equal(c.x+942/4,heading.x+heading.w);
  assert.equal(c.y-820/4,heading.y-8);
});
