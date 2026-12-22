import {GRID_STEP, GRID_WINDOWS, canOverlapWindows, fitGridWindows, normalizeGridLayout, snapGrid} from './windowGrid.js';

const layouts = new WeakMap();
const windowLayouts = new WeakMap();
export const layoutForWindow = element => windowLayouts.get(element);
export function getWindowLayout(manager) {
  if (!manager?.userSettings) {return null;}
  if (!layouts.has(manager)) {layouts.set(manager, new WindowLayout(manager));}
  return layouts.get(manager);
}

/** One coordinator per workspace; automatic fitting must never save user geometry. */
class WindowLayout {
  constructor(manager) {
    this.manager = manager;
    manager.userSettings.gridLayout = normalizeGridLayout(manager.userSettings.gridLayout);
    this.windows = new Map();
    this.editing = false;
    this.frame = null;
    this.onResize = () => this.schedule();
    this.onEscape = event => {if (event.key === 'Escape' && this.editing) {this.setEditing(false);}};
  }

  get enabled() {return this.manager.userSettings.gridLayout.enabled;}
  get preferences() {return this.manager.userSettings.gridLayout.windows;}

  save() {
    void Promise.resolve(this.manager.saveUserStorageNow?.()).catch(error => {
      console.error('Chromora: Could not save window layout.', error);
      if (this.toolbar) {this.toolbar.querySelector('[role="status"]').textContent = 'Could not save layout. Try again.';}
    });
  }

  register(element, owner) {
    const key = owner.windowStateKey === 'windowFilter' && !element.classList.contains('bm-windowed')
      ? 'windowFilterFullscreen' : owner.windowStateKey;
    if (!GRID_WINDOWS.includes(key)) {return;}
    if (this.windows.get(key)?.element === element) {return;}
    const entry = {element, owner, key};
    this.windows.set(key, entry);
    windowLayouts.set(element, this);
    if (this.windows.size === 1) {
      window.addEventListener('resize', this.onResize);
      document.addEventListener('keydown', this.onEscape);
      this.visibilityObserver = new MutationObserver(() => this.schedule());
      this.visibilityObserver.observe(document.body, {attributes: true, attributeFilter: ['class']});
    }
    const observer = new MutationObserver(() => this.schedule());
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
      if (this.windows.get(key) === entry) {this.windows.delete(key);}
      windowLayouts.delete(element);
      if (!this.windows.size) {
        window.removeEventListener('resize', this.onResize);
        document.removeEventListener('keydown', this.onEscape);
        this.visibilityObserver?.disconnect();
        this.setEditing(false);
        cancelAnimationFrame(this.frame);
        this.frame = null;
      } else {this.schedule();}
    });
    if (this.enabled) {this.ensurePreference(entry); this.schedule();}
  }

  ensurePreference({element, key}) {
    if (this.preferences[key]) {return;}
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) {return;}
    const state = this.manager.userSettings[key === 'windowFilterFullscreen' ? 'windowFilter' : key];
    this.preferences[key] = {x: Math.max(0, snapGrid(rect.x)), y: Math.max(0, snapGrid(rect.y)),
      width: Math.max(GRID_STEP, snapGrid(rect.width)),
      height: Math.max(GRID_STEP, snapGrid(state?.collapsed ? Number(state.height) || 300 : rect.height))};
    this.save();
  }

  setEditing(editing) {
    const wasEditing = this.editing;
    this.editing = editing;
    if (editing && !this.enabled) {
      this.manager.userSettings.gridLayout.enabled = true;
      for (const entry of this.windows.values()) {this.ensurePreference(entry);}
      this.render();
      // First adoption turns the current workspace into a non-overlapping baseline.
      for (const [key, rect] of Object.entries(this.fitted ?? {})) {
        const collapsed = this.windows.get(key)?.element.classList.contains('bm-window-collapsed');
        Object.assign(this.preferences[key], rect, collapsed ? {height: this.preferences[key].height} : {});
      }
      this.save();
    }
    if (!editing) {this.endGesture(true); this.save();}
    document.documentElement.classList.toggle('bm-layout-editing', editing);
    if (editing && !this.toolbar) {
      this.toolbar = document.createElement('div');
      this.toolbar.className = 'bm-layout-toolbar';
      const status = document.createElement('span');
      status.setAttribute('role', 'status');
      status.textContent = '50 px grid · Drag titles or resize corners. Arrow keys move one cell.';
      const done = document.createElement('button');
      done.type = 'button';
      done.textContent = 'Done';
      done.setAttribute('aria-label', 'Finish arranging windows');
      done.onclick = () => this.setEditing(false);
      this.toolbar.append(status, done);
      document.body.appendChild(this.toolbar);
    } else if (!editing) {this.toolbar?.remove(); this.toolbar = null;}
    for (const {element} of this.windows.values()) {
      const button = element.querySelector('[data-layout-button]');
      button?.setAttribute('aria-pressed', String(editing));
    }
    this.schedule();
    if (wasEditing && !editing) {
      const onFinish = this.onFinish;
      this.onFinish = null;
      onFinish?.();
    }
  }

  schedule() {
    if (!this.enabled || this.frame != null) {return;}
    this.frame = requestAnimationFrame(() => {this.frame = null; this.render();});
  }

  render(priority) {
    if (!this.enabled || document.body.classList.contains('bm-template-coordinate-mode')) {return;}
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
        const priority = ['width', 'height', 'min-width', 'min-height', 'max-width', 'max-height'].includes(name) ? 'important' : '';
        if (element.style.getPropertyValue(name) !== value || element.style.getPropertyPriority(name) !== priority) {
          element.style.setProperty(name, value, priority);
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
    if (!this.enabled) {return;}
    const mode = this.target(event);
    if (!mode || (mode === 'move' && event.target !== entry.element.querySelector('.bm-dragbar'))) {return;}
    const directions = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
    if (!directions[event.key] && event.key !== 'Home') {return;}
    event.preventDefault(); event.stopImmediatePropagation();
    if (!this.editing || (mode === 'resize' && entry.element.classList.contains('bm-window-collapsed'))) {return;}
    const rect = entry.element.getBoundingClientRect();
    const [dx, dy] = directions[event.key] ?? [0, 0];
    this.commit(entry, mode === 'resize'
      ? {width: Math.max(100, snapGrid(rect.width + dx * GRID_STEP)), height: Math.max(100, snapGrid(rect.height + dy * GRID_STEP))}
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
    if (actual && changes.x != null) {Object.assign(this.preferences[entry.key], {x: actual.x, y: actual.y});}
    this.save();
  }

  pointerDown(event, entry) {
    if (!this.enabled) {return;}
    if (canOverlapWindows(entry.key, entry.key)) {
      for (const other of this.windows.values()) {
        if (canOverlapWindows(entry.key, other.key)) {other.element.style.zIndex = other === entry ? '9001' : '9000';}
      }
    }
    const mode = this.target(event);
    if (!mode) {return;}
    event.stopImmediatePropagation();
    if (!this.editing || this.gesture || event.button !== 0
      || (mode === 'resize' && entry.element.classList.contains('bm-window-collapsed'))) {return;}
    event.preventDefault();
    const start = entry.element.getBoundingClientRect();
    const gesture = this.gesture = {entry, mode, start, x: event.clientX, y: event.clientY,
      preview: {}, pointerID: event.pointerId, capture: event.target, previousSelect: document.body.style.userSelect};
    document.body.style.userSelect = 'none';
    entry.element.classList.add('bm-window-interacting');
    const move = next => {
      if (next.pointerId !== gesture.pointerID) {return;}
      const dx = next.clientX - gesture.x, dy = next.clientY - gesture.y;
      gesture.preview = mode === 'resize'
        ? {width: Math.max(100, snapGrid(start.width + dx)), height: Math.max(100, snapGrid(start.height + dy))}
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
    gesture.entry.element.classList.remove('bm-window-interacting');
    if (commit && Object.keys(gesture.preview).length) {this.commit(gesture.entry, gesture.preview);}
    else {this.render();}
  }
}
