/** @file The main file. Everything in the userscript is executed from here.
 * @since 0.0.0
 */

import Observers from './observers.js';
import ApiManager from './apiManager.js';
import TemplateManager from './templateManager.js';
import { consoleLog, consoleWarn, waitForDOMReady } from './utils.js';
import WindowMain from './WindowMain.js';
import SettingsManager from './settingsManager.js';
import paintSelectedIcon from './assets/paint-selected.png';
import paintAllIcon from './assets/paint-all.png';

const name = GM_info.script.name.toString(); // Name of userscript
const version = GM_info.script.version.toString(); // Version of userscript
const consoleStyle = 'color: cornflowerblue;'; // The styling for the console logs

/** Injects code into the client
 * This code will execute outside of TamperMonkey's sandbox.
 * Waits safely via MutationObserver if `document.documentElement` is not mounted yet.
 * @param {*} callback - The code to execute
 * @since 0.11.15
 */
function inject(callback, ...args) {
  if (!document.documentElement) {
    new MutationObserver((mutations, observer) => {
      if (!document.documentElement) {return;}
      observer.disconnect();
      inject(callback, ...args);
    }).observe(document, {childList: true});
    return;
  }
  const script = document.createElement('script');
  script.setAttribute('bm-name', name); // Passes in the name value
  script.setAttribute('bm-cStyle', consoleStyle); // Passes in the console style value
  script.textContent = `(${callback})(${args.map(argument => JSON.stringify(argument)).join(',')});`;
  document.documentElement.appendChild(script);
  script.remove();
}

/** What code to execute instantly in the client (webpage) to spy on fetch calls.
 * This code will execute outside of TamperMonkey's sandbox.
 * @since 0.11.15
 */
inject((paintAreaIcons) => {

  if (window['__blueMarblePageHookInstalled']) {return;}
  Object.defineProperty(window, '__blueMarblePageHookInstalled', {
    value: true,
    configurable: false,
    writable: false
  });

  const script = document.currentScript; // Gets the current script HTML Script Element
  const name = script?.getAttribute('bm-name') || 'Blue Marble'; // Gets the name value that was passed in. Defaults to "Blue Marble" if nothing was found
  const consoleStyle = script?.getAttribute('bm-cStyle') || ''; // Gets the console style value that was passed in. Defaults to no styling if nothing was found
  const fetchedBlobQueue = new Map(); // Blobs being processed
  let tileRefreshRevision = 0;
  let tileRequestSequence = 0;
  let pixelRequestSequence = 0;
  const tileProcessingTimeout = 15000;
  let discoverMapForRefresh = async () => null;
  let pendingMapRefreshRevision = null;

  // Downloaded/module-preloaded chunks are not necessarily evaluated. Wplace
  // initializes its locale before mounting the map; importing those chunks any
  // earlier can permanently reject their entries in the browser module cache.
  function isHostMapMounted() {
    return !!document.querySelector('canvas.maplibregl-canvas');
  }

  /** Invalidates the actual raster source, with events as a compatibility fallback. */
  async function refreshVisibleTiles(revision) {
    if (!isHostMapMounted()) {
      pendingMapRefreshRevision = revision;
      return;
    }
    pendingMapRefreshRevision = null;
    let map = null;
    try {map = await discoverMapForRefresh();} catch {}
    if (revision !== tileRefreshRevision) {return;}
    const sourceID = 'pixel-art-layer';
    if (typeof map?.['refreshTiles'] == 'function') {
      try {map['refreshTiles'](sourceID); return;} catch {}
    }
    try {
      const source = map?.['getSource']?.(sourceID);
      const tiles = source?.['tiles'] ?? source?.['serialize']?.()?.['tiles'];
      if (typeof source?.['setTiles'] == 'function' && Array.isArray(tiles) && tiles.length && tiles.every(tile => typeof tile == 'string')) {
        source['setTiles'](tiles.slice());
        return;
      }
    } catch {}
    // Older or changed Wplace runtimes may expose neither supported method.
    window.dispatchEvent(new Event('online'));
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    window.postMessage({source: 'blue-marble', action: 'refresh-unavailable', revision}, window.location.origin);
  }

  // Only Wplace PNG tile endpoints are eligible for asynchronous replacement.
  function getObservedEndpoint(value) {
    try {
      const url = new URL(value, window.location.href);
      if (url.protocol != 'https:' || !['wplace.live', 'backend.wplace.live'].includes(url.hostname) || url.port || url.username || url.password) {return null;}
      if (/^\/(?:api\/)?(?:files\/s\d+\/)?tiles?\/(?:\d+\/)?\d+\/\d+\.png$/.test(url.pathname)) {return 'tile';}
      const apiPath = url.hostname === 'backend.wplace.live'
        ? url.pathname.match(/^\/(?:api\/)?(?:(me|robots)|(?:s\d+\/)?(pixel)\/\d+\/\d+)$/)
        : url.pathname.match(/^\/api\/(?:(me|robots)|(?:s\d+\/)?(pixel)\/\d+\/\d+)$/);
      if (apiPath) {return apiPath[1] ?? apiPath[2];}
    } catch {}
    return null;
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== window.location.origin || !event.data || typeof event.data != 'object' || Array.isArray(event.data)) {return;}
    const { source, action, revision, endpoint, blobID, blobData } = event.data;
    if (source !== 'blue-marble') {return;}

    if ((source == 'blue-marble') && (action == 'refresh-tiles')) {
      if (!Number.isSafeInteger(revision) || revision < 0) {return;}
      tileRefreshRevision = Math.max(tileRefreshRevision + 1, revision);
      void refreshVisibleTiles(tileRefreshRevision);
      return;
    }
    if ((source == 'blue-marble') && (action == 'refresh-progress')) {return;}
    if ((source == 'blue-marble') && ((action == 'template-teleport') || (action == 'template-teleport-result'))) {return;}

    if (action || endpoint || typeof blobID != 'string' || !(blobData instanceof Blob)) {return;}
    fetchedBlobQueue.get(blobID)?.(event.data['fallback'] === true ? null : blobData);
  });

  /** Bridges a trusted drag gesture to Wplace's local paint draft without submitting it. */
  function setupPaintAreaBridge() {
    const tileSize = 1000;
    const matchingMode = 'matching';
    const templateMode = 'template';
    const selectionModes = [matchingMode, templateMode];
    const scannedModuleURLs = new Set();
    const state = {
      runtimeStore: null,
      userStore: null,
      activeMode: null,
      manualMode: null,
      heldHotkeyModes: new Map(),
      hotkeyCodes: {
        [matchingMode]: 'AltLeft',
        [templateMode]: 'ControlLeft'
      },
      busy: false,
      operationMode: null,
      dragging: false,
      dragMode: null,
      pointerID: null,
      dragStart: null,
      dragEnd: null,
      trustedEvent: null,
      pendingRequestID: null,
      fillRevision: 0,
      queuedDraftPixels: new Map(),
      lastChargeSnapshot: null,
      previewObserver: null,
      suppressClickUntil: 0,
      toggleGroup: null,
      toggleButtons: new Map(),
      marquee: null,
      alert: null,
      alertTimer: null,
      syncFrame: null,
      latestTeleportRequestID: null
    };

    const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));

    function getModeTitle(mode, active = false) {
      if (mode == templateMode) {
        return active ? 'Stop selecting all template colors' : 'Select all template colors in an area';
      }
      return active ? 'Stop selecting the current color' : 'Select the current color in an area';
    }

    function setButtonState(buttonState, title, targetMode = state.operationMode ?? state.activeMode ?? matchingMode) {
      for (const mode of selectionModes) {
        const button = state.toggleButtons.get(mode);
        if (!button) {continue;}
        const isTarget = mode == targetMode;
        const isActive = mode == state.activeMode;
        const modeTitle = isTarget ? title : getModeTitle(mode, isActive);
        button.dataset['state'] = isTarget ? buttonState : (isActive ? 'active' : 'idle');
        button.title = modeTitle;
        button.setAttribute('aria-label', modeTitle);
        button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        button.disabled = state.busy;
      }
    }

    function removeMarquee() {
      state.marquee?.remove();
      state.marquee = null;
    }

    function removeAreaAlert() {
      clearTimeout(state.alertTimer);
      state.alertTimer = null;
      state.alert?.remove();
      state.alert = null;
    }

    function showAreaAlert(message) {
      removeAreaAlert();
      const alert = document.createElement('div');
      alert.className = 'bm-paint-area-alert';
      alert.setAttribute('role', 'alert');
      alert.textContent = message;
      document.body?.appendChild(alert);
      state.alert = alert;
      setButtonState('error', message);
      state.alertTimer = setTimeout(() => {
        removeAreaAlert();
        if (!state.busy) {
          setButtonState(state.activeMode ? 'active' : 'idle', getModeTitle(state.activeMode ?? matchingMode, !!state.activeMode));
        }
      }, 4200);
    }

    function resetQueuedDraftPixels() {
      state.queuedDraftPixels.clear();
      state.lastChargeSnapshot = null;
    }

    function reconcileQueuedDraftPixels(previewPixels) {
      if (!Array.isArray(previewPixels)) {return;}
      const previewCoordinates = new Map();
      for (const previewPixel of previewPixels) {
        const tile = previewPixel?.['tile'];
        const pixel = previewPixel?.['pixel'];
        const tileX = Number(tile?.[0]);
        const tileY = Number(tile?.[1]);
        const pixelX = Number(pixel?.[0]);
        const pixelY = Number(pixel?.[1]);
        if (![tileX, tileY, pixelX, pixelY].every(Number.isFinite)) {continue;}
        const colorID = Number(previewPixel?.['colorIdx']);
        previewCoordinates.set(
          `${(tileX * tileSize) + pixelX},${(tileY * tileSize) + pixelY}`,
          Number.isInteger(colorID) && (colorID > 0) ? colorID : null
        );
      }
      for (const [coordinateKey, colorID] of state.queuedDraftPixels) {
        const previewColorID = previewCoordinates.get(coordinateKey);
        if (!previewCoordinates.has(coordinateKey) || ((previewColorID != null) && (previewColorID != colorID))) {
          state.queuedDraftPixels.delete(coordinateKey);
        }
      }
    }

    function installDraftPreviewObserver() {
      const serviceWorkerPrototype = globalThis.ServiceWorker?.prototype;
      if (!serviceWorkerPrototype) {return;}
      const originalPostMessage = serviceWorkerPrototype.postMessage;
      if ((typeof originalPostMessage != 'function') || (originalPostMessage == state.previewObserver)) {return;}

      const observedPostMessage = function(message, ...args) {
        if (message?.['type'] == 'previewPixels') {
          queueMicrotask(() => reconcileQueuedDraftPixels(message['data']));
        } else if (message?.['type'] == 'clearPixelPreview') {
          queueMicrotask(resetQueuedDraftPixels);
        }
        return originalPostMessage.call(this, message, ...args);
      };

      try {
        serviceWorkerPrototype.postMessage = observedPostMessage;
        if (serviceWorkerPrototype.postMessage != observedPostMessage) {return;}
        state.previewObserver = observedPostMessage;
      } catch {}
    }

    function handleManualDraftErase(event) {
      const isEraseEvent = (event.type == 'mousedown') ? (event.button == 2) : !!(event.buttons & 2);
      const map = state.runtimeStore?.['map'];
      if (!event.isTrusted || !isEraseEvent || !map || !isMapCanvasTarget(event.target, map)) {return;}
      const [worldX, worldY] = clientPointToWorldPixel(map, event.clientX, event.clientY);
      state.queuedDraftPixels.delete(`${worldX},${worldY}`);
    }

    function getAvailableDraftPixels() {
      const charges = Number(state.userStore?.['charges']);
      if (!Number.isFinite(charges)) {return {charges: null, available: null};}
      const normalizedCharges = Math.max(0, Math.floor(charges));
      if ((state.lastChargeSnapshot != null) && (normalizedCharges < state.lastChargeSnapshot)) {
        resetQueuedDraftPixels();
      }
      state.lastChargeSnapshot = normalizedCharges;
      return {
        charges: normalizedCharges,
        available: Math.max(0, normalizedCharges - state.queuedDraftPixels.size)
      };
    }

    async function prepareDraftRuns(runs, availablePixels, fallbackColorID) {
      const runsByColor = new Map();
      const selectedPixels = new Set();
      let pixelCount = 0;
      let workSliceStarted = performance.now();

      for (const run of runs) {
        const isColoredVerticalRun = run?.length >= 4;
        const colorID = Number(isColoredVerticalRun ? run[0] : fallbackColorID);
        const fixedAxis = Number(run?.[isColoredVerticalRun ? 1 : 0]);
        const rangeStart = Number(run?.[isColoredVerticalRun ? 2 : 1]);
        const rangeEnd = Number(run?.[isColoredVerticalRun ? 3 : 2]);
        if (!Number.isInteger(colorID) || (colorID <= 0) || ![fixedAxis, rangeStart, rangeEnd].every(Number.isFinite)) {continue;}

        for (let variableAxis = rangeStart; variableAxis <= rangeEnd; variableAxis++) {
          const worldX = isColoredVerticalRun ? fixedAxis : variableAxis;
          const worldY = isColoredVerticalRun ? variableAxis : fixedAxis;
          const coordinateKey = `${worldX},${worldY}`;
          if (state.queuedDraftPixels.has(coordinateKey) || selectedPixels.has(coordinateKey)) {continue;}
          if (pixelCount >= availablePixels) {return {runs: await flattenPreparedRuns(runsByColor), pixelCount};}

          selectedPixels.add(coordinateKey);
          let rows = runsByColor.get(colorID);
          if (!rows) {
            rows = new Map();
            runsByColor.set(colorID, rows);
          }
          let rowPixels = rows.get(worldY);
          if (!rowPixels) {
            rowPixels = [];
            rows.set(worldY, rowPixels);
          }
          rowPixels.push(worldX);
          pixelCount++;

          if ((performance.now() - workSliceStarted) >= 5) {
            await nextFrame();
            workSliceStarted = performance.now();
          }
        }
      }

      return {runs: await flattenPreparedRuns(runsByColor), pixelCount};
    }

    async function flattenPreparedRuns(runsByColor) {
      const preparedRuns = [];
      let workSliceStarted = performance.now();
      for (const [colorID, rows] of runsByColor) {
        for (const [worldY, worldXs] of rows) {
          let runStart = null;
          let previousX = null;
          for (const worldX of worldXs) {
            if (runStart == null) {
              runStart = worldX;
            } else if (worldX != (previousX + 1)) {
              preparedRuns.push([colorID, worldY, runStart, previousX]);
              runStart = worldX;
            }
            previousX = worldX;
          }
          if (runStart != null) {preparedRuns.push([colorID, worldY, runStart, previousX]);}
          if ((performance.now() - workSliceStarted) >= 5) {
            await nextFrame();
            workSliceStarted = performance.now();
          }
        }
      }
      return preparedRuns;
    }

    function updateSelectionActive({cancelWork = false} = {}) {
      const heldModes = Array.from(state.heldHotkeyModes.values());
      state.activeMode = heldModes[heldModes.length - 1] ?? state.manualMode;
      document.body?.classList.toggle('bm-paint-area-active', !!state.activeMode);
      document.body?.setAttribute('data-bm-paint-area-mode', state.activeMode ?? '');
      if (!state.activeMode) {
        state.dragging = false;
        state.dragMode = null;
        state.pointerID = null;
        removeMarquee();
        if (cancelWork) {
          state.fillRevision++;
          state.busy = false;
          state.pendingRequestID = null;
          state.operationMode = null;
        }
      }
      if (!state.busy) {
        const targetMode = state.activeMode ?? matchingMode;
        setButtonState(state.activeMode ? 'active' : 'idle', getModeTitle(targetMode, !!state.activeMode), targetMode);
      }
    }

    function isEditableTarget(target) {
      return (target instanceof Element) && !!target.closest('input, textarea, select, [contenteditable="true"]');
    }

    function handleHotkeyDown(event) {
      const hotkeyMode = selectionModes.find(mode => state.hotkeyCodes[mode] == event.code);
      if (!hotkeyMode || event.repeat || state.heldHotkeyModes.has(event.code) || !state.toggleGroup || state.toggleGroup.hidden) {return;}
      if (document.body?.classList.contains('bm-hotkey-recording') || isEditableTarget(event.target)) {return;}
      event.preventDefault();
      event.stopImmediatePropagation();
      state.heldHotkeyModes.set(event.code, hotkeyMode);
      updateSelectionActive();
    }

    function handleHotkeyPress(event) {
      if (!state.heldHotkeyModes.has(event.code)) {return;}
      event.preventDefault();
      event.stopImmediatePropagation();
    }

    function releaseHotkey(event = null) {
      if (event && !state.heldHotkeyModes.has(event.code)) {return;}
      if (!event && !state.heldHotkeyModes.size) {return;}
      event?.preventDefault();
      event?.stopImmediatePropagation();
      if (event) {
        state.heldHotkeyModes.delete(event.code);
      } else {
        state.heldHotkeyModes.clear();
      }
      updateSelectionActive();
    }

    function ensureToggleButtons() {
      if (state.toggleGroup?.isConnected) {return state.toggleGroup;}
      const group = document.createElement('div');
      group.id = 'bm-paint-area-controls';
      group.className = 'bm-paint-area-controls';
      group.hidden = true;
      const buttonIDs = {
        [matchingMode]: 'bm-paint-area-toggle',
        [templateMode]: 'bm-paint-template-area-toggle'
      };

      for (const mode of selectionModes) {
        const button = document.createElement('button');
        button.id = buttonIDs[mode];
        button.type = 'button';
        button.className = 'bm-paint-area-toggle';
        button.dataset['mode'] = mode;
        const icon = document.createElement('img');
        icon.src = paintAreaIcons[mode];
        icon.alt = '';
        icon.setAttribute('aria-hidden', 'true');
        icon.draggable = false;
        button.appendChild(icon);
        button.onclick = async event => {
          event.preventDefault();
          event.stopPropagation();
          if (state.busy) {return;}
          if (!state.runtimeStore?.['map']) {await discoverWplaceRuntime();}
          if (!state.runtimeStore?.['map']) {
            setButtonState('error', 'Wplace paint runtime is unavailable', mode);
            return;
          }
          state.manualMode = state.manualMode == mode ? null : mode;
          updateSelectionActive();
        };
        group.appendChild(button);
        state.toggleButtons.set(mode, button);
      }

      document.body?.appendChild(group);
      state.toggleGroup = group;
      setButtonState('idle', getModeTitle(matchingMode), matchingMode);
      return group;
    }

    let runtimeDiscoveryPromise = null;
    discoverMapForRefresh = discoverWplaceRuntime;
    async function discoverWplaceRuntime() {
      if (state.runtimeStore?.['map']) {
        installDraftPreviewObserver();
        return state.runtimeStore['map'];
      }
      if (!isHostMapMounted()) {return null;}
      if (runtimeDiscoveryPromise) {return runtimeDiscoveryPromise;}
      runtimeDiscoveryPromise = scanWplaceRuntimeModules();
      try {return await runtimeDiscoveryPromise;} finally {runtimeDiscoveryPromise = null;}
    }

    async function scanWplaceRuntimeModules() {
      const resourceURLs = performance.getEntriesByType('resource').map(entry => entry.name);
      const moduleURLs = Array.from(new Set(resourceURLs.filter(url => {
        try {
          const parsedURL = new URL(url, window.location.href);
          return (parsedURL.origin == window.location.origin)
            && parsedURL.pathname.includes('/_app/immutable/chunks/')
            && parsedURL.pathname.endsWith('.js');
        } catch {
          return false;
        }
      })));

      for (const moduleURL of moduleURLs) {
        if (scannedModuleURLs.has(moduleURL)) {continue;}
        scannedModuleURLs.add(moduleURL);
        try {
          const module = await import(moduleURL);
          for (const candidate of Object.values(module)) {
            if (!candidate || ((typeof candidate != 'object') && (typeof candidate != 'function'))) {continue;}
            try {
              if (!state.runtimeStore && ('automatedClicks' in candidate) && ('map' in candidate)) {
                state.runtimeStore = candidate;
              }
              if (!state.userStore && ('charges' in candidate) && ('data' in candidate) && (typeof candidate['refresh'] == 'function')) {
                state.userStore = candidate;
              }
            } catch {}
          }
          if (state.runtimeStore?.['map'] && state.userStore) {break;}
        } catch {}
      }
      installDraftPreviewObserver();
      return state.runtimeStore?.['map'] ?? null;
    }

    function getPaintClickListener(map) {
      const listeners = map?.['_listeners']?.['click'];
      if (!Array.isArray(listeners)) {return null;}
      return listeners.slice().reverse().find(listener => {
        try {
          const source = Function.prototype.toString.call(listener);
          return source.includes('automatedClicks') && source.includes('originalEvent');
        } catch {
          return false;
        }
      }) ?? null;
    }

    function getTileZoom(map) {
      const pixelSource = map?.['getSource']?.('pixel-art-layer');
      const tileZoom = Number(pixelSource?.['maxzoom'] ?? pixelSource?.['_options']?.['maxzoom']);
      return Number.isFinite(tileZoom) ? tileZoom : 11;
    }

    function latLonToWorldPixel(lat, lng, tileZoom) {
      const halfWorldMeters = Math.PI * 6378137;
      const initialResolution = (2 * halfWorldMeters) / tileSize;
      const metersX = (lng / 180) * halfWorldMeters;
      const metersY = Math.log(Math.tan(((90 + lat) * Math.PI) / 360)) / (Math.PI / 180) * halfWorldMeters / 180;
      const resolution = initialResolution / (2 ** tileZoom);
      return [
        Math.floor((metersX + halfWorldMeters) / resolution),
        Math.floor((halfWorldMeters - metersY) / resolution)
      ];
    }

    function worldPixelToLatLon(pixelX, pixelY, tileZoom) {
      const halfWorldMeters = Math.PI * 6378137;
      const initialResolution = (2 * halfWorldMeters) / tileSize;
      const resolution = initialResolution / (2 ** tileZoom);
      const metersX = (pixelX * resolution) - halfWorldMeters;
      const metersY = halfWorldMeters - (pixelY * resolution);
      const lng = (metersX / halfWorldMeters) * 180;
      let lat = (metersY / halfWorldMeters) * 180;
      lat = (180 / Math.PI) * ((2 * Math.atan(Math.exp((lat * Math.PI) / 180))) - (Math.PI / 2));
      return {'lat': lat, 'lng': lng};
    }

    function clientPointToWorldPixel(map, clientX, clientY) {
      const canvas = map['getCanvas']();
      const rect = canvas.getBoundingClientRect();
      const lngLat = map['unproject']([clientX - rect.left, clientY - rect.top]);
      return latLonToWorldPixel(lngLat['lat'], lngLat['lng'], getTileZoom(map));
    }

    function updateMarquee() {
      if (!state.dragStart || !state.dragEnd) {return;}
      if (!state.marquee) {
        state.marquee = document.createElement('div');
        state.marquee.className = 'bm-paint-area-marquee';
        document.body.appendChild(state.marquee);
      }
      const left = Math.min(state.dragStart.x, state.dragEnd.x);
      const top = Math.min(state.dragStart.y, state.dragEnd.y);
      const width = Math.abs(state.dragStart.x - state.dragEnd.x);
      const height = Math.abs(state.dragStart.y - state.dragEnd.y);
      state.marquee.style.transform = `translate3d(${left}px, ${top}px, 0)`;
      state.marquee.style.width = `${Math.max(1, width)}px`;
      state.marquee.style.height = `${Math.max(1, height)}px`;
    }

    function isMapCanvasTarget(target, map) {
      return (target instanceof Node) && !!map?.['getCanvasContainer']?.().contains(target);
    }

    function handlePointerDown(event) {
      const map = state.runtimeStore?.['map'];
      if (!state.activeMode || state.busy || !map || (event.button != 0) || !event.isTrusted || !isMapCanvasTarget(event.target, map)) {return;}
      event.preventDefault();
      event.stopImmediatePropagation();
      state.dragging = true;
      state.dragMode = state.activeMode;
      state.pointerID = event.pointerId;
      state.dragStart = {x: event.clientX, y: event.clientY};
      state.dragEnd = {...state.dragStart};
      state.trustedEvent = event;
      state.suppressClickUntil = Date.now() + 750;
      const selectingTitle = state.dragMode == templateMode
        ? 'Selecting all template colors'
        : 'Selecting the current template color';
      setButtonState('selecting', selectingTitle, state.dragMode);
      updateMarquee();
    }

    function handlePointerMove(event) {
      if (!state.dragging || (event.pointerId != state.pointerID)) {return;}
      event.preventDefault();
      event.stopImmediatePropagation();
      state.dragEnd = {x: event.clientX, y: event.clientY};
      state.trustedEvent = event;
      updateMarquee();
    }

    function handlePointerUp(event) {
      const map = state.runtimeStore?.['map'];
      if (!state.dragging || !map || (event.pointerId != state.pointerID)) {return;}
      event.preventDefault();
      event.stopImmediatePropagation();
      state.dragging = false;
      state.pointerID = null;
      state.dragEnd = {x: event.clientX, y: event.clientY};
      state.trustedEvent = event;
      state.suppressClickUntil = Date.now() + 750;
      removeMarquee();

      const selectionMode = state.dragMode ?? state.activeMode ?? matchingMode;
      state.dragMode = null;
      const colorID = selectionMode == matchingMode ? Number(localStorage.getItem('selected-color')) : null;
      if ((selectionMode == matchingMode) && (!Number.isInteger(colorID) || (colorID <= 0))) {
        setButtonState('error', 'Select a non-transparent Wplace color first', selectionMode);
        return;
      }

      const startPixel = clientPointToWorldPixel(map, state.dragStart.x, state.dragStart.y);
      const endPixel = clientPointToWorldPixel(map, state.dragEnd.x, state.dragEnd.y);
      const bounds = {
        minX: Math.min(startPixel[0], endPixel[0]),
        minY: Math.min(startPixel[1], endPixel[1]),
        maxX: Math.max(startPixel[0], endPixel[0]),
        maxY: Math.max(startPixel[1], endPixel[1])
      };
      const budget = getAvailableDraftPixels();
      if (budget.charges == null) {
        showAreaAlert('Could not determine available Wplace pixels. Try again after the charge counter loads.');
        return;
      }
      if (budget.available <= 0) {
        state.operationMode = selectionMode;
        showAreaAlert('No active droplets are available. Paint or clear the current draft before selecting another area.');
        state.operationMode = null;
        return;
      }
      const requestID = crypto.randomUUID();
      state.pendingRequestID = requestID;
      state.busy = true;
      state.operationMode = selectionMode;
      setButtonState('loading', selectionMode == templateMode
        ? 'Finding all unpainted template pixels'
        : 'Finding unpainted pixels of the current color', selectionMode);
      window.postMessage({
        source: 'blue-marble',
        action: 'paint-area-selected',
        requestID,
        mode: selectionMode,
        colorID,
        maxPixels: Math.min(100001, budget.available + state.queuedDraftPixels.size),
        bounds: bounds
      }, '*');
    }

    function handleClickCapture(event) {
      const map = state.runtimeStore?.['map'];
      if (!state.activeMode || !map || !isMapCanvasTarget(event.target, map)) {return;}
      if (state.dragging || (Date.now() <= state.suppressClickUntil)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }

    function handleDraftActionCapture(event) {
      const button = (event.target instanceof Element) ? event.target.closest('button') : null;
      if (!button || state.toggleButtons.has(button.dataset?.['mode'])) {return;}
      const label = String(button.getAttribute('aria-label') || button.textContent || '').trim().toLowerCase();
      if ((label == 'clear') || (label == 'clear draft')) {
        queueMicrotask(resetQueuedDraftPixels);
      }
    }

    function beginPreviewCoalescing(map) {
      const serviceWorkers = navigator.serviceWorker;
      const controller = serviceWorkers?.controller;
      const originalPostMessage = controller?.postMessage;
      const originalRefreshTiles = map?.['refreshTiles'];
      let latestPreviewMessage = null;
      let pendingSourceID = null;
      let postMessagePatched = false;
      let refreshPatched = false;

      try {
        if (controller && (typeof originalPostMessage == 'function')) {
          controller.postMessage = function(message, ...args) {
            if (message?.['type'] == 'previewPixels') {
              latestPreviewMessage = message;
              queueMicrotask(() => serviceWorkers.dispatchEvent(new MessageEvent('message', {'data': {'id': message['id']}})));
              return;
            }
            return originalPostMessage.call(this, message, ...args);
          };
          postMessagePatched = true;
        }
      } catch {}

      try {
        if (map && (typeof originalRefreshTiles == 'function')) {
          map['refreshTiles'] = function(sourceID) {
            pendingSourceID = sourceID ?? pendingSourceID;
            return this;
          };
          refreshPatched = true;
        }
      } catch {}

      const restore = () => {
        if (postMessagePatched) {controller.postMessage = originalPostMessage;}
        if (refreshPatched) {map['refreshTiles'] = originalRefreshTiles;}
      };

      const flush = async () => {
        restore();
        if (latestPreviewMessage && controller && (typeof originalPostMessage == 'function')) {
          await new Promise(resolve => {
            const finish = () => {
              clearTimeout(timeoutID);
              serviceWorkers.removeEventListener('message', responseHandler);
              resolve();
            };
            const responseHandler = event => {
              if (event.data?.['id'] == latestPreviewMessage['id']) {finish();}
            };
            const timeoutID = setTimeout(finish, 1200);
            serviceWorkers.addEventListener('message', responseHandler);
            originalPostMessage.call(controller, latestPreviewMessage);
          });
        }
        if (map && (typeof originalRefreshTiles == 'function')) {
          originalRefreshTiles.call(map, pendingSourceID ?? 'pixel-art-layer');
        }
      };

      return {flush, restore};
    }

    async function selectWplaceColor(colorID) {
      const normalizedColorID = Number(colorID);
      if (!Number.isInteger(normalizedColorID) || (normalizedColorID <= 0)) {
        throw new TypeError(`Template color ${colorID} is invalid.`);
      }
      if (Number(localStorage.getItem('selected-color')) == normalizedColorID) {return;}

      const colorButton = document.querySelector(`#color-${normalizedColorID}`);
      if (!(colorButton instanceof HTMLElement)) {
        throw new Error(`Wplace color ${normalizedColorID} is not available.`);
      }
      colorButton.click();
      await Promise.resolve();
      if (Number(localStorage.getItem('selected-color')) != normalizedColorID) {await nextFrame();}
      if (Number(localStorage.getItem('selected-color')) != normalizedColorID) {
        throw new Error(`Wplace color ${normalizedColorID} could not be selected.`);
      }
    }

    async function fillPaintDraft(data) {
      if (data.requestID != state.pendingRequestID) {return;}
      const selectionMode = data.mode == templateMode ? templateMode : matchingMode;
      state.operationMode = selectionMode;
      const map = state.runtimeStore?.['map'] ?? await discoverWplaceRuntime();
      const paintClickListener = getPaintClickListener(map);
      if (!map || !paintClickListener) {throw new Error('Wplace paint handler is unavailable.');}

      const initialColorID = Number(localStorage.getItem('selected-color'));
      if ((selectionMode == matchingMode) && (initialColorID != Number(data.colorID))) {
        throw new Error('Selected Wplace color changed during area scan.');
      }

      const budget = getAvailableDraftPixels();
      if (budget.charges == null) {
        state.pendingRequestID = null;
        state.busy = false;
        showAreaAlert('Could not determine available Wplace pixels. Nothing was added.');
        state.operationMode = null;
        return;
      }
      if (budget.available <= 0) {
        state.pendingRequestID = null;
        state.busy = false;
        showAreaAlert('No active droplets are available. Paint or clear the current draft before selecting another area.');
        state.operationMode = null;
        return;
      }

      const prepared = await prepareDraftRuns(Array.isArray(data.runs) ? data.runs : [], budget.available, data.colorID);
      const runs = prepared.runs;
      const fillRevision = ++state.fillRevision;
      const previousMuted = state.runtimeStore['muted'];
      const preview = beginPreviewCoalescing(map);
      state.runtimeStore['muted'] = true;
      state.busy = true;
      setButtonState('filling', `Adding ${prepared.pixelCount} pixels to Wplace draft`, selectionMode);
      let queuedPixels = 0;
      let workSliceStarted = performance.now();
      let activeColorID = initialColorID;

      try {
        for (const run of runs) {
          const colorID = Number(run?.[0]);
          const worldY = Number(run?.[1]);
          const startX = Number(run?.[2]);
          const endX = Number(run?.[3]);
          if (!Number.isInteger(colorID) || (colorID <= 0) || ![worldY, startX, endX].every(Number.isFinite)) {continue;}

          if (selectionMode == templateMode && activeColorID != colorID) {
            await selectWplaceColor(colorID);
            activeColorID = colorID;
          }

          for (let worldX = startX; worldX <= endX; worldX++) {
            if (fillRevision != state.fillRevision) {return;}
            const lngLat = worldPixelToLatLon(worldX + 0.5, worldY + 0.5, getTileZoom(map));
            const point = map['project']({'lng': lngLat['lng'], 'lat': lngLat['lat']});
            paintClickListener.call(map, {
              'type': 'click',
              'target': map,
              'originalEvent': state.trustedEvent,
              'lngLat': lngLat,
              'point': point
            });
            state.queuedDraftPixels.set(`${worldX},${worldY}`, colorID);
            queuedPixels++;

            if ((performance.now() - workSliceStarted) >= 5) {
              await nextFrame();
              workSliceStarted = performance.now();
            }
          }
        }

        await Promise.resolve();
        await nextFrame();
        await preview.flush();
        state.pendingRequestID = null;
        state.busy = false;
        setButtonState('success', queuedPixels
          ? `Added ${queuedPixels} template pixels to Wplace draft`
          : 'No unpainted template pixels in selected area', selectionMode);
        setTimeout(() => {
          if (!state.busy) {
            const targetMode = state.activeMode ?? selectionMode;
            setButtonState(state.activeMode ? 'active' : 'idle', getModeTitle(targetMode, !!state.activeMode), targetMode);
          }
        }, 1600);
      } finally {
        preview.restore();
        state.runtimeStore['muted'] = previousMuted;
        if ((selectionMode == templateMode) && Number.isInteger(initialColorID) && (initialColorID > 0) && (activeColorID != initialColorID)) {
          try {await selectWplaceColor(initialColorID);} catch {}
        }
        if (fillRevision == state.fillRevision) {
          state.busy = false;
          state.operationMode = null;
        }
      }
    }

    /** Moves Wplace's own map camera to one world-pixel coordinate. */
    async function teleportToTemplate(data) {
      const requestID = String(data?.requestID ?? '');
      const expiresAt = Number(data?.expiresAt);
      const respond = (success, message = '') => {
        window.postMessage({
          source: 'blue-marble',
          action: 'template-teleport-result',
          requestID: requestID,
          success: success,
          message: message
        }, window.location.origin);
      };

      try {
        const worldX = Number(data?.worldX);
        const worldY = Number(data?.worldY);
        if (!requestID || ![worldX, worldY, expiresAt].every(Number.isFinite)) {
          throw new TypeError('Template coordinates are invalid.');
        }
        state.latestTeleportRequestID = requestID;
        if (Date.now() >= expiresAt) {throw new Error('Teleport request expired.');}

        const map = await discoverWplaceRuntime();
        if (!map) {throw new Error('Wplace map is unavailable.');}
        if ((state.latestTeleportRequestID != requestID) || (Date.now() >= expiresAt)) {
          throw new Error('Teleport request expired.');
        }
        const tileZoom = getTileZoom(map);
        const worldSize = tileSize * (2 ** tileZoom);
        if ((worldX < 0) || (worldY < 0) || (worldX >= worldSize) || (worldY >= worldSize)) {
          throw new RangeError('Template coordinates are outside the map.');
        }

        const lngLat = worldPixelToLatLon(worldX, worldY, tileZoom);
        if (![lngLat['lng'], lngLat['lat']].every(Number.isFinite)) {
          throw new RangeError('Template coordinates could not be converted to a map position.');
        }

        map['stop']?.();
        const currentZoom = Number(map['getZoom']?.());
        const maximumZoom = Number(map['getMaxZoom']?.());
        const preferredZoom = Math.max(Number.isFinite(currentZoom) ? currentZoom : 0, 15);
        const targetZoom = Number.isFinite(maximumZoom)
          ? Math.min(preferredZoom, maximumZoom)
          : preferredZoom;
        const camera = {
          'center': [lngLat['lng'], lngLat['lat']],
          'zoom': targetZoom
        };

        if (typeof map['flyTo'] == 'function') {
          map['flyTo']({...camera, 'essential': true});
        } else if (typeof map['easeTo'] == 'function') {
          map['easeTo']({...camera, 'duration': 0, 'essential': true});
        } else if (typeof map['jumpTo'] == 'function') {
          map['jumpTo'](camera);
        } else if (typeof map['setCenter'] == 'function') {
          map['setCenter'](camera['center']);
          map['setZoom']?.(camera['zoom']);
        } else {
          throw new Error('Wplace map navigation is unavailable.');
        }
        respond(true);
      } catch (error) {
        respond(false, error instanceof Error ? error.message : String(error));
      } finally {
        if (state.latestTeleportRequestID == requestID) {
          state.latestTeleportRequestID = null;
        }
      }
    }

    window.addEventListener('message', event => {
      if ((event.source !== window) || (event.origin !== window.location.origin)) {return;}
      const data = event.data;
      if (data?.source != 'blue-marble') {return;}
      if (data.action == 'paint-area-hotkey-setting') {
        const hotkeyCode = String(data.code ?? '');
        const hotkeyMode = selectionModes.includes(data.mode) ? data.mode : matchingMode;
        if (!/^[A-Za-z][A-Za-z0-9]{1,31}$/.test(hotkeyCode)) {return;}
        state.heldHotkeyModes.clear();
        state.hotkeyCodes[hotkeyMode] = hotkeyCode;
        updateSelectionActive();
      } else if (data.action == 'paint-area-fill') {
        void fillPaintDraft(data).catch(error => {
          if (data.requestID != state.pendingRequestID) {return;}
          state.pendingRequestID = null;
          state.busy = false;
          const operationMode = state.operationMode ?? (data.mode == templateMode ? templateMode : matchingMode);
          setButtonState('error', error instanceof Error ? error.message : String(error), operationMode);
          state.operationMode = null;
        });
      } else if ((data.action == 'paint-area-error') && (data.requestID == state.pendingRequestID)) {
        state.pendingRequestID = null;
        state.busy = false;
        const operationMode = state.operationMode ?? (data.mode == templateMode ? templateMode : matchingMode);
        setButtonState('error', data.message || 'Could not fill selected area', operationMode);
        state.operationMode = null;
      } else if (data.action == 'template-teleport') {
        void teleportToTemplate(data);
      }
    });

    async function syncPaintMode() {
      state.syncFrame = null;
      if (pendingMapRefreshRevision !== null && isHostMapMounted()) {
        void refreshVisibleTiles(pendingMapRefreshRevision);
      }
      const paintModeVisible = !!document.querySelector('#color-1');
      if (paintModeVisible) {await discoverWplaceRuntime();}
      const buttonGroup = ensureToggleButtons();
      buttonGroup.hidden = !paintModeVisible;
      if (!paintModeVisible && (state.activeMode || state.busy)) {
        state.manualMode = null;
        state.heldHotkeyModes.clear();
        updateSelectionActive({cancelWork: true});
        resetQueuedDraftPixels();
        removeAreaAlert();
      }
    }

    const schedulePaintModeSync = () => {
      if (state.syncFrame != null) {return;}
      state.syncFrame = requestAnimationFrame(() => void syncPaintMode());
    };
    const paintModeObserver = new MutationObserver(schedulePaintModeSync);
    paintModeObserver.observe(document.documentElement, {childList: true, subtree: true});
    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('pointermove', handlePointerMove, true);
    window.addEventListener('pointerup', handlePointerUp, true);
    window.addEventListener('pointercancel', handlePointerUp, true);
    window.addEventListener('click', handleClickCapture, true);
    window.addEventListener('click', handleDraftActionCapture, true);
    window.addEventListener('mousedown', handleManualDraftErase, true);
    window.addEventListener('mousemove', handleManualDraftErase, true);
    window.addEventListener('keydown', handleHotkeyDown, true);
    window.addEventListener('keypress', handleHotkeyPress, true);
    window.addEventListener('keyup', releaseHotkey, true);
    window.addEventListener('blur', () => releaseHotkey());
    navigator.serviceWorker?.addEventListener('controllerchange', installDraftPreviewObserver);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState == 'hidden') {releaseHotkey();}
    });
    installDraftPreviewObserver();
    schedulePaintModeSync();
  }

  setupPaintAreaBridge();

  // Spys on "spontaneous" fetch requests made by the client
  // Wraps window.fetch in a composable factory so other Wplace userscripts that
  // also hook window.fetch remain compatible instead of silently shadowing Chromora.
  function buildFetchHook(possiblyHookedFetch) {
    const boundFetch = possiblyHookedFetch.bind(window);

    return async function(...args) {

      const endpointName = ((args[0] instanceof Request) ? args[0]?.url : args[0])?.toString() || 'ignore';
      const observedEndpoint = getObservedEndpoint(endpointName);
      const requestSequence = observedEndpoint == 'tile' ? ++tileRequestSequence
        : observedEndpoint == 'pixel' ? ++pixelRequestSequence : 0;
      const revision = tileRefreshRevision;
      const signal = args[1]?.signal ?? ((args[0] instanceof Request) ? args[0].signal : null);
      let fetchArgs = args;
      let requestRefreshRevision = 0;

      if (tileRefreshRevision && observedEndpoint == 'tile') {
        try {
          const refreshedURL = new URL(endpointName, window.location.href);
          refreshedURL.searchParams.set('bm-revision', tileRefreshRevision.toString());
          const refreshedInput = args[0] instanceof Request
            ? new Request(refreshedURL.toString(), args[0])
            : refreshedURL.toString();
          fetchArgs = [refreshedInput, ...args.slice(1)];
          requestRefreshRevision = tileRefreshRevision;
        } catch (error) {
          console.warn(`%c${name}%c: Failed to revise tile URL`, consoleStyle, '', error);
        }
      }

      if (requestRefreshRevision) {
        window.postMessage({
          source: 'blue-marble',
          action: 'refresh-progress',
          revision: requestRefreshRevision,
          state: 'started'
        }, '*');
      }

      let refreshCompletionSent = false;
      const completeRefreshRequest = () => {
        if (!requestRefreshRevision || refreshCompletionSent) {return;}
        refreshCompletionSent = true;
        window.postMessage({
          source: 'blue-marble',
          action: 'refresh-progress',
          revision: requestRefreshRevision,
          state: 'completed'
        }, '*');
      };

      let response;
      try {
        response = await boundFetch(...fetchArgs); // Sends a fetch
      } catch (error) {
        completeRefreshRequest();
        throw error;
      }
      if (!observedEndpoint || !response.ok) {
        completeRefreshRequest();
        return response;
      }
      const cloned = response.clone(); // Leaves the original response available for every fallback.

      // Check Content-Type to only process JSON
      const contentType = cloned.headers.get('content-type') || '';
      if (observedEndpoint != 'tile' && contentType.includes('application/json')) {


        // Since this code does not run in the userscript, we can't use consoleLog().
        console.log(`%c${name}%c: Sending JSON message about endpoint "${endpointName}"`, consoleStyle, '');

        // Sends a message about the endpoint it spied on
        cloned.json()
          .then(jsonData => {
            const endpointText = observedEndpoint;

            // Cache the latest /me payload so the userscript can hydrate its UI
            // even if the first response arrives before listeners are attached.
            if (endpointText == 'me') {
              try {
                sessionStorage.setItem('bm-last-me', JSON.stringify(jsonData));
              } catch (error) {
                console.warn(`%c${name}%c: Failed to cache "/me" payload`, consoleStyle, '', error);
              }
            }

            window.postMessage({
              source: 'blue-marble',
              endpoint: endpointName,
              requestSequence,
              jsonData: jsonData
            }, window.location.origin);
          })
          .catch(err => {
            console.error(`%c${name}%c: Failed to parse JSON: `, consoleStyle, '', err);
          });
      } else if (observedEndpoint == 'tile' && contentType.includes('image/')) {
        // Bound both time and queue size. A missing/failed userscript consumer must
        // never prevent the host page from receiving its successful tile response.
        if (fetchedBlobQueue.size >= 128) {
          completeRefreshRequest();
          return response;
        }
        return new Promise((resolve, reject) => {
          const blobID = crypto.randomUUID();
          let settled = false;
          let posted = false;
          let timer;
          const finish = (processedBlob, abortError) => {
            if (settled) {return;}
            settled = true;
            clearTimeout(timer);
            signal?.removeEventListener('abort', onAbort);
            fetchedBlobQueue.delete(blobID);
            completeRefreshRequest();
            if ((!processedBlob || abortError) && posted) {
              try {window.postMessage({source: 'blue-marble', action: 'cancel-tile', blobID}, window.location.origin);} catch {}
            }
            if (abortError) {reject(abortError); return;}
            if (!(processedBlob instanceof Blob)) {resolve(response); return;}
            try {
              const headers = new Headers(response.headers);
              headers.delete('content-length');
              headers.delete('content-encoding');
              headers.set('content-type', processedBlob.type || contentType);
              resolve(new Response(processedBlob, {headers, status: response.status, statusText: response.statusText}));
            } catch {resolve(response);}
          };
          const onAbort = () => finish(null, signal.reason ?? new DOMException('The operation was aborted.', 'AbortError'));
          fetchedBlobQueue.set(blobID, processedBlob => finish(processedBlob));
          timer = setTimeout(() => finish(), tileProcessingTimeout);
          signal?.addEventListener('abort', onAbort, {once: true});
          if (signal?.aborted) {onAbort(); return;}
          cloned.blob().then(blob => {
            if (settled) {return;}
            posted = true;
            window.postMessage({
              source: 'blue-marble', endpoint: endpointName, blobID, blobData: blob,
              requestSequence, revision
            }, window.location.origin);
          }).catch(() => finish());
        });
      }

      completeRefreshRequest();
      return response; // Returns the original response
    };
  }

  let spyCodeFetch = buildFetchHook(window.fetch);
  window.fetch = spyCodeFetch;

  // Keep re-wrapping window.fetch briefly after load if another Wplace userscript overwrites it.
  if (typeof setInterval == 'function' && typeof clearInterval == 'function') {
    const mercyPeriodMs = 5000;
    const wrappedFetches = new WeakSet([spyCodeFetch]);
    const fetchWatchdogID = setInterval(() => {
      const currentFetch = window.fetch;
      if (currentFetch === spyCodeFetch || typeof currentFetch != 'function' || wrappedFetches.has(currentFetch)) {return;}
      console.warn(`%c${name}%c: Another window.fetch hook was detected; chaining Chromora's fetch hook over it.`, consoleStyle, '');
      spyCodeFetch = buildFetchHook(currentFetch);
      wrappedFetches.add(spyCodeFetch);
      window.fetch = spyCodeFetch;
    }, 100);
    const stopFetchWatchdog = () => {
      setTimeout(() => clearInterval(fetchWatchdogID), mercyPeriodMs);
    };
    if (document.readyState === 'complete') {
      stopFetchWatchdog();
    } else if (typeof window.addEventListener == 'function') {
      window.addEventListener('load', stopFetchWatchdog, {once: true});
    }
  }
}, {
  ["matching"]: paintSelectedIcon,
  ["template"]: paintAllIcon
});

// Imports the CSS file from dist folder on github
const cssOverlay = GM_getResourceText("CSS-BM-File");
GM_addStyle(cssOverlay);

// The build embeds the monospace fallback font locally; UI typography inherits Wplace's live fonts.
const bundledFontStyles = 'chromoraFontInjectionPoint';
if (bundledFontStyles.includes('@font-face')) {GM_addStyle(bundledFontStyles);}

function readStoredJSON(key, fallback = {}) {
  try {
    const storedValue = GM_getValue(key, JSON.stringify(fallback));
    const parsedValue = typeof storedValue == 'string' ? JSON.parse(storedValue) : storedValue;
    return parsedValue && typeof parsedValue == 'object' ? parsedValue : structuredClone(fallback);
  } catch (error) {
    consoleWarn(`Could not parse userscript storage "${key}".`, error);
    return structuredClone(fallback);
  }
}

const userSettings = readStoredJSON('bmUserSettings'); // Loads the user settings
const hasLegacyTelemetrySettings = Object.hasOwn(userSettings, 'telemetry') || Object.hasOwn(userSettings, 'uuid');
delete userSettings['telemetry'];
delete userSettings['uuid'];
const runtimeMarkerID = 'bm-userscript-runtime';
const existingRuntimeMarker = document.querySelector('meta[data-blue-marble-runtime]');
const shouldInitializeRuntime = !existingRuntimeMarker;

if (!shouldInitializeRuntime) {
  consoleWarn(`%c${name}%c: A userscript runtime is already active; skipping duplicate initialization.`, consoleStyle, '');
}

if (shouldInitializeRuntime) {
void (async () => {
let runtimeMarker = null;
let activeWindowMain = null;
let activeSettingsManager = null;
let stopSpontaneousResponseListener = null;
let stopBlackObserver = null;
let stopPaintAreaSelectionBridge = null;
let stopTemplateStorageSync = null;

try {

if (hasLegacyTelemetrySettings) {
  try {
    await GM.setValue('bmUserSettings', JSON.stringify(userSettings));
  } catch (error) {
    consoleWarn('Could not remove legacy telemetry settings.', error);
  }
}

// CONSTRUCTORS
const observers = new Observers(); // Constructs a new Observers object
const windowMain = new WindowMain(name, version); // Constructs a new Overlay object for the main overlay
activeWindowMain = windowMain;
const templateManager = new TemplateManager(name, version); // Constructs a new TemplateManager object
const apiManager = new ApiManager(templateManager); // Constructs a new ApiManager object
const settingsManager = new SettingsManager(name, version, userSettings); // Constructs a new SettingsManager
activeSettingsManager = settingsManager;

windowMain.setSettingsManager(settingsManager); // Sets the settings manager
windowMain.setApiManager(apiManager); // Sets the API manager

templateManager.setWindowMain(windowMain);
templateManager.setSettingsManager(settingsManager); // Sets the settings manager
stopPaintAreaSelectionBridge = templateManager.startPaintAreaSelectionBridge();

const storageTemplates = readStoredJSON('bmTemplates');

runtimeMarker = document.createElement('meta');
runtimeMarker.id = runtimeMarkerID;
runtimeMarker.dataset['version'] = version;
runtimeMarker.dataset['blueMarbleRuntime'] = 'true';
runtimeMarker.dataset['runtimeState'] = 'initializing';
document.documentElement.appendChild(runtimeMarker);


await initializeBlueMarble();
runtimeMarker.dataset['runtimeState'] = 'ready';

async function initializeBlueMarble() {
  stopSpontaneousResponseListener = apiManager.spontaneousResponseListener(windowMain);
  let templateImportError = null;
  let templateImportWarning = null;
  try {
    await templateManager.importJSON(storageTemplates); // Loads the templates
    if (templateManager.getTemplateStatisticsState() == 'degraded') {
      templateImportWarning = 'Some stored templates were damaged and could not be loaded.';
    }
  } catch (error) {
    templateImportError = error;
    console.error('Blue Marble: Could not import stored templates.', error);
  }
  stopTemplateStorageSync = templateManager.startTemplateStorageSync();
  await waitForDOMReady();

  windowMain.buildWindow(); // Builds the main Blue Marble window
  windowMain.buildWindowFilter({'respectSavedVisibility': true}); // Restores the Color Filter window only if it was open before reload
  windowMain.buildWindowTemplates({respectSavedVisibility: true});
  settingsManager.buildWindow({respectSavedVisibility: true});

  if (templateImportError) {
    windowMain.handleDisplayError(`Stored templates could not be loaded: ${templateImportError instanceof Error ? templateImportError.message : String(templateImportError)}`);
  } else if (templateImportWarning) {
    windowMain.handleDisplayError(templateImportWarning);
  }

  apiManager.applyCachedUserData(windowMain); // Hydrates the UI from the earliest cached /me response if it exists
  void apiManager.requestCurrentUserData(windowMain); // Ensures the main window gets current /me data even if startup missed it

  stopBlackObserver = observeBlack(); // Observes the black palette color

  consoleLog(`%c${name}%c (${version}) userscript has loaded!`, 'color: cornflowerblue;', '');
}

/** Observe the black color, and add the "Move" button.
 * @since 0.66.3
 */
function observeBlack() {
  const observer = new MutationObserver((mutations, observer) => {

    const black = document.querySelector('#color-1'); // Attempt to retrieve the black color element for anchoring

    if (!black) {return;} // Black color does not exist yet. Kills iteself

    let move = document.querySelector('#bm-button-move'); // Tries to find the move button

    // If the move button does not exist, we make a new one
    if (!move) {
      move = document.createElement('button');
      move.id = 'bm-button-move';
      move.textContent = 'Move ↑';
      move.dataset['screenPosition'] = 'bottom';
      move.className = 'btn btn-soft';
      move.onclick = function() {
        let paletteWindowVisible = null;
        try {paletteWindowVisible = this.closest('div:has(dialog):not(:has([id="map"]))');} catch {}
        const roundedBox = paletteWindowVisible || this.parentNode?.parentNode?.parentNode?.parentNode;
        if (!roundedBox) {return;}
        let paletteContainer = null;
        try {paletteContainer = roundedBox.closest('div:is([class~="bottom-0"], [class~="top-0"])');} catch {}
        paletteContainer = paletteContainer || roundedBox.parentNode;
        const shouldMoveUp = this.dataset['screenPosition'] !== 'top' && this.textContent == 'Move ↑';
        if (paletteContainer) {
          paletteContainer.className = paletteContainer.className.replace(shouldMoveUp ? 'bottom' : 'top', shouldMoveUp ? 'top' : 'bottom');
        }
        roundedBox.style.borderTopLeftRadius = shouldMoveUp ? '0px' : 'var(--radius-box)';
        roundedBox.style.borderTopRightRadius = shouldMoveUp ? '0px' : 'var(--radius-box)';
        roundedBox.style.borderBottomLeftRadius = shouldMoveUp ? 'var(--radius-box)' : '0px';
        roundedBox.style.borderBottomRightRadius = shouldMoveUp ? 'var(--radius-box)' : '0px';
        this.dataset['screenPosition'] = shouldMoveUp ? 'top' : 'bottom';
        this.textContent = shouldMoveUp ? 'Move ↓' : 'Move ↑';
      };

      // Attempts to find the "Paint Pixel" element for anchoring
      const paintPixelContainer = black.parentNode?.parentNode?.parentNode?.parentNode;
      const paintPixel = paintPixelContainer?.querySelector('h2');

      paintPixel?.parentNode?.appendChild(move); // Adds the move button
    }
  });

  if (document.body) {observer.observe(document.body, { childList: true, subtree: true });}
  return () => observer.disconnect();
}

} catch (error) {
  stopBlackObserver?.();
  stopSpontaneousResponseListener?.();
  stopPaintAreaSelectionBridge?.();
  stopTemplateStorageSync?.();
  activeWindowMain?.dispose();
  activeSettingsManager?.dispose();
  document.getElementById(activeWindowMain?.windowID)?.remove();
  runtimeMarker?.remove();
  console.error('Blue Marble: Runtime initialization failed.', error);
}
})();
}
