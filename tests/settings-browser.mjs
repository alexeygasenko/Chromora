// Real-browser settings interactions and live Wplace light/dark + Pixel/Legacy UI theme sync verification.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
const root = fileURLToPath(new URL('../', import.meta.url));
const modulePath = process.env.PLAYWRIGHT_MODULE;
const {chromium} = modulePath ? await import(pathToFileURL(modulePath)) : await import('playwright');
const bundle = await build({stdin: {contents: `export {default as SettingsManager} from './src/settingsManager.js';
  export {default as WindowMain} from './src/WindowMain.js';`, resolveDir: root},
  bundle: true, write: false, format: 'iife', globalName: 'UI', loader: {'.png': 'dataurl'}, logLevel: 'silent'});
const css = (await Promise.all((await fs.readdir(path.join(root, 'src'))).filter(file => file.endsWith('.css')).sort()
  .map(file => fs.readFile(path.join(root, 'src', file), 'utf8')))).join('\n');
const browser = await chromium.launch({headless: true, ...(process.platform === 'win32' ? {channel: 'msedge'} : {})});
let checks = 0;
try {
  for (const width of [1280, 375, 320]) {
    const context = await browser.newContext({viewport: {width, height: 980}, reducedMotion: 'reduce'});
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [], remoteRequests = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      if (route.request().url() === 'http://127.0.0.1:8766/') return route.fulfill({contentType: 'text/html', body: '<!doctype html><html data-theme="custom-winter" data-game-ui=""><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body></body></html>'});
      remoteRequests.push(route.request().url()); return route.abort();
    });
    await page.goto('http://127.0.0.1:8766/');
    await page.addStyleTag({content: `*,::before,::after{box-sizing:border-box}body{margin:0;min-height:100vh;background:#f2f7fe;font-family:sans-serif} ${css}`});
    await page.addScriptTag({content: bundle.outputFiles[0].text});
    await page.evaluate(() => {
      window.storage = new Map(); window.failStorage = false; window.deferStorage = null;
      window.GM_getValue = (key, fallback) => storage.get(key) ?? fallback;
      window.GM = {setValue: async (key, value) => {if (failStorage) throw new Error('Storage unavailable'); if (deferStorage) await deferStorage; storage.set(key, value);}};
      window.settings = new UI.SettingsManager('Chromora', '1.6.0', {theme: 'aero', flags: {}});
      window.changes = 0; settings.onRenderingSettingsChanged(() => changes++);
      settings.buildWindow();
    });
    await page.evaluate(() => settings.saveUserStorageNow());
    assert.equal(await page.evaluate(() => JSON.parse(storage.get('bmUserSettings')).theme), undefined, 'legacy theme key is stripped');
    assert.equal(await page.getByRole('radiogroup', {name: 'Interface theme'}).count(), 0, 'legacy theme picker is removed');
    checks += 2;
    assert.deepEqual(await page.evaluate(() => settings.userSettings.highlight), [[2, 0, 0]]);
    assert.equal(await page.locator('.bm-highlight-grid button[data-status="Incorrect"]').count(), 0);
    await page.getByRole('button', {name: 'Preset "Cross Shape"', exact: true}).click();
    await page.waitForFunction(() => storage.has('bmUserSettings'));
    assert.equal(await page.locator('.bm-highlight-grid button[data-status="Incorrect"]').count(), 4);
    assert.equal(await page.evaluate(() => JSON.parse(storage.get('bmUserSettings')).highlight.length), 5);
    await page.getByRole('button', {name: 'top left sub-pixel: disabled', exact: true}).click();
    assert.equal(await page.getByRole('button', {name: 'top left sub-pixel: incorrect', exact: true}).count(), 1);
    assert.equal(await page.evaluate(() => changes), 2);
    checks += 6;

    await page.getByRole('button', {name: 'Selected color area hotkey: Left Alt', exact: true}).click();
    await page.keyboard.press('Control');
    await page.waitForFunction(() => document.getElementById('bm-settings-status').textContent.includes('already used'));
    assert.equal(await page.evaluate(() => settings.userSettings.hotkeys.paintArea), 'AltLeft');
    assert.equal(await page.evaluate(() => document.body.classList.contains('bm-hotkey-recording')), false);
    await page.getByRole('button', {name: 'Selected color area hotkey: Left Alt', exact: true}).click();
    await page.evaluate(() => {window.deferStorage = new Promise(resolve => {window.releaseStorage = resolve;});});
    await page.keyboard.press('q');
    await page.waitForFunction(() => settings.userSettings.hotkeys.paintArea === 'KeyQ');
    await page.keyboard.press('w');
    assert.equal(await page.evaluate(() => settings.userSettings.hotkeys.paintArea), 'KeyQ', 'a slow save must not capture another key');
    assert.equal(await page.evaluate(() => document.body.classList.contains('bm-hotkey-recording')), false);
    await page.evaluate(() => {releaseStorage(); window.deferStorage = null;});
    checks += 5;

    // Live sync with Wplace <html data-theme> and <html data-standard-ui>.
    assert.equal(await page.evaluate(() => document.documentElement.dataset.chromoraTheme), 'light');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.chromoraUi), 'pixel');
    assert.equal(await page.locator('#bm-window-settings').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 255)');
    assert.equal(await page.locator('#bm-window-settings').evaluate(el => getComputedStyle(el).borderRadius), '0px');

    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await page.waitForFunction(() => document.documentElement.dataset.chromoraTheme === 'dark');
    assert.equal(await page.locator('#bm-window-settings').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(42, 48, 60)');

    await page.evaluate(() => document.documentElement.setAttribute('data-standard-ui', ''));
    await page.waitForFunction(() => document.documentElement.dataset.chromoraUi === 'standard');
    assert.equal(await page.locator('#bm-window-settings').evaluate(el => getComputedStyle(el).borderRadius), '16px');

    await page.evaluate(() => {
      document.documentElement.removeAttribute('data-standard-ui');
      document.documentElement.setAttribute('data-theme', 'custom-winter');
    });
    await page.waitForFunction(() => document.documentElement.dataset.chromoraTheme === 'light' && document.documentElement.dataset.chromoraUi === 'pixel');
    assert.equal(await page.locator('#bm-window-settings').evaluate(el => getComputedStyle(el).borderRadius), '0px');

    const rect = await page.locator('#bm-window-settings').boundingBox();
    assert.ok(rect.x >= 0 && rect.x + rect.width <= width + 1, `settings fits ${width}px: ${JSON.stringify(rect)}`);
    assert.deepEqual(remoteRequests, []);
    checks += 9;

    await page.evaluate(() => {failStorage = true;});
    await page.getByRole('button', {name: 'Preset "None"', exact: true}).click();
    await page.waitForFunction(() => document.getElementById('bm-settings-status').textContent === 'Storage unavailable');
    await page.getByLabel('Move window with arrow keys; Home resets its position', {exact: true}).focus();
    await page.keyboard.press('ArrowLeft');
    await page.evaluate(() => settings.userSettingsSavePromise.catch(() => {}));
    assert.deepEqual(errors, [], 'storage failure must be handled');
    await page.evaluate(() => {failStorage = false; settings.dispose();});
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await page.waitForTimeout(20);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.chromoraTheme), 'light', 'dispose disconnects Wplace theme observer');
    assert.equal(await page.locator('#bm-window-settings').count(), 0);
    assert.equal(await page.evaluate(() => settings.renderingSettingsListeners.size), 0);
    checks += 5;
    await context.close();
  }
  console.log(`Settings/Wplace-theme browser regression: ${checks} checks passed`);
} finally {await browser.close();}
