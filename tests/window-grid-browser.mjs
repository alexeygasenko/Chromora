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

function canOverlapIds(a, b) {
  return (a === 'bm-window-settings' && (b === 'bm-window-filter' || b === 'bm-window-templates'))
    || (b === 'bm-window-settings' && (a === 'bm-window-filter' || a === 'bm-window-templates'));
}

function checkRects(rects, width, height) {
  for (const rect of rects) {
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= width && rect.y + rect.height <= height, JSON.stringify(rect));
    for (const field of ['x', 'y', 'width', 'height']) {assert.equal(rect[field] % 50, 0, `${field} must be snapped`);}
  }
  for (let a = 0; a < rects.length; a++) {for (let b = a + 1; b < rects.length; b++) {
    const r = rects[a], s = rects[b];
    if (canOverlapIds(r.id, s.id)) {continue;}
    assert.ok(r.x + r.width <= s.x || s.x + s.width <= r.x || r.y + r.height <= s.y || s.y + s.height <= r.y,
      JSON.stringify([r, s]));
  }}
}

for (const motion of ['reduce', 'no-preference']) {
test(`always-on 50 px grid edits, resizes Filter both ways, overlaps Templates/Settings, and restores (${motion})`, async () => {
  const browser = await chromium.launch({headless: true, ...(process.platform === 'win32' ? {channel: 'msedge'} : {})});
  try {
    const context = await browser.newContext({viewport: {width: 1600, height: 1000}, reducedMotion: motion});
    await context.route('**/*', route => route.request().url() === 'http://localhost:8768/'
      ? route.fulfill({contentType: 'text/html', body: '<!doctype html><html data-theme="dark" data-game-ui=""><body></body></html>'}) : route.abort());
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
    }).sort((a, b) => a.id.localeCompare(b.id)));
    await page.goto('http://localhost:8768/'); await boot();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.chromoraTheme), 'dark');
    assert.equal(await page.getByRole('button', {name: 'Arrange windows', exact: true}).count(), 0);
    assert.equal(await page.locator('.bm-grid-window').count(), 4);
    checkRects(await rects(), 1600, 1000);

    // Vertical Color Filter has ONE scrollbar (no outer .bm-window-content overflow) and resizes down directly.
    const filterOverflow = await page.locator('#bm-window-filter > .bm-window-content').evaluate(el => getComputedStyle(el).overflowY);
    assert.equal(filterOverflow, 'hidden', 'vertical Color Filter must not spawn a second outer scrollbar');
    const filterBeforeDown = (await preferences()).windows.windowFilter;
    const filterGrip = await page.locator('#bm-window-filter .bm-resize-corner').boundingBox();
    assert.ok(filterGrip && filterGrip.width > 0, 'Color Filter resize corner is always visible');
    await page.mouse.move(filterGrip.x + 8, filterGrip.y + 8); await page.mouse.down();
    await page.mouse.move(filterGrip.x + 8, filterGrip.y + 108, {steps: 5}); await page.mouse.up(); await settle();
    assert.equal((await preferences()).windows.windowFilter.height, filterBeforeDown.height + 100, 'vertical Color Filter resizes downward directly');

    // Both keyboard and real pointer gestures snap immediately to 50 px cells without any mode toggle.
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

    // Templates can overlap Settings cleanly on the 50 px grid, and clicking Templates brings it to front.
    await page.evaluate(() => {
      settings.userSettings.gridLayout.windows.windowTemplates.x = 500;
      settings.userSettings.gridLayout.windows.windowTemplates.y = 300;
      settings.userSettings.gridLayout.windows.windowSettings.x = 550;
      settings.userSettings.gridLayout.windows.windowSettings.y = 300;
      window.dispatchEvent(new Event('resize'));
    });
    await settle();
    const tplRect = await page.locator('#bm-window-templates').boundingBox();
    const setRect = await page.locator('#bm-window-settings').boundingBox();
    assert.equal(tplRect.x, 500, 'Templates keeps its overlapping x coordinate');
    assert.equal(setRect.x, 550, 'Settings keeps its overlapping x coordinate');
    assert.ok(tplRect.x + tplRect.width > setRect.x, 'Templates genuinely overlaps Settings');
    await page.mouse.click(tplRect.x + 20, tplRect.y + 80);
    await settle();
    assert.ok(Number(await page.locator('#bm-window-templates').evaluate(el => getComputedStyle(el).zIndex))
      > Number(await page.locator('#bm-window-settings').evaluate(el => getComputedStyle(el).zIndex)),
      'clicking Templates brings it in front of Settings');

    // Cancelling a captured pointer rolls back the preview and restores selection.
    const beforeCancel = await preferences();
    const cancelTitle = await page.locator(`${mainSelector} .bm-dragbar-title-persistent`).boundingBox();
    await page.mouse.move(cancelTitle.x + 20, cancelTitle.y + 10); await page.mouse.down();
    await page.mouse.move(cancelTitle.x + 170, cancelTitle.y + 160);
    await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointercancel', {pointerId: 1})));
    await page.mouse.up(); await settle();
    assert.deepEqual(await preferences(), beforeCancel);
    assert.equal(await page.evaluate(() => document.body.style.userSelect), '');

    const saved = await preferences(); const largeRects = await rects();
    for (const viewport of [{width: 800, height: 600}, {width: 375, height: 667}, {width: 320, height: 480}]) {
      await page.setViewportSize(viewport); await settle();
      checkRects(await rects(), viewport.width, viewport.height);
      assert.deepEqual(await preferences(), saved, 'automatic fitting must not overwrite user layout');
    }
    const json = await page.evaluate(() => storage.get('bmUserSettings'));
    await page.reload(); await boot(json);
    checkRects(await rects(), 320, 480);
    assert.deepEqual(await preferences(), saved, 'reload at small size must preserve the large-screen layout');
    await page.setViewportSize({width: 1600, height: 1000}); await settle();
    assert.deepEqual(await rects(), largeRects, 'growing returns to the exact original grid projection');

    // Collapsing and expanding preserves geometry and uses sharp 0px clip-path in Pixel UI.
    await page.locator('#bm-window-filter .bm-dragbar button[data-button-status]').click(); await settle();
    checkRects(await rects(), 1600, 1000);
    assert.deepEqual(await preferences(), saved);
    await page.locator('#bm-window-filter .bm-dragbar button[data-button-status]').click(); await settle();
    assert.equal((await page.locator('#bm-window-filter').boundingBox()).height, saved.windows.windowFilter.height);
    await page.evaluate(() => {window.picker = new UI.WindowTemplateCoordinates(main, new File([], 'template.png')); picker.buildWindow();});
    assert.equal(await page.locator('#bm-window-main').isVisible(), false);
    await page.setViewportSize({width: 800, height: 600}); await settle();
    assert.deepEqual(await preferences(), saved);
    await page.getByRole('button', {name: 'Cancel', exact: true}).click(); await settle();
    checkRects(await rects(), 800, 600);
    await page.setViewportSize({width: 1600, height: 1000}); await settle();
    assert.deepEqual(await rects(), largeRects);

    // Horizontal Color Filter gets its own independent grid preference and resizes right directly.
    await page.getByRole('button', {name: 'Switch to horizontal color layout'}).click(); await settle();
    checkRects(await rects(), 1600, 1000);
    const horizBefore = (await preferences()).windows.windowFilterHorizontal;
    assert.ok(horizBefore && horizBefore.height === 200, `horizontal Filter uses crisp 200px default height: ${JSON.stringify(horizBefore)}`);
    const horizGrip = await page.locator('#bm-window-filter .bm-resize-corner').boundingBox();
    await page.mouse.move(horizGrip.x + 8, horizGrip.y + 8); await page.mouse.down();
    await page.mouse.move(horizGrip.x + 158, horizGrip.y + 8, {steps: 5}); await page.mouse.up(); await settle();
    assert.equal((await preferences()).windows.windowFilterHorizontal.width, horizBefore.width + 150, 'horizontal Color Filter resizes right directly');

    const tplAfterReload = await page.locator('#bm-window-templates').boundingBox();
    await page.mouse.click(tplAfterReload.x + 20, tplAfterReload.y + 80); await settle();
    await page.getByRole('button', {name: 'Close window "Templates"', exact: true}).click(); await settle();
    await page.getByRole('button', {name: 'Open templates', exact: true}).click(); await settle();
    checkRects(await rects(), 1600, 1000);
    assert.deepEqual(errors, []);
    await page.evaluate(() => {main.dispose(); settings.dispose();});
    assert.equal(await page.locator('.bm-window').count(), 0);
    await context.close();
  } finally {await browser.close();}
});
}
