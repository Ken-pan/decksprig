import test from 'node:test';import assert from 'node:assert/strict';
import {blankSlide,newDeck,validateDeck} from '../src/core/model';
import {copyDeck,reorderedSlides,fitScale,defaultPaneWidths,displayedPanes,clampPaneWidth} from '../src/core/workspace-view';
test('document copies preserve source, content and local font data while using a fresh identity',()=>{const source=newDeck('原稿',[blankSlide()]);source.revision=8;source.provenance={provider:'source',filename:'protected.pptx'};const copy=copyDeck(source);assert.notEqual(copy.id,source.id);assert.equal(copy.revision,0);assert.deepEqual(copy.slides,source.slides);assert.deepEqual(copy.provenance,source.provenance);validateDeck(copy);copy.slides[0].title='changed';assert.notEqual(copy.slides[0].title,source.slides[0].title);});
test('page drops move only the dragged page with explicit before/after placement',()=>{const ids=['a','b','c','d'];assert.deepEqual(reorderedSlides(ids,'a','c'),['b','a','c','d']);assert.deepEqual(reorderedSlides(ids,'a','c',true),['b','c','a','d']);assert.deepEqual(reorderedSlides(ids,'d','a'),['d','a','b','c']);assert.equal(reorderedSlides(ids,'a','a'),ids);assert.equal(reorderedSlides(ids,'unknown','a'),ids);assert.deepEqual(ids,['a','b','c','d']);});
test('fit scale is an actual document ratio and pane defaults leave more space on laptops',()=>{assert.equal(fitScale(1440,810,720,600),.5);assert.equal(fitScale(1440,810,1600,405),.5);assert.equal(defaultPaneWidths(1280).left+defaultPaneWidths(1280).right,440);assert.equal(clampPaneWidth('right',20),260);assert.equal(clampPaneWidth('left',500),320);});

test('large desktop pane defaults grow in 4px steps and leave the remaining width to the canvas',()=>{
  assert.deepEqual(defaultPaneWidths(1440),{left:196,right:280});
  assert.deepEqual(defaultPaneWidths(1728),{left:220,right:304});
  assert.deepEqual(defaultPaneWidths(1920),{left:236,right:320});
  assert.deepEqual(defaultPaneWidths(2560),defaultPaneWidths(1920));
});

test('enlarging editor text adds room without changing stored pane preferences',()=>{
  for (const [viewport,rem,left,right] of [
    [1440,16,196,280], [1440,20,209,332], [1440,24,222,384], [1440,32,248,488],
    [1728,32,272,512], [1920,32,288,528]
  ]) {
    const base=defaultPaneWidths(viewport);
    const panes=displayedPanes(viewport,rem,base.left,base.right);
    assert.deepEqual([panes.left,panes.right],[left,right]);
    assert.deepEqual([left-panes.rail,right-panes.panel],[base.left,base.right]);
    const next=displayedPanes(viewport,rem,left-panes.rail+8,right-panes.panel-20);
    assert.deepEqual([next.left,next.right],[left+8,right-20]);
  }
});
test('pane limits track both visible separators and leave the stage usable',()=>{
  for(const width of [1101,1200,1280,1440,1728,1920,2560]){
    for(const rem of [17,20,24,28,32]){
      for(const [left,right] of [[140,260],[140,440],[320,260],[320,440]]){
        const p=displayedPanes(width,rem,left,right);
        assert.ok(p.left>=p.leftMin&&p.left<=p.leftMax);
        assert.ok(p.right>=p.rightMin&&p.right<=p.rightMax);
        assert.ok(p.leftMax+p.right<=width-480);
        assert.ok(p.rightMax+p.left<=width-480);
      }
    }
  }
  assert.deepEqual(displayedPanes(1100,32,176,440),displayedPanes(1100,16,176,440));
});
