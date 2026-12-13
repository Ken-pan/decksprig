import assert from 'node:assert/strict';
import test from 'node:test';
import {towardSubmenu} from '../src/components/ui/context-menu-aim';

for(const side of [1,-1]){
  const point=(x:number,y:number)=>({x:x*side,y});
  const start=point(324,494);
  const panel={left:side===1?550:-830,right:side===1?830:-550,top:472,bottom:734};
  const direction=side===1?'right':'left';
  test(`keeps the ${direction} submenu open across rows on the way to its last item`,()=>{
    let previous=start;
    // The direct path from Insert to Resource library crosses Fit to window.
    for(let step=1;step<=11;step++){
      const cursor=point(324+294*step/15,494+217*step/15);
      assert(towardSubmenu(start,previous,cursor,panel));
      previous=cursor;
    }
  });
  test(`leaves the ${direction} submenu immediately on reversal, vertical travel or missed corners`,()=>{
    const previous=point(378,535);
    for(const next of [point(361,522),point(378,552),point(398,548+46),point(450,437),point(574,709)]){
      assert(!towardSubmenu(start,previous,next,panel));
    }
    assert(towardSubmenu(start,previous,point(545,476),panel));
  });
  test(`supports a ${direction} submenu shifted up by the viewport edge`,()=>{
    const shifted={...panel,top:238,bottom:508};
    assert(towardSubmenu(start,start,point(412,417),shifted));
    assert(!towardSubmenu(start,start,point(412,539),shifted));
  });
}
