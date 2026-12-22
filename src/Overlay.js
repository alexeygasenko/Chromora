export const minimizeIconExpanded = '<svg class="bm-button-icon bm-button-icon-minimize" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 9.5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const minimizeIconCollapsed = '<svg class="bm-button-icon bm-button-icon-minimize" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9.5 7l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

import {getWindowLayout, layoutForWindow} from './WindowLayout.js';

const motionAnimations = new WeakMap();
const motionTiming = Object.freeze({
  fast: 180,
  window: 300,
  ease: 'cubic-bezier(.2, .8, .2, 1)',
  spring: 'cubic-bezier(.16, 1, .3, 1)'
});

function shouldReduceMotion() {
  return typeof window != 'undefined' && typeof window.matchMedia == 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function cancelMotion(element) {
  const animations = motionAnimations.get(element);
  animations?.forEach(animation => animation.cancel());
  motionAnimations.delete(element);
}

function startMotion(element, keyframes, options) {
  if (!element || shouldReduceMotion() || typeof element.animate != 'function') {return null;}

  cancelMotion(element);
  const animation = element.animate(keyframes, {fill: 'both', ...options});
  motionAnimations.set(element, new Set([animation]));
  void animation.finished.catch(() => {}).finally(() => {
    const animations = motionAnimations.get(element);
    animations?.delete(animation);
    if (!animations?.size) {motionAnimations.delete(element);}
  });
  return animation;
}

async function waitForMotion(animations) {
  await Promise.all(animations.filter(Boolean).map(animation => animation.finished.catch(() => {})));
}

function releaseMotion(animations) {
  animations.filter(Boolean).forEach(animation => animation.cancel());
}

/** The overlay builder for the Blue Marble script.
 * @description This class handles the overlay UI for the Blue Marble script.
 * @class Overlay
 * @since 0.0.2
 * @example
 * const overlay = new Overlay();
 * overlay.addDiv({ 'id': 'overlay' })
 *   .addDiv({ 'id': 'header' })
 *     .addHeader(1, {'textContent': 'Your Overlay'}).buildElement()
 *     .addP({'textContent': 'This is your overlay. It is versatile.'}).buildElement()
 *   .buildElement() // Marks the end of the header <div>
 *   .addHr().buildElement()
 * .buildOverlay(document.body);
 * // Output:
 * // (Assume <body> already exists in the webpage)
 * <body>
 *   <div id="overlay">
 *     <div id="header">
 *       <h1>Your Overlay</h1>
 *       <p>This is your overlay. It is versatile.</p>
 *     </div>
 *     <hr>
 *   </div>
 * </body>
*/
export default class Overlay {

  /** Constructor for the Overlay class.
   * @param {string} name - The name of the userscript
   * @param {string} version - The version of the userscript
   * @since 0.0.2
   * @see {@link Overlay}
   */
  constructor(name, version) {
    this.name = name; // Name of userscript
    this.version = version; // Version of userscript

    /** The API manager instance. Later populated when setApiManager is called @type {ApiManager} */
    this.apiManager = null;

    /** The Settings Manager instance. Later populated when setSettingsManager is called @type {SettingsManager} */
    this.settingsManager = null;
    

    this.overlay = null; // The overlay root DOM HTMLElement
    this.currentParent = null; // The current parent HTMLElement in the overlay
    this.parentStack = []; // Tracks the parent elements BEFORE the currentParent so we can nest elements
    this.windowResources = new Map();
    this.timerResources = new Map();
    this.persistentWindows = new WeakMap();
  }

  /** Releases windows, timers and global listeners owned by this builder. */
  dispose() {
    for (const [element] of this.windowResources) {
      this.releaseWindowResources(element);
      element.remove();
    }
    for (const timerID of this.timerResources.keys()) {clearInterval(timerID);}
    this.timerResources.clear();
  }

  /** Registers cleanup against the owning window, including direct DOM removal. */
  addWindowCleanup(element, cleanup) {
    let resources = this.windowResources.get(element);
    if (!resources) {
      resources = {cleanups: new Set(), returnFocus: document.activeElement};
      this.windowResources.set(element, resources);
      if (typeof MutationObserver == 'function' && element.parentNode) {
        const observer = new MutationObserver(() => {
          if (!element.isConnected) {this.releaseWindowResources(element);}
        });
        observer.observe(element.parentNode, {childList: true});
        resources.cleanups.add(() => observer.disconnect());
      }
    }
    resources.cleanups.add(cleanup);
  }

  releaseWindowResources(element) {
    const resources = this.windowResources.get(element);
    if (!resources) {return;}
    this.windowResources.delete(element);
    for (const cleanup of resources.cleanups) {cleanup();}
    for (const [timerID, {element: timer}] of this.timerResources) {
      if (element.contains(timer)) {
        clearInterval(timerID);
        this.timerResources.delete(timerID);
      }
    }
    if ((!document.activeElement || document.activeElement == document.body || element.contains(document.activeElement)) && resources.returnFocus?.isConnected) {
      resources.returnFocus.focus?.({preventScroll: true});
    }
  }

  /** Keeps the whole window within the viewport where its dimensions permit. */
  clampWindowPosition(element, x, y, rect = element.getBoundingClientRect()) {
    const margin = 8;
    return {
      x: Math.min(Math.max(margin, x), Math.max(margin, window.innerWidth - rect.width - margin)),
      y: Math.min(Math.max(margin, y), Math.max(margin, window.innerHeight - rect.height - margin))
    };
  }

  /** Populates the apiManager variable with the apiManager class.
   * @param {ApiManager} apiManager - The apiManager class instance
   * @since 0.41.4
   */
  setApiManager(apiManager) {this.apiManager = apiManager;}

  /** Populates the settingsManager variable with the settingsManager class.
   * @param {SettingsManager} settingsManager - The settingsManager class instance
   * @since 0.91.11
   */
  setSettingsManager(settingsManager) {this.settingsManager = settingsManager;}

  /** Restores an ordinary window's state after its content and layout are built.
   * Geometry owned by specialized windows (such as Color Filter) stays with them.
   */
  initializeWindowState(windowElement, {position = false, visibility = true, restorePosition} = {}) {
    const manager = this.settingsManager ?? (this.userSettings ? this : null);
    if (!windowElement || !manager?.userSettings || !this.windowStateKey) {return;}
    const state = manager.userSettings[this.windowStateKey] ??= {};
    this.persistentWindows.set(windowElement, {manager, state, position, visibility});
    if (visibility) {this.saveWindowState(windowElement, {isOpen: true});}

    const frame = requestAnimationFrame(async () => {
      if (!windowElement.isConnected || windowElement.classList.contains('bm-window-closing')) {return;}
      const button = windowElement.querySelector('.bm-dragbar button[data-button-status]');
      if (state.collapsed === true && button?.dataset['buttonStatus'] === 'expanded') {
        await this.handleMinimization(button, {animate: false, persist: false});
      }
      if (!windowElement.isConnected || windowElement.classList.contains('bm-window-closing')) {return;}
      const layout = getWindowLayout(manager);
      layout?.register(windowElement, this);
      if (layout?.enabled && layoutForWindow(windowElement)) {return;}
      restorePosition?.();
      if (position && Number.isFinite(state.x) && Number.isFinite(state.y)) {
        const clamped = this.clampWindowPosition(windowElement, state.x, state.y);
        windowElement.style.left = '0px';
        windowElement.style.top = '0px';
        windowElement.style.right = '';
        windowElement.style.transform = `translate3d(${clamped.x}px, ${clamped.y}px, 0)`;
        this.saveWindowState(windowElement, {x: clamped.x, y: clamped.y});
      }
    });
    this.addWindowCleanup(windowElement, () => cancelAnimationFrame(frame));
  }

  /** Saves user actions through the existing ordered storage queue. */
  saveWindowState(windowElement, changes = {}, savePosition = false) {
    const persistence = this.persistentWindows.get(windowElement);
    if (!persistence) {return;}
    const {manager, state, position} = persistence;
    if (savePosition && position && windowElement.isConnected && !layoutForWindow(windowElement)?.enabled) {
      const rect = windowElement.getBoundingClientRect();
      // Coordinate selection temporarily hides the other windows.
      if (rect.width && rect.height && !document.body.classList.contains('bm-template-coordinate-mode')) {
        const clamped = this.clampWindowPosition(windowElement, rect.left, rect.top, rect);
        changes = {...changes, x: clamped.x, y: clamped.y};
      }
    }
    if (!Object.entries(changes).some(([key, value]) => state[key] !== value)) {return;}
    Object.assign(state, changes);
    void Promise.resolve(manager.saveUserStorageNow?.()).catch(error => {
      console.error('Chromora: Could not save window state.', error);
      const status = windowElement.querySelector('#bm-settings-status');
      if (status) {status.textContent = error instanceof Error ? error.message : String(error);}
    });
  }

  /** Creates an element.
   * For **internal use** of the {@link Overlay} class.
   * @param {string} tag - The tag name as a string.
   * @param {Object.<string, any>} [properties={}] - The DOM properties of the element.
   * @returns {HTMLElement} HTML Element
   * @since 0.43.2
   */
  #createElement(tag, properties = {}, additionalProperties={}) {

    const element = document.createElement(tag); // Creates the element

    // If this is the first element made...
    if (!this.overlay) {
      this.overlay = element; // Declare it the highest overlay element
      this.currentParent = element;
    } else {
      this.currentParent?.appendChild(element); // ...else delcare it the child of the last element
      this.parentStack.push(this.currentParent);
      this.currentParent = element;
    }

    // For every passed in property (shared by all like-elements), apply the it to the element
    for (const [property, value] of Object.entries(properties)) {
      this.#applyAttribute(element, property, value);
    }

    // For every passed in additional property, apply the it to the element
    for (const [property, value] of Object.entries(additionalProperties)) {
      this.#applyAttribute(element, property, value);
    }
    
    return element;
  }

  /** Applies an attribute to an element
   * @param {HTMLElement} element - The element to apply the attribute to
   * @param {String} property - The name of the attribute to apply
   * @param {String} value - The value of the attribute
   * @since 0.88.136
   */
  #applyAttribute(element, property, value) {
    if (property == 'class') {
      element.classList.add(...value.split(/\s+/)); // converts `'foo bar'` to `'foo', 'bar'` which is accepted
    } else if (property == 'for') {
      element.htmlFor = value;
    } else if (property == 'tabindex') {
      element.tabIndex = Number(value);
    } else if (property == 'readonly') {
      element.readOnly = ((value == 'true') || (value == '1'));
    } else if (property == 'maxlength') {
      element.maxLength = Number(value);
    } else if (property.startsWith('data')) {
      element.dataset[
        property.slice(5).split('-').map(
          (part, i) => (i == 0) ? part : part[0].toUpperCase() + part.slice(1)
        ).join('')
      ] = value;
    } else if (property.startsWith('aria')) {
      element.setAttribute(property, value); // We can't do the solution for 'data', as 'aria-labelledby' would fail to apply
    } else {
      element[property] = value;
    }
  }

  /** Finishes building an element.
   * Call this after you are finished adding children.
   * If the element will have no children, call it anyways.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.43.2
   * @example
   * overlay
   *   .addDiv()
   *     .addHeader(1).buildElement() // Breaks out of the <h1>
   *     .addP().buildElement() // Breaks out of the <p>
   *   .buildElement() // Breaks out of the <div>
   *   .addHr() // Since there are no more elements, calling buildElement() is optional
   * .buildOverlay(document.body);
   */
  buildElement() {
    if (this.parentStack.length > 0) {
      this.currentParent = this.parentStack.pop();
    }
    return this;
  }

  /** Finishes building the overlay and displays it.
   * Call this when you are done chaining methods.
   * @param {HTMLElement} parent - The parent HTMLElement this overlay should be appended to as a child.
   * @since 0.43.2
   * @example
   * overlay
   *   .addDiv()
   *     .addP().buildElement()
   *   .buildElement()
   * .buildOverlay(document.body); // Adds DOM structure to document body
   * // <div><p></p></div>
   */
  buildOverlay(parent) {
    const overlay = this.overlay;
    parent?.appendChild(overlay);
    for (const resource of this.timerResources.values()) {
      if (overlay?.contains(resource.element)) {resource.mounted = true;}
    }

    if (overlay?.classList.contains('bm-window')) {
      this.handleWindowOpen(overlay);
    }

    // Resets the class-bound variables of this class instance back to default so overlay can be build again later
    this.overlay = null;
    this.currentParent = null;
    this.parentStack = [];
  }

  /** Adds a `div` to the overlay.
   * This `div` element will have properties shared between all `div` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `div` that are NOT shared between all overlay `div` elements. These should be camelCase.
   * @param {function(Overlay, HTMLDivElement):void} [callback=()=>{}] - Additional JS modification to the `div`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.43.2
   * @example
   * // Assume all <div> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addDiv({'id': 'foo'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <div id="foo" class="bar"></div>
   * </body>
   */
  addDiv(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <div> DOM properties

    const div = this.#createElement('div', properties, additionalProperties); // Creates the <div> element
    callback(this, div); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a `p` to the overlay.
   * This `p` element will have properties shared between all `p` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `p` that are NOT shared between all overlay `p` elements. These should be camelCase.
   * @param {function(Overlay, HTMLParagraphElement):void} [callback=()=>{}] - Additional JS modification to the `p`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.43.2
   * @example
   * // Assume all <p> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addP({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <p id="foo" class="bar">Foobar.</p>
   * </body>
   */
  addP(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <p> DOM properties

    const p = this.#createElement('p', properties, additionalProperties); // Creates the <p> element
    callback(this, p); // Runs any script passed in through the callback
    return this;
  }
  
  /** Adds a `small` to the overlay.
   * This `small` element will have properties shared between all `small` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `small` that are NOT shared between all overlay `small` elements. These should be camelCase.
   * @param {function(Overlay, HTMLElement):void} [callback=()=>{}] - Additional JS modification to the `small`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.55.8
   * @example
   * // Assume all <small> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addSmall({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <small id="foo" class="bar">Foobar.</small>
   * </body>
   */
  addSmall(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <small> DOM properties

    const small = this.#createElement('small', properties, additionalProperties); // Creates the <small> element
    callback(this, small); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a `span` to the overlay.
   * This `span` element will have properties shared between all `span` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `span` that are NOT shared between all overlay `span` elements. These should be camelCase.
   * @param {function(Overlay, HTMLSpanElement):void} [callback=()=>{}] - Additional JS modification to the `span`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.55.8
   * @example
   * // Assume all <span> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addSpan({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <span id="foo" class="bar">Foobar.</span>
   * </body>
   */
  addSpan(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <span> DOM properties

    const span = this.#createElement('span', properties, additionalProperties); // Creates the <span> element
    callback(this, span); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a `details` to the overlay.
   * This `details` element will have properties shared between all `details` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `details` that are NOT shared between all overlay `details` elements. These should be camelCase.
   * @param {function(Overlay, HTMLDetailsElement):void} [callback=()=>{}] - Additional JS modification to the `details`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.96
   * @example
   * // Assume all <details> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addDetails({'id': 'foo'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <details id="foo" class="bar"></details>
   * </body>
   */
  addDetails(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <details> DOM properties

    const details = this.#createElement('details', properties, additionalProperties); // Creates the <details> element
    callback(this, details); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a `summary` to the overlay.
   * This `summary` element will have properties shared between all `summary` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `summary` that are NOT shared between all overlay `summary` elements. These should be camelCase.
   * @param {function(Overlay, HTMLElement):void} [callback=()=>{}] - Additional JS modification to the `summary`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.96
   * @example
   * // Assume all <summary> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addSummary({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <summary id="foo" class="bar">Foobar.</summary>
   * </body>
   */
  addSummary(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <summary> DOM properties

    const summary = this.#createElement('summary', properties, additionalProperties); // Creates the <summary> element
    callback(this, summary); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a `img` to the overlay.
   * This `img` element will have properties shared between all `img` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `img` that are NOT shared between all overlay `img` elements. These should be camelCase.
   * @param {function(Overlay, HTMLImageElement):void} [callback=()=>{}] - Additional JS modification to the `img`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.43.2
   * @example
   * // Assume all <img> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addimg({'id': 'foo', 'src': './img.png'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <img id="foo" src="./img.png" class="bar">
   * </body>
   */
  addImg(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <img> DOM properties

    const img = this.#createElement('img', properties, additionalProperties); // Creates the <img> element
    callback(this, img); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a header to the overlay.
   * This header element will have properties shared between all header elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {number} level - The header level. Must be between 1 and 6 (inclusive)
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the header that are NOT shared between all overlay header elements. These should be camelCase.
   * @param {function(Overlay, HTMLHeadingElement):void} [callback=()=>{}] - Additional JS modification to the header.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.43.7
   * @example
   * // Assume all header elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addHeader(6, {'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <h6 id="foo" class="bar">Foobar.</h6>
   * </body>
   */
  addHeader(level, additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared header DOM properties

    const header = this.#createElement('h' + level, properties, additionalProperties); // Creates the header element
    callback(this, header); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a `hr` to the overlay.
   * This `hr` element will have properties shared between all `hr` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `hr` that are NOT shared between all overlay `hr` elements. These should be camelCase.
   * @param {function(Overlay, HTMLHRElement):void} [callback=()=>{}] - Additional JS modification to the `hr`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.43.7
   * @example
   * // Assume all <hr> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addhr({'id': 'foo'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <hr id="foo" class="bar">
   * </body>
   */
  addHr(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <hr> DOM properties

    const hr = this.#createElement('hr', properties, additionalProperties); // Creates the <hr> element
    callback(this, hr); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a `br` to the overlay.
   * This `br` element will have properties shared between all `br` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `br` that are NOT shared between all overlay `br` elements. These should be camelCase.
   * @param {function(Overlay, HTMLBRElement):void} [callback=()=>{}] - Additional JS modification to the `br`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.43.11
   * @example
   * // Assume all <br> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addbr({'id': 'foo'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <br id="foo" class="bar">
   * </body>
   */
  addBr(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <br> DOM properties

    const br = this.#createElement('br', properties, additionalProperties); // Creates the <br> element
    callback(this, br); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a `form` to the overlay.
   * This `form` element will have properties shared between all `form` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `form` that are NOT shared between all overlay `form` elements. These should be camelCase.
   * @param {function(Overlay, HTMLFormElement):void} [callback=()=>{}] - Additional JS modification to the `form`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.246
   * @example
   * // Assume all <form> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addForm({'id': 'foo'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <form id="foo" class="bar"></form>
   * </body>
   */
  addForm(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <form> DOM properties

    const form = this.#createElement('form', properties, additionalProperties); // Creates the <form> element
    callback(this, form); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a `fieldset` to the overlay.
   * This `fieldset` element will have properties shared between all `fieldset` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `fieldset` that are NOT shared between all overlay `fieldset` elements. These should be camelCase.
   * @param {function(Overlay, HTMLFieldSetElement):void} [callback=()=>{}] - Additional JS modification to the `fieldset`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.246
   * @example
   * // Assume all <fieldset> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addFieldset({'id': 'foo'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <fieldset id="foo" class="bar"></fieldset>
   * </body>
   */
  addFieldset(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <fieldset> DOM properties

    const fieldset = this.#createElement('fieldset', properties, additionalProperties); // Creates the <fieldset> element
    callback(this, fieldset); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a `legend` to the overlay.
   * This `legend` element will have properties shared between all `legend` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `legend` that are NOT shared between all overlay `legend` elements. These should be camelCase.
   * @param {function(Overlay, HTMLLegendElement):void} [callback=()=>{}] - Additional JS modification to the `legend`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.246
   * @example
   * // Assume all <legend> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addLegend({'id': 'foo', textContent: 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <legend id="foo" class="bar">
   *     "Foobar."
   *   </legend>
   * </body>
   */
  addLegend(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <legend> DOM properties

    const legend = this.#createElement('legend', properties, additionalProperties); // Creates the <legend> element
    callback(this, legend); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a checkbox to the overlay.
   * This checkbox element will have properties shared between all checkbox elements in the overlay.
   * You can override the shared properties by using a callback. Note: the checkbox element is inside a label element.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the checkbox that are NOT shared between all overlay checkbox elements. These should be camelCase.
   * @param {function(Overlay, HTMLLabelElement, HTMLInputElement):void} [callback=()=>{}] - Additional JS modification to the checkbox.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.43.10
   * @example
   * // Assume all checkbox elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addCheckbox({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <label>
   *     <input type="checkbox" id="foo" class="bar">
   *     "Foobar."
   *   </label>
   * </body>
   */
  addCheckbox(additionalProperties = {}, callback = () => {}) {

    const properties = {'type': 'checkbox'}; // Shared checkbox DOM properties

    // Stores the label content from the additional property
    const labelContent = {};

    // If the label content was passed in as 'textContent'...
    if (!!additionalProperties['textContent']) {

      // Store the information, then delete it from additionalProperties
      labelContent['textContent'] = additionalProperties['textContent'];
      delete additionalProperties['textContent']; // Deletes 'textContent' DOM property before adding the properties to the checkbox
    } else if (!!additionalProperties['innerHTML']) {
      // Else if the label content was passed in as 'innerHTML'...

      // Store the information, then delete it from additionalProperties
      labelContent['innerHTML'] = additionalProperties['innerHTML'];
      delete additionalProperties['textContent'];
    }

    const label = this.#createElement('label', labelContent); // Creates the label element
    const checkbox = this.#createElement('input', properties, additionalProperties); // Creates the checkbox element
    label.insertBefore(checkbox, label.firstChild); // Makes the checkbox the first child of the label (before the text content)
    this.buildElement(); // Signifies that we are done adding children to the checkbox
    callback(this, label, checkbox); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a label & select element to the overlay.
   * This select element will have properties shared between all select elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the checkbox that are NOT shared between all overlay select elements. These should be camelCase.
   * @param {function(Overlay, HTMLLabelElement, HTMLSelectElement):void} [callback=()=>{}] - Additional JS modification to the label/select elements.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.243
   * @example
   * // Assume all select elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addSelect({'id': 'foo', 'textContent': 'Foobar: '}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <label for="foo">
   *     "Foobar: "
   *   </label>
   *   <select id="foo" class="bar"></select>
   * </body>
   */
  addSelect(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared select DOM properties

    const label = this.#createElement('label', {'textContent': additionalProperties['textContent'] ?? '', 'for': additionalProperties['id'] ?? ''}); // Creates the label element
    delete additionalProperties['textContent']; // Deletes 'textContent' DOM property before adding the properties to the select
    this.buildElement(); // Signifies that we are done adding children to the label
    
    const select = this.#createElement('select', properties, additionalProperties); // Creates the select element
    callback(this, label, select); // Runs any script passed in through the callback
    return this;
  }

  /** Adds an option to the overlay.
   * This `option` element will have properties shared between all `option` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `option` that are NOT shared between all overlay `option` elements. These should be camelCase.
   * @param {function(Overlay, HTMLOptionElement):void} [callback=()=>{}] - Additional JS modification to the `option`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.244
   * @example
   * // Assume all <option> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addOption({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <option id="foo" class="bar">Foobar.</option>
   * </body>
   */
  addOption(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <option> DOM properties

    const option = this.#createElement('option', properties, additionalProperties); // Creates the <option> element
    callback(this, option); // Runs any script passed in through the callback
    return this;
  }

  /** Adds an ordered list to the overlay.
   * This `ol` element will have properties shared between all `ol` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `ol` that are NOT shared between all overlay `ol` elements. These should be camelCase.
   * @param {function(Overlay, HTMLOListElement):void} [callback=()=>{}] - Additional JS modification to the `ol`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.180
   * @example
   * // Assume all <ol> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addOl({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <ol id="foo" class="bar">Foobar.</ol>
   * </body>
   */
  addOl(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <ol> DOM properties

    const ol = this.#createElement('ol', properties, additionalProperties); // Creates the <ol> element
    callback(this, ol); // Runs any script passed in through the callback
    return this;
  }

  /** Adds an unordered list to the overlay.
   * This `ul` element will have properties shared between all `ul` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `ul` that are NOT shared between all overlay `ul` elements. These should be camelCase.
   * @param {function(Overlay, HTMLUListElement):void} [callback=()=>{}] - Additional JS modification to the `ul`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.180
   * @example
   * // Assume all <ul> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addUl({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <ul id="foo" class="bar">Foobar.</ul>
   * </body>
   */
  addUl(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <ul> DOM properties

    const ul = this.#createElement('ul', properties, additionalProperties); // Creates the <ul> element
    callback(this, ul); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a `menu` to the overlay.
   * This `menu` element will have properties shared between all `menu` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `menu` that are NOT shared between all overlay `menu` elements. These should be camelCase.
   * @param {function(Overlay, HTMLMenuElement):void} [callback=()=>{}] - Additional JS modification to the `menu`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.180
   * @example
   * // Assume all <menu> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addMenu({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <menu id="foo" class="bar">Foobar.</menu>
   * </body>
   */
  addMenu(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <menu> DOM properties

    const menu = this.#createElement('menu', properties, additionalProperties); // Creates the <menu> element
    callback(this, menu); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a list item to the overlay.
   * This `li` element will have properties shared between all `li` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `li` that are NOT shared between all overlay `li` elements. These should be camelCase.
   * @param {function(Overlay, HTMLLIElement):void} [callback=()=>{}] - Additional JS modification to the `li`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.180
   * @example
   * // Assume all <li> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addLi({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <li id="foo" class="bar">Foobar.</li>
   * </body>
   */
  addLi(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <li> DOM properties

    const li = this.#createElement('li', properties, additionalProperties); // Creates the <li> element
    callback(this, li); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a table to the overlay.
   * This `table` element will have properties shared between all `table` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `table` that are NOT shared between all overlay `table` elements. These should be camelCase.
   * @param {function(Overlay, HTMLTableElement):void} [callback=()=>{}] - Additional JS modification to the `table`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.180
   * @example
   * // Assume all <table> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addTable({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <table id="foo" class="bar">Foobar.</table>
   * </body>
   */
  addTable(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <table> DOM properties

    const table = this.#createElement('table', properties, additionalProperties); // Creates the <table> element
    callback(this, table); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a table caption to the overlay.
   * This `caption` element will have properties shared between all `caption` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `caption` that are NOT shared between all overlay `caption` elements. These should be camelCase.
   * @param {function(Overlay, HTMLTableCaptionElement):void} [callback=()=>{}] - Additional JS modification to the `caption`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.180
   * @example
   * // Assume all <caption> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addCaption({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <caption id="foo" class="bar">Foobar.</caption>
   * </body>
   */
  addCaption(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <caption> DOM properties

    const caption = this.#createElement('caption', properties, additionalProperties); // Creates the <caption> element
    callback(this, caption); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a table header to the overlay.
   * This `thead` element will have properties shared between all `thead` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `thead` that are NOT shared between all overlay `thead` elements. These should be camelCase.
   * @param {function(Overlay, HTMLTableSectionElement):void} [callback=()=>{}] - Additional JS modification to the `thead`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.180
   * @example
   * // Assume all <thead> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addThead({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <thead id="foo" class="bar">Foobar.</thead>
   * </body>
   */
  addThead(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <thead> DOM properties

    const thead = this.#createElement('thead', properties, additionalProperties); // Creates the <thead> element
    callback(this, thead); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a table body to the overlay.
   * This `tbody` element will have properties shared between all `tbody` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `tbody` that are NOT shared between all overlay `tbody` elements. These should be camelCase.
   * @param {function(Overlay, HTMLTableSectionElement):void} [callback=()=>{}] - Additional JS modification to the `tbody`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.180
   * @example
   * // Assume all <tbody> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addTbody({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <tbody id="foo" class="bar">Foobar.</tbody>
   * </body>
   */
  addTbody(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <tbody> DOM properties

    const tbody = this.#createElement('tbody', properties, additionalProperties); // Creates the <tbody> element
    callback(this, tbody); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a table footer to the overlay.
   * This `tfoot` element will have properties shared between all `tfoot` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `tfoot` that are NOT shared between all overlay `tfoot` elements. These should be camelCase.
   * @param {function(Overlay, HTMLTableSectionElement):void} [callback=()=>{}] - Additional JS modification to the `tfoot`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.180
   * @example
   * // Assume all <tfoot> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addTfoot({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <tfoot id="foo" class="bar">Foobar.</tfoot>
   * </body>
   */
  addTfoot(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <tfoot> DOM properties

    const tfoot = this.#createElement('tfoot', properties, additionalProperties); // Creates the <tfoot> element
    callback(this, tfoot); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a table row to the overlay.
   * This `tr` element will have properties shared between all `tr` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `tr` that are NOT shared between all overlay `tr` elements. These should be camelCase.
   * @param {function(Overlay, HTMLTableRowElement):void} [callback=()=>{}] - Additional JS modification to the `tr`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.180
   * @example
   * // Assume all <tr> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addTr({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <tr id="foo" class="bar">Foobar.</tr>
   * </body>
   */
  addTr(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <tfoot> DOM properties

    const tr = this.#createElement('tr', properties, additionalProperties); // Creates the <tr> element
    callback(this, tr); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a table header (label) cell to the overlay.
   * This `th` element will have properties shared between all `th` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `th` that are NOT shared between all overlay `th` elements. These should be camelCase.
   * @param {function(Overlay, HTMLTableCellElement):void} [callback=()=>{}] - Additional JS modification to the `th`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.180
   * @example
   * // Assume all <th> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addTh({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <th id="foo" class="bar">Foobar.</th>
   * </body>
   */
  addTh(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <th> DOM properties

    const th = this.#createElement('th', properties, additionalProperties); // Creates the <th> element
    callback(this, th); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a table data cell to the overlay.
   * This `td` element will have properties shared between all `td` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `td` that are NOT shared between all overlay `td` elements. These should be camelCase.
   * @param {function(Overlay, HTMLTableCellElement):void} [callback=()=>{}] - Additional JS modification to the `td`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.180
   * @example
   * // Assume all <td> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addTd({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <td id="foo" class="bar">Foobar.</td>
   * </body>
   */
  addTd(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <td> DOM properties

    const td = this.#createElement('td', properties, additionalProperties); // Creates the <td> element
    callback(this, td); // Runs any script passed in through the callback
    return this;
  }
  
  /** Adds a `button` to the overlay.
   * This `button` element will have properties shared between all `button` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `button` that are NOT shared between all overlay `button` elements. These should be camelCase.
   * @param {function(Overlay, HTMLButtonElement):void} [callback=()=>{}] - Additional JS modification to the `button`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.43.12
   * @example
   * // Assume all <button> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addButton({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <button id="foo" class="bar">Foobar.</button>
   * </body>
   */
  addButton(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <button> DOM properties

    const button = this.#createElement('button', properties, additionalProperties); // Creates the <button> element
    callback(this, button); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a help button to the overlay. It will have a "?" icon unless overridden in callback.
   * On click, the button will attempt to output the title to the output element (ID defined in Overlay constructor).
   * This `button` element will have properties shared between all `button` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `button` that are NOT shared between all overlay `button` elements. These should be camelCase.
   * @param {function(Overlay, HTMLButtonElement):void} [callback=()=>{}] - Additional JS modification to the `button`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.43.12
   * @example
   * // Assume all help button elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addButtonHelp({'id': 'foo', 'title': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <button id="foo" class="bar" title="Help: Foobar.">?</button>
   * </body>
   * @example
   * // Assume all help button elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addButtonHelp({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <button id="foo" class="bar" title="Help: Foobar.">?</button>
   * </body>
   */
  addButtonHelp(additionalProperties = {}, callback = () => {}) {

    const tooltip = additionalProperties['title'] ?? additionalProperties['textContent'] ?? 'Help: No info'; // Retrieves the tooltip

    // Makes sure the tooltip is stored in the title property
    delete additionalProperties['textContent'];
    additionalProperties['title'] = `Help: ${tooltip}`;

    // Shared help button DOM properties
    const properties = {
      'textContent': '?',
      'className': 'bm-help',
      'onclick': () => {
        this.updateInnerHTML(this.outputStatusId, tooltip);
      }
    };

    const help = this.#createElement('button', properties, additionalProperties); // Creates the <button> element
    callback(this, help); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a `input` to the overlay.
   * This `input` element will have properties shared between all `input` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `input` that are NOT shared between all overlay `input` elements. These should be camelCase.
   * @param {function(Overlay, HTMLInputElement):void} [callback=()=>{}] - Additional JS modification to the `input`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.43.13
   * @example
   * // Assume all <input> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addInput({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <input id="foo" class="bar">Foobar.</input>
   * </body>
   */
  addInput(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <input> DOM properties

    const input = this.#createElement('input', properties, additionalProperties); // Creates the <input> element
    callback(this, input); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a file input to the overlay with enhanced visibility controls.
   * This input element will have properties shared between all file input elements in the overlay.
   * Uses multiple hiding methods to prevent browser native text from appearing during minimize/maximize.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the file input that are NOT shared between all overlay file input elements. These should be camelCase.
   * @param {function(Overlay, HTMLDivElement, HTMLInputElement, HTMLButtonElement):void} [callback=()=>{}] - Additional JS modification to the file input.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.43.17
   * @example
   * // Assume all file input elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addInputFile({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <div>
   *     <input type="file" id="foo" class="bar" style="display: none"></input>
   *     <button>Foobar.</button>
   *   </div>
   * </body>
   */
  addInputFile(additionalProperties = {}, callback = () => {}) {
    
    const properties = {
      'type': 'file', 
      'tabindex': '-1',
      'aria-hidden': 'true'
    }; // Complete file input hiding to prevent native browser text interference
    const text = additionalProperties['textContent'] ?? ''; // Retrieves the text content

    delete additionalProperties['textContent']; // Deletes the text content before applying the additional properties to the file input

    const container = this.#createElement('div'); // Container for file input
    const input = this.#createElement('input', properties, additionalProperties); // Creates the file input
    this.buildElement(); // Signifies that we are done adding children to the file input
    const button = this.#createElement('button', {'textContent': text});
    this.buildElement(); // Signifies that we are done adding children to the button
    this.buildElement(); // Signifies that we are done adding children to the container
    
    button.addEventListener('click', () => {
      input.click(); // Clicks the file input
    });

    // Update button text when file is selected
    input.addEventListener('change', () => {
      button.style.maxWidth = `${button.offsetWidth}px`;
      if (input.files.length > 0) {
        button.textContent = input.files[0].name;
      } else {
        button.textContent = text;
      }
    });

    callback(this, container, input, button); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a `textarea` to the overlay.
   * This `textarea` element will have properties shared between all `textarea` elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the `textarea` that are NOT shared between all overlay `textarea` elements. These should be camelCase.
   * @param {function(Overlay, HTMLTextAreaElement):void} [callback=()=>{}] - Additional JS modification to the `textarea`.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.43.13
   * @example
   * // Assume all <textarea> elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addTextarea({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <textarea id="foo" class="bar">Foobar.</textarea>
   * </body>
   */
  addTextarea(additionalProperties = {}, callback = () => {}) {

    const properties = {}; // Shared <textarea> DOM properties

    const textarea = this.#createElement('textarea', properties, additionalProperties); // Creates the <textarea> element
    callback(this, textarea); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a dragbar `div` element to the overlay.
   * This dragbar element will have properties shared between all dragbar elements in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the dragbar that are NOT shared between all overlay dragbars. These should be camelCase.
   * @param {function(Overlay, HTMLDivElement):void} [callback=()=>{}] - Additional JS modification to the dragbar.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.145
   * @example
   * // Assume all dragbar elements have a shared class (e.g. {'className': 'bar'})
   * overlay.addDragbar({'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <div id="foo" class="bar">Foobar.</div>
   * </body>
   */
  addDragbar(additionalProperties = {}, callback = () => {}) {

    // Shared dragbar DOM properties
    const properties = {
      'class': 'bm-dragbar'
    };

    const dragbar = this.#createElement('div', properties, additionalProperties); // Creates the dragbar element
    callback(this, dragbar); // Runs any script passed in through the callback
    return this;
  }

  /** Adds a timer `time` element to the overlay.
   * This timer will countdown until it reaches the end date that was passed in.
   * Additionally, you can update the end date by changing the endDate dataset attribute on the element.
   * Timer elements are not localized. Output is HH:MM:SS with no units.
   * This timer will have properties shared between all timers in the overlay.
   * You can override the shared properties by using a callback.
   * @param {Date} [endDate=Date.now()] - The time to count down to.
   * @param {number} [updateInterval=500] - The time in milliseconds to update the display of the timer. Default is 500 milliseconds.
   * @param {Object.<string, any>} [additionalProperties={}] - The DOM properties of the timer that are NOT shared between all overlay timers. These should be camelCase.
   * @param {function(Overlay, HTMLTimeElement):void} [callback=()=>{}] - Additional JS modification to the timer.
   * @returns {Overlay} Overlay class instance (this)
   * @since 0.88.313
   * @example
   * // Assume all timers have a shared class (e.g. {'className': 'bar'})
   * overlay.addTimer(Date.now() + 2211632704000, 500, {'id': 'foo', 'textContent': 'Foobar.'}).buildOverlay(document.body);
   * // Output:
   * // (Assume <body> already exists in the webpage)
   * <body>
   *   <time id="bm-timer-dh8fhw80" class="bar" datetime="PT27H34M56S" data-end-date="1771749296000">27:34:56</div>
   * </body>
   */
  addTimer(endDate = Date.now(), updateInterval = 500, additionalProperties = {}, callback = () => {}) {

    const timerClass = 'bm-timer';

    // Use the provided ID attribute. Otherwise, generate a random one.
    // "Random" ID is 8 pseudo-random hexdecimal characters from a UUIDv4 string
    // The ID has a prefix that is equal to the bm-timer class, then a dash, then the random hexdecimal digits
    const timerID = additionalProperties?.['id'] || (timerClass + '-' + crypto.randomUUID().slice(0, 8));

    // Shared timer DOM properties
    const properties = {
      'class': timerClass
    }

    const timer = this.#createElement('time', properties, additionalProperties); // Creates the timer element
    timer.id = timerID; // Adds the ID to the timer
    timer.dataset['endDate'] = endDate; // Adds the end date to the timer

    // Creates the logic that keeps updating the timer
    const resource = {element: timer, mounted: false};
    const intervalID = setInterval(() => {

      // Kills the timer logic if the timer element does not exist in the main DOM tree
      if (!timer.isConnected) {
        if (resource.mounted) {
          clearInterval(intervalID);
          this.timerResources.delete(intervalID);
        }
        return;
      }
      resource.mounted = true;

      // Returns time remaining in seconds, or 0 seconds if timer has reached end time.
      // "Total" indicates it is the total time for that unit. E.g. 62 minutes is "62" minutes.
      const timeRemainingTotalMs = Math.max(timer.dataset['endDate'] - Date.now(), 0);
      const timeRemainingTotalSec = Math.floor(timeRemainingTotalMs / 1000);
      const timeRemainingTotalHr = Math.floor(timeRemainingTotalSec / 3600);
      
      // Remaining time in certain units.
      // "Only" indicates it is formatted in that unit. E.g. 62 minutes is "2" minutes.
      const timeRemainingOnlySec = Math.floor(timeRemainingTotalSec % 60);
      const timeRemainingOnlyMin = Math.floor((timeRemainingTotalSec % 3600) / 60);

      // Date-time string that is compliant with the HTML Standard for durations
      timer.setAttribute('datetime', `PT${timeRemainingTotalHr}H${timeRemainingOnlyMin}M${timeRemainingOnlySec}S`);
      // https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#valid-duration-string

      // Formats the timer as HH:MM:SS and displays it to the user
      timer.textContent = 
        String(timeRemainingTotalHr).padStart(2, '0') + ':' +
        String(timeRemainingOnlyMin).padStart(2, '0') + ':' +
        String(timeRemainingOnlySec).padStart(2, '0')
      ;
    }, updateInterval);
    this.timerResources.set(intervalID, resource);

    callback(this, timer); // Runs any script passed in through the callback
    return this;
  }

  /** Updates the inner HTML of the element.
   * The element is discovered by it's id.
   * If the element is an `input`, it will modify the value attribute instead.
   * @param {string} id - The ID of the element to change
   * @param {string} html - The HTML/text to update with
   * @param {boolean} [doSafe] - (Optional) Should `textContent` be used instead of `innerHTML` to avoid XSS? False by default
   * @since 0.24.2
   */
  updateInnerHTML(id, html, doSafe=false) {

    const element = document.getElementById(id.replace(/^#/, '')); // Retrieve the element from the 'id' (removed the '#')
    
    if (!element) {return;} // Kills itself if the element does not exist

    // Input elements don't have innerHTML, so we modify the value attribute instead
    if (element instanceof HTMLInputElement) {
      element.value = html;
      return;
    } 

    if (doSafe) {
      element.textContent = html; // Populate element with plain-text HTML/text
    } else {
      element.innerHTML = html; // Populate element with HTML/text
    }
  }

  /** Animates a newly-mounted window without changing its final visual state.
   * @param {HTMLElement} windowElement - Window that was added to the document
   * @since 0.99.0
   */
  handleWindowOpen(windowElement) {
    if (!windowElement) {return;}

    this.addWindowCleanup(windowElement, () => {});
    this.enableWindowDrawDepth(windowElement);
    if (!windowElement.hasAttribute('role')) {windowElement.setAttribute('role', 'dialog');}
    if (!windowElement.hasAttribute('aria-label') && !windowElement.hasAttribute('aria-labelledby')) {
      windowElement.setAttribute('aria-label', windowElement.querySelector('h1')?.textContent || this.name);
    }
    windowElement.tabIndex = -1;
    windowElement.focus({preventScroll: true});

    const content = windowElement.querySelector('.bm-window-content');
    const dragbar = windowElement.querySelector('.bm-dragbar');
    const clipRadius = getComputedStyle(windowElement).borderTopLeftRadius || '0px';
    windowElement.classList.add('bm-window-motion');

    const animations = [
      startMotion(windowElement, [
        {opacity: 0.32, clipPath: `inset(0 0 86% 0 round ${clipRadius})`},
        {opacity: 1, clipPath: `inset(0 0 0 0 round ${clipRadius})`}
      ], {duration: motionTiming.window, easing: motionTiming.spring}),
      startMotion(content, [
        {opacity: 0, transform: 'translateY(-10px) scaleY(.97)'},
        {opacity: 1, transform: 'translateY(0) scaleY(1)'}
      ], {duration: motionTiming.window, delay: 24, easing: motionTiming.spring}),
      startMotion(dragbar, [
        {opacity: 0.7, transform: 'translateY(-4px) scale(.985)'},
        {opacity: 1, transform: 'translateY(0) scale(1)'}
      ], {duration: 240, easing: motionTiming.spring})
    ];

    void waitForMotion(animations).then(() => {
      releaseMotion(animations);
      windowElement.classList.remove('bm-window-motion');
    });
  }

  /** Brings a workspace window to the front of the bounded Chromora window stack (z-index 9000..9008).
   * Keeps every workspace window strictly below the 50 px layout toolbar (9010) and coordinate picker (9200).
   * @param {HTMLElement} windowElement - Window to focus
   * @returns {number} Normalized draw depth (never NaN)
   * @since 1.5.1
   */
  bringWindowToFront(windowElement) {
    if (!windowElement?.isConnected || windowElement.id === 'bm-window-template-coordinates') {return 0;}
    const openWindows = [...document.querySelectorAll('body .bm-window[data-draw-depth]')]
      .filter(el => el.isConnected && el.id !== 'bm-window-template-coordinates' && !el.classList.contains('bm-window-closing'));

    if (!openWindows.includes(windowElement)) {openWindows.push(windowElement);}
    openWindows.sort((a, b) => {
      const da = Number.parseInt(a.dataset['drawDepth'] ?? '0', 10);
      const db = Number.parseInt(b.dataset['drawDepth'] ?? '0', 10);
      return (Number.isFinite(da) ? da : 0) - (Number.isFinite(db) ? db : 0);
    });

    const ordered = openWindows.filter(el => el !== windowElement);
    ordered.push(windowElement);

    const maxOffset = 8;
    const baseIndex = Math.max(0, ordered.length - 1 - maxOffset);
    ordered.forEach((el, index) => {
      const depth = Math.min(maxOffset, Math.max(0, index - baseIndex));
      el.dataset['drawDepth'] = String(depth);
      el.style.zIndex = String(9000 + depth);
    });
    return Number.parseInt(windowElement.dataset['drawDepth'] ?? '0', 10) || 0;
  }

  /** Attaches click/pointer-to-front stacking to a workspace window.
   * @param {HTMLElement} windowElement
   * @since 1.5.1
   */
  enableWindowDrawDepth(windowElement) {
    if (!windowElement || windowElement.id === 'bm-window-template-coordinates') {return;}
    this.bringWindowToFront(windowElement);
    const onPointerDown = () => {this.bringWindowToFront(windowElement);};
    windowElement.addEventListener('pointerdown', onPointerDown, true);
    this.addWindowCleanup(windowElement, () => {
      windowElement.removeEventListener('pointerdown', onPointerDown, true);
    });
  }

  /** Animates and removes a window.
   * @param {HTMLElement} windowElement - Window to remove
   * @returns {Promise<void>}
   * @since 0.99.0
   */
  async handleWindowClose(windowElement) {
    if (!windowElement?.isConnected) {return;}

    if (this.persistentWindows.get(windowElement)?.visibility) {
      this.saveWindowState(windowElement, {isOpen: false}, true);
    }

    const content = windowElement.querySelector('.bm-window-content');
    const dragbar = windowElement.querySelector('.bm-dragbar');
    const clipRadius = getComputedStyle(windowElement).borderTopLeftRadius || '0px';
    windowElement.classList.add('bm-window-motion', 'bm-window-closing');
    windowElement.setAttribute('aria-hidden', 'true');

    const animations = [
      startMotion(windowElement, [
        {opacity: 1, clipPath: `inset(0 0 0 0 round ${clipRadius})`},
        {opacity: 0, clipPath: `inset(0 0 88% 0 round ${clipRadius})`}
      ], {duration: 220, easing: motionTiming.ease}),
      startMotion(content, [
        {opacity: 1, transform: 'translateY(0) scaleY(1)'},
        {opacity: 0, transform: 'translateY(-8px) scaleY(.97)'}
      ], {duration: motionTiming.fast, easing: motionTiming.ease}),
      startMotion(dragbar, [
        {opacity: 1, transform: 'scale(1)'},
        {opacity: 0.72, transform: 'scale(.98)'}
      ], {duration: 200, easing: motionTiming.ease})
    ];

    await waitForMotion(animations);
    this.releaseWindowResources(windowElement);
    windowElement.remove();
    releaseMotion(animations);
  }

  /** Runs a compositor-only FLIP animation around a layout change.
   * @param {HTMLElement} element - Element whose bounds will change
   * @param {function():void} updateLayout - Synchronous DOM update
   * @param {Object} [options={}] - Animation options
   * @param {number} [options.duration] - Animation duration in milliseconds
   * @since 0.99.0
   */
  animateLayoutChange(element, updateLayout, options = {}) {
    if (!element || typeof updateLayout != 'function' || shouldReduceMotion()) {
      updateLayout?.();
      return;
    }

    const first = element.getBoundingClientRect();
    updateLayout();
    const last = element.getBoundingClientRect();
    if (!first.width || !first.height || !last.width || !last.height) {return;}

    const animation = startMotion(element, [
      {
        scale: `${first.width / last.width} ${first.height / last.height}`,
        transformOrigin: 'top left'
      },
      {scale: '1 1', transformOrigin: 'top left'}
    ], {duration: options.duration ?? 280, easing: motionTiming.spring});

    if (!animation) {return;}
    element.classList.add('bm-window-motion');
    void waitForMotion([animation]).then(() => {
      animation.cancel();
      element.classList.remove('bm-window-motion');
    });
  }

  /** Animates visible list items from their previous positions after a reorder.
   * @param {HTMLElement[]} elements - Items being reordered
   * @param {function():void} updateList - Synchronous DOM update
   * @since 0.99.0
   */
  animateListReorder(elements, updateList) {
    if (!Array.isArray(elements) || typeof updateList != 'function' || shouldReduceMotion()) {
      updateList?.();
      return;
    }

    if (elements[0]?.closest('.bm-window')?.classList.contains('bm-window-motion')) {
      updateList();
      return;
    }

    const viewport = elements[0]?.closest('.bm-scrollable')?.getBoundingClientRect()
      ?? elements[0]?.parentElement?.getBoundingClientRect();
    const isVisible = rect => rect.width > 0 && rect.height > 0 && (!viewport || (rect.bottom >= viewport.top && rect.top <= viewport.bottom && rect.right >= viewport.left && rect.left <= viewport.right));
    const first = new Map();

    for (const element of elements) {
      const rect = element.getBoundingClientRect();
      if (isVisible(rect)) {first.set(element, rect);}
    }

    updateList();

    for (const element of elements) {
      const previous = first.get(element);
      if (!previous) {continue;}
      const next = element.getBoundingClientRect();
      if (!isVisible(next)) {continue;}
      const deltaX = previous.left - next.left;
      const deltaY = previous.top - next.top;
      if (Math.abs(deltaX) < 0.5 && Math.abs(deltaY) < 0.5) {continue;}

      const animation = startMotion(element, [
        {translate: `${deltaX}px ${deltaY}px`},
        {translate: '0 0'}
      ], {duration: 260, easing: motionTiming.spring});
      if (animation) {void animation.finished.catch(() => {}).then(() => animation.cancel());}
    }
  }

  /** Gives a changed control group a short liquid settle animation.
   * @param {HTMLElement} element - Updated group
   * @since 0.99.0
   */
  animateStateChange(element) {
    const animation = startMotion(element, [
      {opacity: 0.76, scale: '.992 .985'},
      {opacity: 1, scale: '1 1'}
    ], {duration: 220, easing: motionTiming.spring});
    if (animation) {void animation.finished.catch(() => {}).then(() => animation.cancel());}
  }

  /** Handles the minimization logic for windows spawned by Blue Marble
   * @param {HTMLButtonElement} button - The UI button that triggered this minimization event
   * @since 0.88.142
  */
  async handleMinimization(button, {animate = true, persist = true} = {}) {

    if (button.disabled) {return;} // Don't minimize if the window is currently minimizing

    button.disabled = true; // Disables the button until the transition ends
    button.style.textDecoration = 'none'; // Disables the disabled button text decoration strikethrough line

    const window = button.closest('.bm-window'); // Get the window
    const dragbar = button.closest('.bm-dragbar'); // Get the dragbar
    const windowContent = window?.querySelector('.bm-window-content'); // Get the window content container
    const titleSlot = button.nextElementSibling; // Contains the minimized or persistent h1 element
    const persistentDragbarHeader = titleSlot?.querySelector('.bm-dragbar-title-persistent');
    const header = persistentDragbarHeader ?? windowContent?.querySelector('h1') ?? window?.querySelector('h1'); // Get the header

    if (!window || !dragbar || !windowContent) {
      button.disabled = false;
      button.style.textDecoration = '';
      return;
    }

    const motion = animate ? startMotion : () => null;
    if (persist) {
      this.saveWindowState(window, {collapsed: button.dataset['buttonStatus'] === 'expanded'});
    }

    const getCollapsedHeight = () => {
      const windowStyle = getComputedStyle(window);
      const toPixels = value => parseFloat(value) || 0;
      const extraHeight = windowStyle.boxSizing == 'border-box'
        ? toPixels(windowStyle.paddingTop) +
          toPixels(windowStyle.paddingBottom) +
          toPixels(windowStyle.borderTopWidth) +
          toPixels(windowStyle.borderBottomWidth)
        : 0;

      return Math.ceil(dragbar.getBoundingClientRect().height + extraHeight + 2);
    };

    window.parentElement.append(window); // Moves the window to the top

    const animateMinimizeIcon = () => {
      const icon = button.querySelector('svg');
      const animation = motion(icon, [
        {opacity: 0.3, transform: 'rotate(-28deg) scale(.72)'},
        {opacity: 1, transform: 'rotate(0) scale(1)'}
      ], {duration: 240, easing: motionTiming.spring});
      if (animation) {void animation.finished.catch(() => {}).then(() => animation.cancel());}
    };

    const collapsedHeight = getCollapsedHeight();
    window.classList.add('bm-window-motion');

    // If window content is open...
    if (button.dataset['buttonStatus'] == 'expanded') {
      // ...we want to close it
      
      // Logic for the transition animation to collapse the window
      window.dataset['widthBeforeMinimize'] = window.style.width;
      window.dataset['heightBeforeMinimize'] = window.style.height;
      window.dataset['minHeightBeforeMinimize'] = window.style.minHeight;
      const expandedRect = window.getBoundingClientRect();
      if (!window.style.width) {
        const style = getComputedStyle(window);
        const horizontalExtras = (parseFloat(style.paddingLeft) || 0) +
          (parseFloat(style.paddingRight) || 0) +
          (parseFloat(style.borderLeftWidth) || 0) +
          (parseFloat(style.borderRightWidth) || 0);
        const width = style.boxSizing == 'border-box' ? expandedRect.width : expandedRect.width - horizontalExtras;
        window.style.width = `${Math.max(0, width)}px`; // Keep collapsed dragbar width stable
      }
      
      // Makes a clone of the h1 element inside the window, and adds it to the dragbar
      const dragbarHeader1 = persistentDragbarHeader ?? header?.cloneNode(true) ?? document.createElement('h1');
      const dragbarHeader1Text = dragbarHeader1.textContent;
      if (!persistentDragbarHeader) {
        dragbarHeader1.classList.add('bm-dragbar-minimized-title');
        (titleSlot ?? dragbar).appendChild(dragbarHeader1);
      }
      
      button.innerHTML = minimizeIconCollapsed; // Swap button icon
      animateMinimizeIcon();
      button.dataset['buttonStatus'] = 'collapsed'; // Swap button status tracker
      button.ariaLabel = `Unminimize window "${dragbarHeader1Text}"`; // Screen reader label
      button.title = button.ariaLabel; // Tooltip label

      const clipBottom = Math.max(0, expandedRect.height - collapsedHeight);
      const clipRadius = getComputedStyle(window).borderTopLeftRadius || '0px';
      const animations = [
        motion(window, [
          {clipPath: `inset(0 0 0 0 round ${clipRadius})`},
          {clipPath: `inset(0 0 ${clipBottom}px 0 round ${clipRadius})`}
        ], {duration: motionTiming.window, easing: motionTiming.spring}),
        motion(windowContent, [
          {opacity: 1, transform: 'translateY(0) scaleY(1)'},
          {opacity: 0, transform: 'translateY(-10px) scaleY(.96)'}
        ], {duration: 220, easing: motionTiming.ease})
      ];

      await waitForMotion(animations);
      windowContent.hidden = true;
      windowContent.setAttribute('aria-hidden', 'true');
      window.classList.add('bm-window-collapsed');
      window.style.minHeight = '0px';
      if (window.dataset['heightBeforeMinimize'] || window.classList.contains('bm-windowed')) {
        const windowStyle = getComputedStyle(window);
        const height = windowStyle.boxSizing == 'border-box'
          ? collapsedHeight
          : Math.max(0, collapsedHeight - ((parseFloat(windowStyle.paddingTop) || 0) + (parseFloat(windowStyle.paddingBottom) || 0) + (parseFloat(windowStyle.borderTopWidth) || 0) + (parseFloat(windowStyle.borderBottomWidth) || 0)));
        window.style.height = `${height}px`;
      } else {
        window.style.height = '';
      }
      releaseMotion(animations);
    } else {
      // Else, the window is closed, and we want to open it

      // Deletes the h1 element inside the dragbar
      const dragbarHeader1 = dragbar.querySelector('.bm-dragbar-minimized-title')
        ?? dragbar.querySelector('.bm-dragbar-title-persistent')
        ?? dragbar.querySelector('h1')
        ?? document.createElement('h1');
      const dragbarHeader1Text = dragbarHeader1.textContent;
      if (dragbarHeader1.classList.contains('bm-dragbar-minimized-title')) {
        dragbarHeader1.remove();
      }

      // Logic for the transition animation to expand the window
      const collapsedRect = window.getBoundingClientRect();
      windowContent.hidden = false;
      windowContent.removeAttribute('aria-hidden');
      window.classList.remove('bm-window-collapsed');
      window.style.width = window.dataset['widthBeforeMinimize'] ?? ''; // Restores width to the pre-minimized value
      window.style.minHeight = window.dataset['minHeightBeforeMinimize'] ?? ''; // Restores resizable windows
      window.style.height = window.dataset['heightBeforeMinimize'] ?? ''; // Restores height to the pre-minimized value
      layoutForWindow(window)?.render();
      const expandedRect = window.getBoundingClientRect();

      button.innerHTML = minimizeIconExpanded; // Swap button icon
      animateMinimizeIcon();
      button.dataset['buttonStatus'] = 'expanded'; // Swap button status tracker
      button.ariaLabel = `Minimize window "${dragbarHeader1Text}"`; // Screen reader label
      button.title = button.ariaLabel; // Tooltip label

      const clipBottom = Math.max(0, expandedRect.height - collapsedRect.height);
      const clipRadius = getComputedStyle(window).borderTopLeftRadius || '0px';
      const animations = [
        motion(window, [
          {clipPath: `inset(0 0 ${clipBottom}px 0 round ${clipRadius})`},
          {clipPath: `inset(0 0 0 0 round ${clipRadius})`}
        ], {duration: motionTiming.window, easing: motionTiming.spring}),
        motion(windowContent, [
          {opacity: 0, transform: 'translateY(-10px) scaleY(.96)'},
          {opacity: 1, transform: 'translateY(0) scaleY(1)'}
        ], {duration: 260, delay: 30, easing: motionTiming.spring})
      ];

      await waitForMotion(animations);
      delete window.dataset['widthBeforeMinimize'];
      delete window.dataset['heightBeforeMinimize'];
      delete window.dataset['minHeightBeforeMinimize'];
      releaseMotion(animations);
    }

    window.classList.remove('bm-window-motion');
    button.disabled = false;
    button.style.textDecoration = '';
  }

  /** Handles dragging of the overlay.
   * Uses requestAnimationFrame for smooth animations and GPU-accelerated transforms.
   * Make sure to use the appropriate CSS selectors.
   * @param {string} moveMeSelector - The element to be moved
   * @param {string} iMoveThingsSelector - The drag handle element
   * @since 0.8.2
  */
  handleDrag(moveMeSelector, iMoveThingsSelector, options = {}) {

    // Retrieves the elements
    const moveMe = document.querySelector(moveMeSelector);
    const iMoveThings = document.querySelector(iMoveThingsSelector);
    const onEnd = detail => {
      this.saveWindowState(detail.element, {}, true);
      options?.onEnd?.(detail);
    };
    
    // What to do when one of the two elements are not found
    if (!moveMe || !iMoveThings) {
      this.handleDisplayError(`Can not drag! ${!moveMe ? 'moveMe' : ''} ${!moveMe && !iMoveThings ? 'and ' : ''}${!iMoveThings ? 'iMoveThings ' : ''}was not found!`);
      return; // Kills itself
    }

    let pointerID = null;
    let offsetX = 0;
    let offsetY = 0;
    let currentX = 0;
    let currentY = 0;
    let targetX = 0;
    let targetY = 0;
    let animationFrame = null;
    let previousUserSelect = '';
    let dragDimensions = null;

    const constrainTarget = () => {
      const position = this.clampWindowPosition(moveMe, targetX, targetY, dragDimensions);
      targetX = position.x;
      targetY = position.y;
    };
    const clampToViewport = () => {
      if (layoutForWindow(moveMe)?.enabled) {return;}
      if (!moveMe.isConnected) {return;}
      const rect = moveMe.getBoundingClientRect();
      if (!rect.width || !rect.height) {return;}
      const position = this.clampWindowPosition(moveMe, rect.left, rect.top, rect);
      if (position.x == rect.left && position.y == rect.top) {return;}
      moveMe.style.left = '0px';
      moveMe.style.top = '0px';
      moveMe.style.right = '';
      moveMe.style.transform = `translate3d(${position.x}px, ${position.y}px, 0)`;
    };
    clampToViewport();
    window.addEventListener('resize', clampToViewport);
    // Theme/font loading and dynamic content can change an auto-sized window
    // without changing the viewport. Recheck its bounds after those layout updates.
    const sizeObserver = typeof ResizeObserver == 'function' ? new ResizeObserver(() => {
      if (pointerID != null) {return;}
      clampToViewport();
    }) : null;
    sizeObserver?.observe(moveMe);
    this.addWindowCleanup(moveMe, () => {
      window.removeEventListener('resize', clampToViewport);
      sizeObserver?.disconnect();
      if (animationFrame != null) {cancelAnimationFrame(animationFrame);}
      if (pointerID != null) {document.body.style.userSelect = previousUserSelect;}
    });

    iMoveThings.tabIndex = 0;
    iMoveThings.setAttribute('aria-label', 'Move window with arrow keys; Home resets its position');
    iMoveThings.addEventListener('keydown', event => {
      if (event.target != iMoveThings) {return;}
      const directions = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
      const direction = directions[event.key];
      if (!direction && event.key != 'Home') {return;}
      event.preventDefault();
      const rect = moveMe.getBoundingClientRect();
      const step = event.shiftKey ? 50 : 10;
      const position = this.clampWindowPosition(moveMe,
        direction ? rect.left + direction[0] * step : 8,
        direction ? rect.top + direction[1] * step : 8, rect);
      moveMe.style.left = '0px';
      moveMe.style.top = '0px';
      moveMe.style.right = '';
      moveMe.style.transform = `translate3d(${position.x}px, ${position.y}px, 0)`;
      onEnd({element: moveMe, ...position});
    });

    const updatePosition = () => {
      animationFrame = null;
      if (pointerID == null) {return;}
      if (Math.abs(currentX - targetX) < 0.5 && Math.abs(currentY - targetY) < 0.5) {return;}

      currentX = targetX;
      currentY = targetY;
      moveMe.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
    };

    const schedulePositionUpdate = () => {
      if (animationFrame == null) {
        animationFrame = requestAnimationFrame(updatePosition);
      }
    };

    const endDrag = event => {
      if (pointerID == null || (event?.pointerId != null && event.pointerId != pointerID)) {return;}
      if (animationFrame != null) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
      }
      dragDimensions = moveMe.getBoundingClientRect();
      constrainTarget();
      currentX = targetX;
      currentY = targetY;
      moveMe.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;

      const completedPointerID = pointerID;
      pointerID = null;
      if (iMoveThings.hasPointerCapture?.(completedPointerID)) {
        iMoveThings.releasePointerCapture(completedPointerID);
      }
      document.body.style.userSelect = previousUserSelect;
      iMoveThings.classList.remove('bm-dragging');
      moveMe.classList.remove('bm-window-interacting');

      onEnd({element: moveMe, x: currentX, y: currentY});
    };

    iMoveThings.addEventListener('pointerdown', event => {
      if (pointerID != null || (event.pointerType == 'mouse' && event.button != 0)) {return;}
      if (event.target.closest('button, a, input, select, textarea, [role="button"]')) {return;}

      const rect = moveMe.getBoundingClientRect();
      dragDimensions = rect;
      pointerID = event.pointerId;
      offsetX = event.clientX - rect.left;
      offsetY = event.clientY - rect.top;
      currentX = rect.left;
      currentY = rect.top;
      targetX = currentX;
      targetY = currentY;

      moveMe.style.left = '0px';
      moveMe.style.top = '0px';
      moveMe.style.right = '';
      moveMe.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
      previousUserSelect = document.body.style.userSelect;
      document.body.style.userSelect = 'none';
      iMoveThings.classList.add('bm-dragging');
      moveMe.classList.add('bm-window-interacting');
      iMoveThings.setPointerCapture?.(pointerID);
      event.preventDefault();
    });

    iMoveThings.addEventListener('pointermove', event => {
      if (event.pointerId != pointerID) {return;}
      targetX = event.clientX - offsetX;
      targetY = event.clientY - offsetY;
      constrainTarget();
      schedulePositionUpdate();
    });

    iMoveThings.addEventListener('pointerup', endDrag);
    iMoveThings.addEventListener('pointercancel', endDrag);
    iMoveThings.addEventListener('lostpointercapture', endDrag);
  }

  /** Handles resizing of an overlay window from a resize handle.
   * @param {string} resizeMeSelector - The element to resize
   * @param {string} iResizeThingsSelector - The resize handle element
   * @param {Object} [options={}] - Resize options
   * @param {function(Object):void} [options.onEnd] - Callback after resize ends
   * @param {number|function():number} [options.minWidth] - Minimum width
   * @param {number|function():number} [options.minHeight] - Minimum height
   * @param {number|function():number} [options.maxWidth] - Maximum width
   * @param {number|function():number} [options.maxHeight] - Maximum height
   * @since 0.92.0
   */
  handleResize(resizeMeSelector, iResizeThingsSelector, options = {}) {

    const resizeMe = document.querySelector(resizeMeSelector);
    const iResizeThings = document.querySelector(iResizeThingsSelector);
    const onEnd = options?.onEnd ?? (() => {});

    if (!resizeMe || !iResizeThings) {
      this.handleDisplayError(`Can not resize! ${!resizeMe ? 'resizeMe' : ''} ${!resizeMe && !iResizeThings ? 'and ' : ''}${!iResizeThings ? 'iResizeThings ' : ''}was not found!`);
      return;
    }

    let pointerID = null;
    let startX = 0;
    let startY = 0;
    let startWidth = 0;
    let startHeight = 0;
    let currentWidth = 0;
    let currentHeight = 0;
    let targetWidth = 0;
    let targetHeight = 0;
    let animationFrame = null;
    let minimumWidth = 0;
    let minimumHeight = 0;
    let maximumWidth = 0;
    let maximumHeight = 0;

    const getMaximumWidth = () => {
      const maximumWidth = typeof options?.maxWidth == 'function' ? options.maxWidth() : options?.maxWidth;
      return Number.isFinite(maximumWidth) ? maximumWidth : window.innerWidth - 16;
    };
    const getMaximumHeight = () => {
      const maximumHeight = typeof options?.maxHeight == 'function' ? options.maxHeight() : options?.maxHeight;
      return Number.isFinite(maximumHeight) ? maximumHeight : window.innerHeight - 16;
    };
    const getMinimumWidth = () => {
      const minimumWidth = typeof options?.minWidth == 'function' ? options.minWidth() : options?.minWidth;
      return Number.isFinite(minimumWidth) ? minimumWidth : 200;
    };
    const getMinimumHeight = () => {
      const minimumHeight = typeof options?.minHeight == 'function' ? options.minHeight() : options?.minHeight;
      return Number.isFinite(minimumHeight) ? minimumHeight : 160;
    };

    const clamp = (value, minimum, maximum) => Math.min(Math.max(value, Math.min(minimum, maximum)), maximum);

    iResizeThings.tabIndex = 0;
    iResizeThings.setAttribute('role', 'button');
    iResizeThings.setAttribute('aria-label', 'Resize window with arrow keys');
    iResizeThings.addEventListener('keydown', event => {
      const directions = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
      const direction = directions[event.key];
      if (!direction || resizeMe.classList.contains('bm-window-collapsed')) {return;}
      event.preventDefault();
      const rect = resizeMe.getBoundingClientRect();
      const step = event.shiftKey ? 50 : 10;
      const width = clamp(rect.width + direction[0] * step, getMinimumWidth(), getMaximumWidth());
      const height = clamp(rect.height + direction[1] * step, getMinimumHeight(), getMaximumHeight());
      resizeMe.style.width = `${width}px`;
      resizeMe.style.height = `${height}px`;
      onEnd({element: resizeMe, width, height});
    });
    this.addWindowCleanup(resizeMe, () => {
      if (animationFrame != null) {cancelAnimationFrame(animationFrame);}
      if (pointerID != null) {document.body.style.userSelect = '';}
    });

    const updateSize = () => {
      animationFrame = null;
      if (pointerID == null) {return;}
      if (Math.abs(currentWidth - targetWidth) < 0.5 && Math.abs(currentHeight - targetHeight) < 0.5) {return;}

      currentWidth = targetWidth;
      currentHeight = targetHeight;
      resizeMe.style.width = `${currentWidth}px`;
      resizeMe.style.height = `${currentHeight}px`;
    };

    const scheduleSizeUpdate = () => {
      if (animationFrame == null) {
        animationFrame = requestAnimationFrame(updateSize);
      }
    };

    const startResize = event => {
      const rect = resizeMe.getBoundingClientRect();
      pointerID = event.pointerId;
      startX = event.clientX;
      startY = event.clientY;
      startWidth = rect.width;
      startHeight = rect.height;
      currentWidth = startWidth;
      currentHeight = startHeight;
      targetWidth = startWidth;
      targetHeight = startHeight;
      minimumWidth = getMinimumWidth();
      minimumHeight = getMinimumHeight();
      maximumWidth = getMaximumWidth();
      maximumHeight = getMaximumHeight();

      document.body.style.userSelect = 'none';
      iResizeThings.classList.add('bm-resizing');
      resizeMe.classList.add('bm-window-interacting');
      iResizeThings.setPointerCapture?.(pointerID);
    };

    const endResize = event => {
      if (pointerID == null || (event?.pointerId != null && event.pointerId != pointerID)) {return;}
      if (animationFrame != null) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
      }
      currentWidth = targetWidth;
      currentHeight = targetHeight;
      resizeMe.style.width = `${currentWidth}px`;
      resizeMe.style.height = `${currentHeight}px`;

      const completedPointerID = pointerID;
      pointerID = null;
      if (iResizeThings.hasPointerCapture?.(completedPointerID)) {
        iResizeThings.releasePointerCapture(completedPointerID);
      }
      document.body.style.userSelect = '';
      iResizeThings.classList.remove('bm-resizing');
      resizeMe.classList.remove('bm-window-interacting');

      onEnd({
        element: resizeMe,
        width: currentWidth,
        height: currentHeight
      });
    };

    iResizeThings.addEventListener('pointerdown', event => {
      if (pointerID != null || resizeMe.classList.contains('bm-window-collapsed') || (event.pointerType == 'mouse' && event.button != 0)) {return;}
      event.preventDefault();
      event.stopPropagation();
      startResize(event);
    });

    iResizeThings.addEventListener('pointermove', event => {
      if (event.pointerId != pointerID) {return;}
      targetWidth = clamp(startWidth + (event.clientX - startX), minimumWidth, maximumWidth);
      targetHeight = clamp(startHeight + (event.clientY - startY), minimumHeight, maximumHeight);
      scheduleSizeUpdate();
    });

    iResizeThings.addEventListener('pointerup', endResize);
    iResizeThings.addEventListener('pointercancel', endResize);
    iResizeThings.addEventListener('lostpointercapture', endResize);
  }

  /** Handles status reporting.
   * Outputs an info message to the console.
   * @param {string} text - The status text to display.
   * @since 0.58.4
   */
  handleDisplayStatus(text) {
    const consoleInfo = console.info; // Creates a copy of the console.info function
    consoleInfo(`${this.name}: ${text}`); // Outputs something like "ScriptName: text" as an info message to the console
  }

  /** Handles error reporting.
   * Outputs an error to the console.
   * @param {string} text - The error text to display.
   * @since 0.41.6
   */
  handleDisplayError(text) {
    const consoleError = console.error; // Creates a copy of the console.error function
    consoleError(`${this.name}: ${text}`); // Outputs something like "ScriptName: text" as an error message to the console
  }
}
