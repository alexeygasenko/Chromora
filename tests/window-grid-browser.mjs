import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const modulePath = process.env.PLAYWRIGHT_MODULE || process.env.AUDIT_PLAYWRIGHT_MODULE;
const {chromium} = modulePath ? await import(pathToFileURL(modulePath)) : await import('playwright');
const bundle = await build({stdin: {contents: `
  export {default as SettingsManager} from './src/settingsManager.js';
  export {default as WindowMain} from './src/WindowMain.js';
  export {default as WindowTemplateCoordinates} from './src/WindowTemplateCoordinates.js';`, resolveDir: root},
  bundle: true, write: false, format: 'iife', globalName: 'UI', loader: {'.png': 'dataurl'}, logLevel: 'silent'});
const css = (await Promise.all((await fs.readdir(path.join(root, 'src'))).filter(name => name.endsWith('.css')).sort()
  .map(name => fs.readFile(path.join(root, 'src', name), 'utf8')))).join('\n');

function checkRects(rects, width, height) {
  for (const rect of rects) {
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= width && rect.y + rect.height <= height, JSON.stringify(rect));
    for (const field of ['x', 'y', 'width', 'height']) {assert.equal(rect[field] % 50, 0, `${field} must be snapped`);}
  }
  for (let a = 0; a < rects.length; a++) {for (let b = a + 1; b < rects.length; b++) {
    const r = rects[a], s = rects[b];
    if (['bm-window-settings', 'bm-window-filter'].includes(r.id) && ['bm-window-settings', 'bm-window-filter'].includes(s.id)) {continue;}
    assert.ok(r.x + r.width <= s.x || s.x + s.width <= r.x || r.y + r.height <= s.y || s.y + s.height <= r.y,
      JSON.stringify([r, s]));
  }}
}

for (const motion of ['reduce', 'no-preference']) {
test(`workspace grid edits, adapts, and restores without losing preferences (${motion})`, async () => {
  const browser = await chromium.launch({headless: true, ...(process.platform === 'win32' ? {channel: 'msedge'} : {})});
  try {
    const context = await browser.newContext({viewport: {width: 1600, height: 1000}, reducedMotion: motion});
    await context.route('**/*', route => route.request().url() === 'http://localhost:8768/'
      ? route.fulfill({contentType: 'text/html', body: '<!doctype html><html><body></body></html>'}) : route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    async function boot(json = '{}') {
      await page.addStyleTag({content: `*,::before,::after{box-sizing:border-box}body{margin:0} ${css}`});
      await page.addScriptTag({content: bundle.outputFiles[0].text});
      await page.evaluate(json => {
        window.storage = new Map([['bmUserSettings', json]]);
        window.GM_getValue = (key, fallback) => storage.get(key) ?? fallback;
        window.GM = {setValue: async (key, value) => storage.set(key, value)};
        window.settings = new UI.SettingsManager('Chromora', 'test', JSON.parse(json));
        window.manager = {tileSize: 1000, templatesArray: [], shouldFilterColor: new Map(),
          getTemplateStatisticsState: () => 'ready', onTemplatesChanged: () => () => {},
          paletteBM: {palette: [{id: 1, name: 'Red', rgb: [255, 0, 0], premium: false}]}};
        window.main = new UI.WindowMain('Chromora', 'test');
        main.setSettingsManager(settings); main.setApiManager({templateManager: manager});
        main.buildWindow(); main.buildWindowTemplates(); settings.buildWindow(); main.buildWindowFilter();
      }, json);
      await settle();
    }
    async function settle() {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
      await page.waitForFunction(() => !document.querySelector('.bm-window-motion'));
      await page.evaluate(() => settings.saveUserStorageNow());
    }
    const preferences = () => page.evaluate(() => structuredClone(settings.userSettings.gridLayout));
    const rects = () => page.locator('.bm-grid-window').evaluateAll(elements => elements.map(element => {
      const {x, y, width, height} = element.getBoundingClientRect(); return {id: element.id, x, y, width, height};
    }));
    await page.goto('http://localhost:8768/'); await boot();
    await page.evaluate(() => settings.setTheme('aero'));
    await page.getByRole('button', {name: 'Arrange windows', exact: true}).click(); await settle();
    assert.equal(await page.getByRole('button', {name: 'Arrange windows'}).getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.bm-grid-window').count(), 4);
    checkRects(await rects(), 1600, 1000);

    // Both keyboard and real pointer gestures use the same 50 px cells.
    const mainSelector = '#bm-window-main';
    await page.locator(`${mainSelector} .bm-dragbar`).focus();
    await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight'); await settle();
    assert.equal((await preferences()).windows.windowMain.x, 50);
    const title = await page.locator(`${mainSelector} .bm-dragbar-title-persistent`).boundingBox();
    await page.mouse.move(title.x + title.width / 2, title.y + title.height / 2); await page.mouse.down();
    await page.mouse.move(title.x + title.width / 2 + 74, title.y + title.height / 2 + 74, {steps: 6}); await page.mouse.up(); await settle();
    assert.equal((await preferences()).windows.windowMain.x, 100);
    assert.equal((await preferences()).windows.windowMain.y, 50);
    const beforeResize = (await preferences()).windows.windowMain;
    await page.locator(`${mainSelector} .bm-resize-corner`).focus();
    await page.keyboard.press('ArrowRight'); await settle();
    assert.equal((await preferences()).windows.windowMain.width, beforeResize.width + 50);
    const grip = await page.locator(`${mainSelector} .bm-resize-corner`).boundingBox();
    await page.mouse.move(grip.x + 8, grip.y + 8); await page.mouse.down();
    await page.mouse.move(grip.x + 82, grip.y + 82, {steps: 5}); await page.mouse.up(); await settle();
    assert.equal((await preferences()).windows.windowMain.width, beforeResize.width + 100);
    assert.equal((await preferences()).windows.windowMain.height, beforeResize.height + 50);
    checkRects(await rects(), 1600, 1000);

    // Cancelling a captured pointer rolls back the preview and restores selection.
    const beforeCancel = await preferences();
    const cancelTitle = await page.locator(`${mainSelector} .bm-dragbar-title-persistent`).boundingBox();
    await page.mouse.move(cancelTitle.x + 20, cancelTitle.y + 10); await page.mouse.down();
    await page.mouse.move(cancelTitle.x + 170, cancelTitle.y + 160);
    await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointercancel', {pointerId: 1})));
    await page.mouse.up(); await settle();
    assert.deepEqual(await preferences(), beforeCancel);
    assert.equal(await page.evaluate(() => document.body.style.userSelect), '');
    if (process.env.GRID_SCREENSHOT && motion === 'reduce') {await page.screenshot({path: process.env.GRID_SCREENSHOT});}

    await page.getByRole('button', {name: 'Finish arranging windows'}).click(); await settle();
    const saved = await preferences(); const largeRects = await rects();
    for (const viewport of [{width: 800, height: 600}, {width: 375, height: 667}, {width: 320, height: 480}]) {
      await page.setViewportSize(viewport); await settle();
      checkRects(await rects(), viewport.width, viewport.height);
      assert.deepEqual(await preferences(), saved, 'automatic fitting must not overwrite user layout');
    }
    if (process.env.GRID_SCREENSHOT && motion === 'reduce') {
      await page.screenshot({path: process.env.GRID_SCREENSHOT.replace(/\.png$/, '-small.png')});
    }
    const json = await page.evaluate(() => storage.get('bmUserSettings'));
    await page.reload(); await boot(json);
    checkRects(await rects(), 320, 480);
    assert.deepEqual(await preferences(), saved, 'reload at small size must preserve the large-screen layout');
    await page.setViewportSize({width: 1600, height: 1000}); await settle();
    assert.deepEqual(await rects(), largeRects, 'growing returns to the exact original grid projection');

    // Collapsing and hidden coordinate selection do not damage expanded geometry.
    await page.locator('#bm-window-filter .bm-dragbar button[data-button-status]').click(); await settle();
    checkRects(await rects(), 1600, 1000);
    assert.deepEqual(await preferences(), saved);
    await page.locator('#bm-window-filter .bm-dragbar button[data-button-status]').click(); await settle();
    await page.evaluate(() => {window.picker = new UI.WindowTemplateCoordinates(main, new File([], 'template.png')); picker.buildWindow();});
    assert.equal(await page.locator('#bm-window-main').isVisible(), false);
    await page.setViewportSize({width: 800, height: 600}); await settle();
    assert.deepEqual(await preferences(), saved);
    await page.getByRole('button', {name: 'Cancel', exact: true}).click(); await settle();
    checkRects(await rects(), 800, 600);
    await page.setViewportSize({width: 1600, height: 1000}); await settle();
    assert.deepEqual(await rects(), largeRects);
    // Horizontal filter CSS and theme sizing must obey the grid as well.
    await page.getByRole('button', {name: 'Switch to horizontal color layout'}).click(); await settle();
    checkRects(await rects(), 1600, 1000);
    assert.deepEqual(await preferences(), saved);
    await page.getByRole('button', {name: 'Close window "Templates"', exact: true}).click(); await settle();
    await page.getByRole('button', {name: 'Open templates', exact: true}).click(); await settle();
    checkRects(await rects(), 1600, 1000);
    assert.deepEqual(await preferences(), saved, 'closing and reopening keeps the same preferred rectangle');
    await page.getByRole('button', {name: 'Arrange windows', exact: true}).click(); await settle();
    await page.keyboard.press('Escape'); await settle();
    assert.equal(await page.locator('.bm-layout-toolbar').count(), 0);
    assert.deepEqual(errors, []);
    await page.evaluate(() => {main.dispose(); settings.dispose();});
    assert.equal(await page.locator('.bm-window, .bm-layout-toolbar').count(), 0);
    await context.close();
  } finally {await browser.close();}
});
}
