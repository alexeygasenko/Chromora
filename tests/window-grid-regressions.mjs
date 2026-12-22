import test from 'node:test';
import assert from 'node:assert/strict';
import {fitGridWindows, normalizeGridLayout, canOverlapWindows} from '../src/windowGrid.js';

const windows = [
  {key: 'windowMain', x: 1000, y: 0, width: 400, height: 300},
  {key: 'windowTemplates', x: 0, y: 0, width: 500, height: 600},
  {key: 'windowSettings', x: 500, y: 0, width: 500, height: 600},
  {key: 'windowFilter', x: 1000, y: 300, width: 400, height: 500}
];

export function assertFitted(rectangles, width, height, grid = true) {
  const entries = Object.entries(rectangles);
  const values = entries.map(([, rect]) => rect);
  for (const rect of values) {
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.width > 0 && rect.height > 0);
    assert.ok(rect.x + rect.width <= width + .01 && rect.y + rect.height <= height + .01, JSON.stringify(rect));
    if (grid) {for (const value of Object.values(rect)) {assert.equal(value % 50, 0);}}
  }
  for (let i = 0; i < values.length; i++) {
    for (let j = i + 1; j < values.length; j++) {
      if (canOverlapWindows(entries[i][0], entries[j][0])) {continue;}
      const a = values[i], b = values[j];
      assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y,
        `Overlapping windows: ${JSON.stringify([a, b])}`);
    }
  }
}

test('grid fits small viewports without changing preferred places and restores them exactly', () => {
  const snapshot = structuredClone(windows);
  for (const [width, height] of [[1400, 900], [800, 600], [375, 667], [320, 480], [100, 100], [30, 80]]) {
    const fitted = fitGridWindows(windows, width, height);
    assert.equal(Object.keys(fitted).length, 4);
    assertFitted(fitted, width, height, width >= 50 && height >= 50);
  }
  assert.deepEqual(windows, snapshot);
  assert.deepEqual(fitGridWindows(windows, 1600, 1000), Object.fromEntries(windows.map(({key, ...rect}) => [key, rect])));
});

test('packing resolves overlapping saved rectangles and respects collapsed height', () => {
  const items = windows.map(rect => ({...rect, x: 0, y: 0}));
  items[0].collapsed = true;
  const fitted = fitGridWindows(items, 1200, 900, 'windowMain');
  assertFitted(fitted, 1200, 900);
  assert.equal(fitted.windowMain.height, 50);
  assert.equal(fitted.windowMain.x, 0);
  assert.equal(fitted.windowMain.y, 0);
});

test('persisted grid ignores invalid rectangles and snaps legacy fractional coordinates', () => {
  const source = {enabled: 'true', windows: {
    windowMain: {x: 127.5, y: -50, width: 403, height: 201},
    windowTemplates: {x: 0, y: 0, width: NaN, height: 400},
    windowSettings: {x: 0, y: 0, width: -10, height: 400},
    unrelated: {x: 0, y: 0, width: 100, height: 100}
  }};
  assert.deepEqual(normalizeGridLayout(source), {enabled: true, windows: {
    windowMain: {x: 150, y: 0, width: 400, height: 200}
  }});
  assert.equal(source.windows.windowMain.x, 127.5);
});

test('Settings may overlap Templates and all Filter modes; Main keeps a usable footprint', () => {
  const items = ['windowMain', 'windowTemplates', 'windowSettings', 'windowFilter', 'windowFilterHorizontal', 'windowFilterFullscreen']
    .map(key => ({key, x: key === 'windowMain' ? 0 : 400, y: 0, width: 300, height: 300}));
  assert.equal(canOverlapWindows('windowTemplates', 'windowSettings'), true);
  assert.equal(canOverlapWindows('windowSettings', 'windowTemplates'), true);
  assert.equal(canOverlapWindows('windowSettings', 'windowFilter'), true);
  assert.equal(canOverlapWindows('windowSettings', 'windowFilterHorizontal'), true);
  assert.equal(canOverlapWindows('windowTemplates', 'windowFilter'), false);
  assert.equal(canOverlapWindows('windowMain', 'windowSettings'), false);
  const result = fitGridWindows(items, 1200, 900);
  assertFitted(result, 1200, 900);
  assert.deepEqual(result.windowTemplates, result.windowSettings);
  assert.deepEqual(result.windowFilter, result.windowFilterHorizontal);
  assert.deepEqual(result.windowFilterFullscreen, result.windowFilter);
  const small = fitGridWindows(items, 375, 667);
  assertFitted(small, 375, 667);
  assert.ok(small.windowMain.width >= 200 && small.windowMain.height >= 150);
});
