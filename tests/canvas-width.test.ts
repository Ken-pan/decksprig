import { test } from 'node:test';
import assert from 'node:assert/strict';
import { observeCanvasWidth } from '../src/core/canvas-width';

function previewWindow() {
  const observers: Observer[] = [];
  class Observer {
    targets = new Set<Element>();
    disconnected = false;
    constructor(readonly send: (entries: {target:Element; contentRect:{width:number}}[]) => void) {
      observers.push(this);
    }
    observe(target: Element) { this.targets.add(target); }
    unobserve(target: Element) { this.targets.delete(target); }
    disconnect() { this.disconnected = true; }
    resize(width: number) {
      this.send([...this.targets].map(target => ({target, contentRect:{width}})));
    }
  }
  const ownerDocument = {defaultView:{ResizeObserver:Observer}};
  return {observers, host: () => ({ownerDocument}) as unknown as Element};
}

test('speaker previews resize together independently of the presentation window', () => {
  const audience = previewWindow(), speaker = previewWindow(), widths = [0,0,0];
  const close = observeCanvasWidth(audience.host(), width => widths[0] = width);
  const current = observeCanvasWidth(speaker.host(), width => widths[1] = width);
  const next = observeCanvasWidth(speaker.host(), width => widths[2] = width);
  assert.equal(speaker.observers.length,1);
  audience.observers[0].resize(1440);
  speaker.observers[0].resize(810);
  assert.deepEqual(widths,[1440,810,810]);
  next();
  speaker.observers[0].resize(576);
  assert.deepEqual(widths,[1440,576,810]);
  current();
  assert(speaker.observers[0].disconnected);
  assert(!audience.observers[0].disconnected);
  close();
  assert(audience.observers[0].disconnected);
});
