import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {chromium} from 'playwright';

const root = fileURLToPath(new URL('../', import.meta.url));
const bundle = await build({stdin: {contents: `export {default as SettingsManager} from './src/settingsManager.js';
  export {default as WindowMain} from './src/WindowMain.js';`, resolveDir: root},
  bundle: true, write: false, format: 'iife', globalName: 'UI', loader: {'.png': 'dataurl'}, logLevel: 'silent'});
const css = (await Promise.all((await fs.readdir(path.join(root, 'src'))).filter(name => name.endsWith('.css')).sort()
  .map(name => fs.readFile(path.join(root, 'src', name), 'utf8')))).join('\n');

test('Main fits stats and actions at 150 px; arrangement opens all windows and snaps fullscreen Filter', async () => {
  const browser = await chromium.launch({headless: true, ...(process.platform === 'win32' ? {channel: 'msedge'} : {})});
  try {
    const page = await browser.newPage({viewport: {width: 1600, height: 1000}, reducedMotion: 'reduce'});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.request().url() === 'http://localhost:8769/'
      ? route.fulfill({contentType: 'text/html', body: '<!doctype html><html><body></body></html>'}) : route.abort());
    await page.goto('http://localhost:8769/');
    await page.addStyleTag({content: `*,::before,::after{box-sizing:border-box}body{margin:0;background:#e0e5e7} ${css}`});
    await page.addScriptTag({content: bundle.outputFiles[0].text});
    await page.evaluate(() => {
      window.GM_getValue = (_key, fallback) => fallback;
      window.saved = null;
      window.GM = {setValue: async (_key, value) => {saved = value;}};
      window.settings = new UI.SettingsManager('Chromora', 'test', {windowFilter: {isOpen: false, mode: 'fullscreen'},
        gridLayout: {enabled: true, windows: {windowMain: {x: 0, y: 0, width: 400, height: 150}}}});
      const manager = {tileSize: 1000, templatesArray: [], shouldFilterColor: new Map(),
        getTemplateStatisticsState: () => 'ready', onTemplatesChanged: () => () => {},
        paletteBM: {palette: [{id: 1, name: 'Black', rgb: [0, 0, 0], premium: false}]}};
      window.main = new UI.WindowMain('Chromora', 'test');
      main.setSettingsManager(settings); main.setApiManager({templateManager: manager}); main.buildWindow();
    });
    const settle = async () => {
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
      await page.waitForFunction(() => !document.querySelector('.bm-window-motion'));
    };
    await settle();
    for (const mode of [
      {theme: 'custom-winter', standard: false},
      {theme: 'dark', standard: false},
      {theme: 'custom-winter', standard: true},
      {theme: 'dark', standard: true}
    ]) {
      for (const width of [400, 250, 200]) {
        await page.evaluate(({mode, width}) => {
          document.documentElement.setAttribute('data-theme', mode.theme);
          document.documentElement.toggleAttribute('data-standard-ui', mode.standard);
          settings.syncWplaceTheme();
          settings.userSettings.gridLayout.windows.windowMain.width = width;
          window.dispatchEvent(new Event('resize'));
          document.getElementById('bm-user-droplets').textContent = '195';
          document.getElementById('bm-user-nextlevel').textContent = '724 px';
          document.querySelector('#bm-window-main time').textContent = '80:50:33';
        }, {mode, width});
        await settle();
        const result = await page.locator('#bm-window-main').evaluate(element => {
          const root = element.getBoundingClientRect();
          const content = element.querySelector('.bm-window-content');
          const clipped = [...element.querySelectorAll('.bm-main-actions button, .bm-main-stat-value')].filter(control => {
            const rect = control.getBoundingClientRect();
            return rect.bottom > root.bottom - 2 || rect.right > root.right || rect.left < root.left;
          }).map(control => control.textContent);
          return {clipped, scrollHeight: content.scrollHeight, clientHeight: content.clientHeight};
        });
        const label = `${mode.theme}/${mode.standard ? 'standard' : 'pixel'}`;
        assert.deepEqual(result.clipped, [], `${label}/${width}: stats and buttons fit`);
        assert.ok(result.scrollHeight <= result.clientHeight + 1, `${label}/${width}: ${JSON.stringify(result)}`);
        if (process.env.MAIN_LAYOUT_PREVIEW && mode.theme === 'custom-winter' && !mode.standard && width === 400) {
          await page.locator('#bm-window-main').screenshot({path: process.env.MAIN_LAYOUT_PREVIEW});
        }
      }
    }
    assert.equal(await page.getByRole('button', {name: 'Arrange windows', exact: true}).count(), 0, 'separate grid button is removed');
    await page.getByRole('button', {name: 'Filter', exact: true}).click(); await settle();
    assert.equal(await page.locator('#bm-window-filter').evaluate(element => element.classList.contains('bm-windowed')), false);
    assert.equal(await page.evaluate(() => !!settings.userSettings.gridLayout.windows.windowFilterFullscreen), true);
    await page.locator('#bm-window-filter .bm-dragbar').focus();
    await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight'); await settle();
    const rectangle = await page.locator('#bm-window-filter').boundingBox();
    assert.equal(rectangle.x, 50);
    assert.equal(rectangle.y, 0);
    await page.locator('#bm-window-filter .bm-resize-corner').focus(); await page.keyboard.press('ArrowDown'); await settle();
    assert.equal((await page.locator('#bm-window-filter').boundingBox()).height % 50, 0);
    const fullPreference = await page.evaluate(() => structuredClone(settings.userSettings.gridLayout.windows.windowFilterFullscreen));
    await page.getByRole('button', {name: 'Close window "Color Filter"', exact: true}).click(); await settle();
    assert.equal(await page.locator('.bm-window').count(), 1);
    await page.evaluate(() => settings.saveUserStorageNow());
    assert.deepEqual(await page.evaluate(() => JSON.parse(saved).gridLayout.windows.windowFilterFullscreen), fullPreference);
    assert.equal(await page.evaluate(() => JSON.parse(saved).windowFilter.isOpen), false);
    await page.evaluate(() => {main.dispose(); settings.dispose();});
    assert.deepEqual(errors, []);
  } finally {await browser.close();}
});
