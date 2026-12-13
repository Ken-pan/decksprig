import test from 'node:test';
import assert from 'node:assert/strict';
import {preparePopover, revealPopover} from '../src/components/ui/popover-layout';
import {floatingPlacement} from '../src/ui-viewport';
import {toolbarAnchor} from '../src/components/ui/toolbar-anchor';

function popup() {
  const attrs = new Set<string>();
  let open = false;
  const node = {
    inert: true,
    matches: (selector: string) => selector === ':popover-open' && open,
    toggleAttribute: (key: string, on: boolean) => on ? attrs.add(key) : attrs.delete(key),
    removeAttribute: (key: string) => attrs.delete(key),
  } as unknown as HTMLElement;
  return {node, attrs, toggle(value: boolean) { preparePopover(node, value); open = value; }};
}

test('native popovers only become visible after mounted content has been measured in the top layer', async () => {
  const {node, attrs, toggle} = popup();
  toggle(true);
  let placed = false;
  const ready = revealPopover(node, () => {
    assert.ok(node.matches(':popover-open'));
    assert.ok(attrs.has('data-positioning'));
    placed = true;
  });
  assert.equal(placed, false);
  assert.equal(await ready, true);
  assert.ok(placed);
  assert.equal(attrs.size, 0);
  assert.equal(node.inert, false);
});

test('closing during mount cancels pending positioning and focus, then permits a clean reopen', async () => {
  const {node, toggle} = popup();
  toggle(true);
  const ready = revealPopover(node, () => assert.fail('measured a closed popup'));
  toggle(false);
  assert.equal(await ready, false);
  assert.equal(node.inert, true);
  toggle(true);
  assert.equal(await revealPopover(node, () => {}), true);
});

test('the insert menu aligns to the outer dock, including after a footer row change', () => {
  for (const top of [833, 790]) {
    const frame = {left:429, right:927, top, bottom:top+54};
    const dock = {classList:{contains:()=>true}, getBoundingClientRect:()=>frame};
    const trigger = {getBoundingClientRect:()=>({left:880,right:920,top:top+7,bottom:top+47}),closest:()=>dock};
    const {bounds,align} = toolbarAnchor(trigger as unknown as HTMLElement);
    const menu = floatingPlacement(bounds,{width:232,height:235},{left:0,top:0,width:1440,height:900},{align});
    assert.equal(menu.left+232,frame.right);
    assert.equal(menu.top+235,frame.top-8);
  }
});

test('centering a tool popup respects the viewport and preserves its vertical gap', () => {
  const screen = {left:0,top:0,width:1440,height:900};
  for (const [x, expected] of [[644,528],[30,12],[1420,1196]]) {
    const menu = floatingPlacement({left:x-12,right:x+12,top:833,bottom:887},{width:232,height:370},screen,{align:'center'});
    assert.equal(menu.left,expected);
    assert.equal(menu.top+370,825);
  }
});
