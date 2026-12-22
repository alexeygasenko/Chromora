import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
import Overlay from '../src/Overlay.js';
import {waitForDOMReady} from '../src/utils.js';

const mainSource = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const apiSource = fs.readFileSync(new URL('../src/apiManager.js', import.meta.url), 'utf8')
  .replace(/^import .*;\r?\n/gm, '')
  .replace('export default class ApiManager', 'globalThis.ApiManager = class ApiManager');
const hookSource = mainSource.slice(
  mainSource.indexOf("  if (window['__blueMarblePageHookInstalled']"),
  mainSource.indexOf('  /** Bridges a trusted drag')
) + mainSource.slice(
  mainSource.indexOf('  // Spys on "spontaneous"'),
  mainSource.indexOf('\n}, {')
);

test('fetch hook re-wraps when another userscript overwrites window.fetch after startup', async () => {
  const intervals = new Map();
  const timeouts = new Map();
  let intervalId = 0;
  let timeoutId = 0;
  const calls = [];
  const messages = [];
  const loadListeners = [];

  const original = new Response(JSON.stringify({id: 7, name: 'PixelArtist'}), {
    headers: {'content-type': 'application/json'}
  });
  const baseFetch = async (...args) => {
    calls.push(['base', args[0]]);
    return original;
  };
  const win = {
    location: {origin: 'https://wplace.live', href: 'https://wplace.live/'},
    fetch: baseFetch,
    addEventListener(type, fn) {if (type === 'load') loadListeners.push(fn);},
    removeEventListener() {},
    dispatchEvent() {},
    postMessage(data, targetOrigin) {messages.push({data, targetOrigin});}
  };
  const context = vm.createContext({
    window: win, Request, Response, Headers, Blob, URL, URLSearchParams, AbortController, DOMException, Event,
    crypto: globalThis.crypto,
    document: {currentScript: null, readyState: 'interactive', querySelectorAll: () => [], querySelector: () => null},
    console: {log() {}, warn() {}, error() {}},
    requestAnimationFrame: fn => fn(),
    setInterval(fn, ms) {intervals.set(++intervalId, {fn, ms}); return intervalId;},
    clearInterval(id) {intervals.delete(id);},
    setTimeout(fn, ms) {timeouts.set(++timeoutId, {fn, ms}); return timeoutId;},
    clearTimeout(id) {timeouts.delete(id);},
    sessionStorage: {setItem() {}}
  });

  vm.runInContext(`(() => {${hookSource}})()`, context);
  assert.equal(intervals.size, 1, 'watchdog interval should be registered');

  // Simulate a second Wplace userscript replacing window.fetch after Chromora initialized.
  const otherScriptFetch = async function(...args) {
    calls.push(['other-script', args[0]]);
    return baseFetch(...args);
  };
  win.fetch = otherScriptFetch;

  // Trigger one watchdog tick — Chromora should chain over otherScriptFetch.
  for (const {fn} of intervals.values()) {fn();}
  assert.notEqual(win.fetch, otherScriptFetch, 'Chromora must re-wrap window.fetch over the other userscript');

  await win.fetch('https://backend.wplace.live/me');
  await new Promise(resolve => setImmediate(resolve));

  assert.deepEqual(calls, [
    ['other-script', 'https://backend.wplace.live/me'],
    ['base', 'https://backend.wplace.live/me']
  ]);
  assert.ok(messages.some(m => m.data?.endpoint === 'https://backend.wplace.live/me'), 'Chromora must still observe /me through chained fetch');

  // After window load + mercy period, the watchdog interval clears itself cleanly.
  loadListeners.forEach(fn => fn());
  for (const {fn} of timeouts.values()) {fn();}
  assert.equal(intervals.size, 0, 'watchdog interval should stop after mercy period');
});

test('waitForDOMReady waits for DOMContentLoaded when loading and resolves immediately when ready', async () => {
  const prevDoc = globalThis.document;
  try {
    let listener = null;
    globalThis.document = {
      readyState: 'loading',
      body: null,
      addEventListener(type, fn) {if (type === 'DOMContentLoaded') listener = fn;}
    };
    let resolved = false;
    const p = waitForDOMReady().then(() => {resolved = true;});
    await Promise.resolve();
    assert.equal(resolved, false);
    assert.equal(typeof listener, 'function');
    globalThis.document.readyState = 'interactive';
    globalThis.document.body = {};
    listener();
    await p;
    assert.equal(resolved, true);

    // Already ready path resolves immediately.
    globalThis.document = {readyState: 'complete', body: {}, addEventListener() {throw new Error('should not register');}};
    await waitForDOMReady();
  } finally {
    globalThis.document = prevDoc;
  }
});

test('ApiManager pixel display coords recover cleanly when Wplace remounts its popup', async () => {
  function makeEl(tag, text = '') {
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      style: '',
      textContent: text,
      children: [],
      parentNode: null,
      isConnected: true,
      appendChild(child) {child.parentNode = this; this.children.push(child); return child;},
      replaceChildren(...nodes) {
        this.children.forEach(c => {c.parentNode = null;});
        this.children = [];
        nodes.forEach(n => this.appendChild(n));
      },
      remove() {
        if (this.parentNode) {
          this.parentNode.children = this.parentNode.children.filter(c => c !== this);
          this.parentNode = null;
        }
        this.isConnected = false;
      },
      insertAdjacentElement(_pos, node) {
        if (this.parentNode) {this.parentNode.appendChild(node);}
        return node;
      },
      closest() {return null;},
      querySelector(sel) {
        if (sel === '#bm-display-coords') {return this.children.find(c => c.id === 'bm-display-coords') ?? null;}
        return null;
      }
    };
    return el;
  }

  let currentPopupRoot = null;
  let currentLabelSpan = null;
  let mountedCoordsEl = null;

  function mountPopup(labelText) {
    currentPopupRoot = makeEl('div');
    const row = makeEl('div');
    const mid = makeEl('div');
    const inner = makeEl('div');
    currentLabelSpan = makeEl('span', labelText);
    inner.appendChild(currentLabelSpan);
    mid.appendChild(inner);
    row.appendChild(mid);
    currentPopupRoot.appendChild(row);
  }

  mountPopup('Pixel: 100, 200');

  let messageHandler = null;
  const win = {
    location: {origin: 'https://wplace.live', href: 'https://wplace.live/'},
    addEventListener(type, fn) {if (type === 'message') messageHandler = fn;},
    removeEventListener() {}
  };
  const doc = {
    defaultView: win,
    querySelectorAll: sel => sel === 'span' ? [currentLabelSpan] : [],
    querySelector: sel => sel === '#bm-display-coords' ? mountedCoordsEl : null,
    createElement: tag => {
      const el = makeEl(tag);
      const origInsert = el.appendChild.bind(el);
      el.appendChild = child => origInsert(child);
      return el;
    }
  };
  const context = vm.createContext({
    window: win, document: doc, URL, URLSearchParams, console: {log() {}, warn() {}, error() {}},
    consoleError() {}, localizeNumber: v => String(v),
    serverTPtoDisplayTP: () => ['100', '200']
  });
  vm.runInContext(apiSource, context);
  const api = new context.ApiManager({tileSize: 1000});
  api.spontaneousResponseListener({updateInnerHTML() {}, handleDisplayError() {}});

  // First pixel click mounts #bm-display-coords
  await messageHandler({
    source: win, origin: win.location.origin,
    data: {source: 'blue-marble', endpoint: 'https://backend.wplace.live/s0/pixel/10/20?x=30&y=40', requestSequence: 1, jsonData: {}}
  });
  mountedCoordsEl = currentPopupRoot.querySelector('#bm-display-coords');
  assert.ok(mountedCoordsEl, 'display coords element should be inserted');
  assert.equal(mountedCoordsEl.children.length, 2, 'should group Tile and Pixel coordinates');
  assert.equal(mountedCoordsEl.children[0].children[0].textContent, 'Tl X: 10');
  assert.equal(mountedCoordsEl.children[1].children[1].textContent, 'Px Y: 40');

  // Simulate Wplace tearing down & remounting a fresh popup while old element is detached
  mountedCoordsEl.isConnected = false;
  mountPopup('Pixel: 100, 200');

  await messageHandler({
    source: win, origin: win.location.origin,
    data: {source: 'blue-marble', endpoint: 'https://backend.wplace.live/s0/pixel/55/66?x=77&y=88', requestSequence: 2, jsonData: {}}
  });
  const remounted = currentPopupRoot.querySelector('#bm-display-coords');
  assert.ok(remounted && remounted.isConnected, 'display coords should recreate cleanly in the new popup');
  assert.equal(remounted.children[0].children[0].textContent, 'Tl X: 55');
  assert.equal(remounted.children[1].children[1].textContent, 'Px Y: 88');
});

test('Overlay.bringWindowToFront orders windows cleanly, avoids NaN, and stays strictly below 9010', () => {
  const prevDoc = globalThis.document;
  try {
    const makeWin = (id, depth) => ({
      id,
      isConnected: true,
      dataset: depth == null ? {} : {drawDepth: String(depth)},
      style: {zIndex: ''},
      classList: {contains: () => false}
    });
    const w1 = makeWin('bm-window-main', 'not-a-number');
    const w2 = makeWin('bm-window-settings', 0);
    const w3 = makeWin('bm-window-filter', 1);
    const picker = makeWin('bm-window-template-coordinates', 0);
    const all = [w1, w2, w3];

    globalThis.document = {
      querySelectorAll: () => all
    };

    const overlay = new Overlay('Chromora', '1.5.1');
    const d1 = overlay.bringWindowToFront(w1);
    assert.equal(Number.isNaN(d1), false);
    assert.equal(w1.style.zIndex, '9002');
    assert.ok(Number(w1.style.zIndex) > Number(w3.style.zIndex));
    assert.ok(Number(w1.style.zIndex) < 9010);

    // Bringing w2 to front puts it above w1 without exceeding the 9008 cap.
    overlay.bringWindowToFront(w2);
    assert.equal(w2.style.zIndex, '9002');
    assert.equal(w1.style.zIndex, '9001');
    assert.equal(w3.style.zIndex, '9000');

    // Coordinate picker keeps its dedicated CSS layer and is untouched.
    assert.equal(overlay.bringWindowToFront(picker), 0);
    assert.equal(picker.style.zIndex, '');
  } finally {
    globalThis.document = prevDoc;
  }
});
