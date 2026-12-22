import {normalizeGridLayout} from './windowGrid.js';

/** Stable, validated persisted settings, shared with the renderer. */
export const DEFAULT_HIGHLIGHT = Object.freeze([Object.freeze([2, 0, 0])]);

/** Reads Wplace's live light/dark theme and Pixel/Legacy UI preference from the host document.
 * @param {Document | null | undefined} [doc]
 * @param {Storage | null | undefined} [storage]
 * @returns {{theme: 'light'|'dark', ui: 'pixel'|'standard'}}
 */
export function resolveWplaceTheme(doc = globalThis.document, storage = undefined) {
  const root = doc?.documentElement;
  let theme = 'light';
  if (root?.hasAttribute?.('data-theme')) {
    theme = root.getAttribute('data-theme')?.toLowerCase() === 'dark' ? 'dark' : 'light';
  } else {
    try {
      const targetStorage = storage === undefined ? globalThis.localStorage : storage;
      if (targetStorage?.getItem?.('theme')?.toLowerCase() === 'dark') {theme = 'dark';}
    } catch {}
  }
  const ui = root?.hasAttribute?.('data-standard-ui') ? 'standard' : 'pixel';
  return {theme, ui};
}

const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value);
export function normalizeHighlight(value) {
  if (!Array.isArray(value) || value.some(entry => !Array.isArray(entry) || entry.length !== 3
    || !entry.every(Number.isInteger) || entry[0] < 0 || entry[0] > 2
    || Math.abs(entry[1]) > 1 || Math.abs(entry[2]) > 1)) {
    return DEFAULT_HIGHLIGHT.map(entry => [...entry]);
  }
  const cells = new Map();
  for (const [state, x, y] of value) {cells.set(`${x},${y}`, [state, x, y]);}
  return [...cells.values()].filter(([state]) => state !== 0);
}

export function normalizeUserSettings(value) {
  const settings = isRecord(value) ? structuredClone(value) : {};
  settings.gridLayout = normalizeGridLayout(settings.gridLayout);
  settings.flags = Array.isArray(settings.flags)
    ? [...new Set(settings.flags.filter(flag => typeof flag === 'string' && flag.length <= 100))] : [];
  settings.highlight = normalizeHighlight(settings.highlight);
  settings.filter = Array.isArray(settings.filter)
    ? [...new Set(settings.filter.filter(id => Number.isInteger(id) && id >= -2 && id <= 255))] : [];
  settings.hotkeys = isRecord(settings.hotkeys) ? settings.hotkeys : {};
  for (const [key, fallback] of [['paintArea', 'AltLeft'], ['paintAllArea', 'ControlLeft']]) {
    const code = settings.hotkeys[key];
    settings.hotkeys[key] = typeof code === 'string' && /^[A-Za-z][A-Za-z0-9]{1,31}$/.test(code) ? code : fallback;
  }
  if (settings.hotkeys.paintArea === settings.hotkeys.paintAllArea) {
    settings.hotkeys.paintAllArea = settings.hotkeys.paintArea === 'ControlLeft' ? 'AltLeft' : 'ControlLeft';
  }
  delete settings.hotkeys.clearPaintArea;
  delete settings.theme;
  const windowKeys = ['windowMain', 'windowFilter', 'windowSettings', 'windowTemplates'];
  for (const key of windowKeys) {
    settings[key] = isRecord(settings[key]) ? settings[key] : {};
    for (const flag of ['collapsed', 'isOpen']) {
      if (typeof settings[key][flag] !== 'boolean') {delete settings[key][flag];}
    }
  }
  // Versions 1.1–1.3 persisted two Terser-mangled keys. Migrate only this record.
  const filterWindow = settings.windowFilter;
  if (!['id', 'name', 'premium', 'percent', 'correct', 'incorrect', 'total'].includes(filterWindow.sortPrimary)) {
    filterWindow.sortPrimary = 'total';
  }
  filterWindow.sortSecondary = filterWindow.sortSecondary === 'ascending' ? 'ascending' : 'descending';
  filterWindow.showUnused = filterWindow.showUnused === true;
  filterWindow.colorLayout ??= filterWindow.xi;
  filterWindow.layoutSizes ??= filterWindow.Ci;
  delete filterWindow.xi;
  delete filterWindow.Ci;
  filterWindow.colorLayout = filterWindow.colorLayout === 'horizontal' ? 'horizontal' : 'vertical';
  filterWindow.layoutSizes = isRecord(filterWindow.layoutSizes) ? filterWindow.layoutSizes : {};
  for (const layout of ['horizontal', 'vertical']) {
    if (!isRecord(filterWindow.layoutSizes[layout])) {delete filterWindow.layoutSizes[layout];}
  }
  const states = [...windowKeys.map(key => settings[key]),
    ...['horizontal', 'vertical'].map(layout => filterWindow.layoutSizes[layout]).filter(isRecord)];
  for (const state of states) {
    for (const key of ['x', 'y', 'width', 'height']) {
      if (state[key] != null && (!Number.isFinite(state[key]) || (['width', 'height'].includes(key) && state[key] <= 0))) {delete state[key];}
    }
  }
  return settings;
}
