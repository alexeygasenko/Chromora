import {GRID_STEP, GRID_WINDOWS, fitGridWindows, normalizeGridLayout, snapGrid} from './windowGrid.js';

const layouts = new WeakMap();
const windowLayouts = new WeakMap();
export const layoutForWindow = element => windowLayouts.get(element);
export function getWindowLayout(manager) {
  if (!manager?.userSettings) {return null;}
  if (!layouts.has(manager)) {layouts.set(manager, new WindowLayout(manager));}
  return layouts.get(manager);
}

const MIN_SIZES = {
  windowMain: {width: 200, height: 150},
  windowTemplates: {width: 300, height: 200},
  windowSettings: {width: 250, height: 200},
  windowFilter: {width: 300, height: 200},
  windowFilterHorizontal: {width: 350, height: 200},
  windowFilterFullscreen: {width: 350, height: 250}
};

function keyForWindow(element, owner) {
  if (owner.windowStateKey !== 'windowFilter') {return owner.windowStateKey;}
  if (!element.classList.contains('bm-windowed')) {return 'windowFilterFullscreen';}
  return element.classList.contains('bm-filter-layout-horizontal') ? 'windowFilterHorizontal' : 'windowFilter';
}

/** One always-on 50 px grid coordinator per workspace.
 * Automatic fitting adapts to smaller browser windows without overwriting preferred geometry.
 */
class WindowLayout {
  constructor(manager) {
    this.manager = manager;
    manager.userSettings.gridLayout = normalizeGridLayout(manager.userSettings.gridLayout);
    this.windows = new Map();
    this.frame = null;
    this.gesture = null;
    this.onResize = () => this.schedule();
  }

  get enabled() {return true;}
  get preferences() {return this.manager.userSettings.gridLayout.windows;}

  save() {
    void Promise.resolve(this.manager.saveUserStorageNow?.()).catch(error => {
      console.error('Chromora: Could not save window layout.', error);
    });
  }

  register(element, owner) {
    const key = keyForWindow(element, owner);
    if (!GRID_WINDOWS.includes(key)) {return;}
    if (this.windows.get(key)?.element === element) {return;}
    const entry = {element, owner, key};
    this.windows.set(key, entry);
    windowLayouts.set(element, this);
    if (this.windows.size === 1) {
      window.addEventListener('resize', this.onResize);
      this.visibilityObserver = new MutationObserver(() => this.schedule());
      this.visibilityObserver.observe(document.body, {attributes: true, attributeFilter: ['class']});
    }
    const observer = new MutationObserver(() => {
      const nextKey = keyForWindow(element, owner);
      if (nextKey !== entry.key && GRID_WINDOWS.includes(nextKey)) {
        if (this.windows.get(entry.key) === entry) {this.windows.delete(entry.key);}
        entry.key = nextKey;
        this.windows.set(nextKey, entry);
        this.ensurePreference(entry);
      }
      this.schedule();
    });
    observer.observe(element, {attributes: true, attributeFilter: ['class']});
    const onPointer = event => this.pointerDown(event, entry);
    const onKey = event => this.keyDown(event, entry);
    element.addEventListener('pointerdown', onPointer, true);
    element.addEventListener('keydown', onKey, true);
    let grip = element.querySelector('.bm-resize-corner');
    if (!grip) {
      grip = document.createElement('div');
      grip.className = 'bm-grid-resize bm-resize-corner';
      grip.tabIndex = 0;
      grip.setAttribute('role', 'button');
      grip.setAttribute('aria-label', 'Resize window in 50 pixel steps with arrow keys');
      element.appendChild(grip);
    }
    owner.addWindowCleanup(element, () => {
      observer.disconnect();
      element.removeEventListener('pointerdown', onPointer, true);
      element.removeEventListener('keydown', onKey, true);
      if (this.gesture?.entry === entry) {this.endGesture(false);}
      if (this.windows.get(entry.key) === entry) {this.windows.delete(entry.key);}
      windowLayouts.delete(element);
      if (!this.windows.size) {
        window.removeEventListener('resize', this.onResize);
        this.visibilityObserver?.disconnect();
        document.documentElement.classList.remove('bm-layout-editing');
        cancelAnimationFrame(this.frame);
        this.frame = null;
      } else {this.schedule();}
    });
    this.ensurePreference(entry);
    this.render();
  }

  ensurePreference({element, key}) {
    if (this.preferences[key]) {return;}
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) {return;}
    const isFilterKey = key === 'windowFilter' || key === 'windowFilterHorizontal' || key === 'windowFilterFullscreen';
    const state = this.manager.userSettings[isFilterKey ? 'windowFilter' : key];
    const min = MIN_SIZES[key] ?? {width: 200, height: 150};

    let x = Number.isFinite(Number(state?.x)) ? Number(state.x) : rect.x;
    let y = Number.isFinite(Number(state?.y)) ? Number(state.y) : rect.y;
    let width = Number.isFinite(Number(state?.width)) ? Number(state.width) : rect.width;
    let height = state?.collapsed
      ? (Number.isFinite(Number(state?.height)) ? Number(state.height) : 300)
      : (Number.isFinite(Number(state?.height)) ? Number(state.height) : rect.height);

    if (key === 'windowFilterHorizontal') {
      const horiz = state?.layoutSizes?.horizontal;
      x = Number.isFinite(Number(horiz?.x)) ? Number(horiz.x) : Math.max(0, rect.x);
      y = Number.isFinite(Number(horiz?.y)) ? Number(horiz.y) : Math.max(0, rect.y);
      width = Number.isFinite(Number(horiz?.width))
        ? Number(horiz.width)
        : Math.min(800, Math.max(min.width, snapGrid(window.innerWidth - 100)));
      height = Number.isFinite(Number(horiz?.height)) ? Math.max(min.height, Number(horiz.height)) : 200;
    } else if (key === 'windowFilter') {
      const vert = state?.layoutSizes?.vertical;
      if (Number.isFinite(Number(vert?.x))) {x = Number(vert.x);}
      if (Number.isFinite(Number(vert?.y))) {y = Number(vert.y);}
      if (Number.isFinite(Number(vert?.width))) {width = Number(vert.width);}
      if (Number.isFinite(Number(vert?.height))) {height = Number(vert.height);}
      width = Math.max(350, width);
      height = Math.max(350, height);
    }

    this.preferences[key] = {
      x: Math.max(0, snapGrid(x)),
      y: Math.max(0, snapGrid(y)),
      width: Math.max(min.width, snapGrid(width)),
      height: Math.max(min.height, snapGrid(height))
    };
  }

  schedule() {
    if (this.frame != null) {return;}
    this.frame = requestAnimationFrame(() => {this.frame = null; this.render();});
  }

  render(priority) {
    if (document.body.classList.contains('bm-template-coordinate-mode')) {return;}
    const entries = [...this.windows.values()].filter(({element}) => element.isConnected
      && !element.classList.contains('bm-window-closing') && element.getBoundingClientRect().width);
    const preferred = entries.filter(entry => this.preferences[entry.key]).map(({key, element}) => ({key,
      ...this.preferences[key], ...(this.gesture?.entry.key === key ? this.gesture.preview : {}),
      collapsed: element.classList.contains('bm-window-collapsed')}));
    this.fitted = fitGridWindows(preferred, window.innerWidth, window.innerHeight,
      priority ?? this.manager.userSettings.gridLayout.priority);
    for (const {key, element} of entries) {
      const rect = this.fitted[key];
      if (!rect) {continue;}
      element.style.setProperty('--bm-grid-width', `${rect.width}px`);
      element.style.setProperty('--bm-grid-height', `${rect.height}px`);
      if (!element.classList.contains('bm-grid-window')) {element.classList.add('bm-grid-window');}
      for (const [name, value] of Object.entries({left: '0px', top: '0px', right: 'auto',
        width: `${rect.width}px`, height: `${rect.height}px`, 'min-width': '0px', 'min-height': '0px',
        'max-width': 'none', 'max-height': 'none', transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`})) {
        const cssPriority = ['width', 'height', 'min-width', 'min-height', 'max-width', 'max-height'].includes(name) ? 'important' : '';
        if (element.style.getPropertyValue(name) !== value || element.style.getPropertyPriority(name) !== cssPriority) {
          element.style.setProperty(name, value, cssPriority);
        }
      }
    }
  }

  target(event) {
    const resize = event.target.closest('.bm-resize-corner');
    const drag = event.target.closest('.bm-dragbar');
    if (!resize && (!drag || event.target.closest('button, a, input, select, textarea'))) {return null;}
    return resize ? 'resize' : 'move';
  }

  keyDown(event, entry) {
    const mode = this.target(event);
    if (!mode || (mode === 'move' && event.target !== entry.element.querySelector('.bm-dragbar'))) {return;}
    const directions = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
    if (!directions[event.key] && event.key !== 'Home') {return;}
    event.preventDefault(); event.stopImmediatePropagation();
    if (mode === 'resize' && entry.element.classList.contains('bm-window-collapsed')) {return;}
    const rect = entry.element.getBoundingClientRect();
    const min = MIN_SIZES[entry.key] ?? {width: 200, height: 150};
    const [dx, dy] = directions[event.key] ?? [0, 0];
    this.commit(entry, mode === 'resize'
      ? {width: Math.max(min.width, snapGrid(rect.width + dx * GRID_STEP)), height: Math.max(min.height, snapGrid(rect.height + dy * GRID_STEP))}
      : {x: event.key === 'Home' ? 0 : Math.max(0, snapGrid(rect.x + dx * GRID_STEP)),
        y: event.key === 'Home' ? 0 : Math.max(0, snapGrid(rect.y + dy * GRID_STEP))});
  }

  commit(entry, changes) {
    this.manager.userSettings.gridLayout.priority = entry.key;
    Object.assign(this.preferences[entry.key], changes);
    this.render(entry.key);
    // Only the window explicitly edited changes its saved preference. Neighbours
    // and any small-screen fitting remain temporary projections.
    const actual = this.fitted?.[entry.key];
    if (actual) {
      if (changes.x != null) {this.preferences[entry.key].x = actual.x;}
      if (changes.y != null) {this.preferences[entry.key].y = actual.y;}
      if (changes.width != null) {this.preferences[entry.key].width = actual.width;}
      if (changes.height != null) {this.preferences[entry.key].height = actual.height;}
    }
    this.save();
  }

  pointerDown(event, entry) {
    entry.owner?.bringWindowToFront?.(entry.element);
    const mode = this.target(event);
    if (!mode) {return;}
    event.stopImmediatePropagation();
    if (this.gesture || event.button !== 0
      || (mode === 'resize' && entry.element.classList.contains('bm-window-collapsed'))) {return;}
    event.preventDefault();
    const start = entry.element.getBoundingClientRect();
    const min = MIN_SIZES[entry.key] ?? {width: 200, height: 150};
    const gesture = this.gesture = {entry, mode, start, x: event.clientX, y: event.clientY,
      preview: {}, pointerID: event.pointerId, capture: event.target, previousSelect: document.body.style.userSelect};
    document.body.style.userSelect = 'none';
    document.documentElement.classList.add('bm-layout-editing');
    entry.element.classList.add('bm-window-interacting');
    const move = next => {
      if (next.pointerId !== gesture.pointerID) {return;}
      const dx = next.clientX - gesture.x, dy = next.clientY - gesture.y;
      gesture.preview = mode === 'resize'
        ? {width: Math.max(min.width, snapGrid(start.width + dx)), height: Math.max(min.height, snapGrid(start.height + dy))}
        : {x: Math.max(0, snapGrid(start.x + dx)), y: Math.max(0, snapGrid(start.y + dy))};
      this.render(entry.key);
    };
    const up = next => {if (next.pointerId === gesture.pointerID) {this.endGesture(next.type === 'pointerup');}};
    const blur = () => this.endGesture(false);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('blur', blur);
    gesture.capture.addEventListener('lostpointercapture', up);
    gesture.cleanup = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up); window.removeEventListener('blur', blur);
      gesture.capture.removeEventListener('lostpointercapture', up);
    };
    gesture.capture.setPointerCapture?.(gesture.pointerID);
  }

  endGesture(commit) {
    const gesture = this.gesture;
    if (!gesture) {return;}
    this.gesture = null;
    gesture.cleanup();
    if (gesture.capture.hasPointerCapture?.(gesture.pointerID)) {gesture.capture.releasePointerCapture(gesture.pointerID);}
    document.body.style.userSelect = gesture.previousSelect;
    document.documentElement.classList.remove('bm-layout-editing');
    gesture.entry.element.classList.remove('bm-window-interacting');
    if (commit && Object.keys(gesture.preview).length) {this.commit(gesture.entry, gesture.preview);}
    else {this.render();}
  }
}
