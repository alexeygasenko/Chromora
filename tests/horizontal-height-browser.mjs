import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {chromium} from 'playwright';

const root = fileURLToPath(new URL('../', import.meta.url));
const bundle = await build({stdin: {contents: `export {default as WindowFilter} from './src/WindowFilter.js';`, resolveDir: root},
  bundle: true, write: false, format: 'iife', globalName: 'UI', loader: {'.png': 'dataurl'}, logLevel: 'silent'});
const css = (await Promise.all((await fs.readdir(path.join(root, 'src'))).filter(name => name.endsWith('.css')).sort()
  .map(name => fs.readFile(path.join(root, 'src', name), 'utf8')))).join('\n');

test('horizontal filter keeps its original cards and scroll aligned to the grid window bottom', async () => {
  const browser = await chromium.launch({headless: true, ...(process.platform === 'win32' ? {channel: 'msedge'} : {})});
  try {
    const page = await browser.newPage({viewport: {width: 1800, height: 900}, reducedMotion: 'reduce'});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setContent('<!doctype html><html><body></body></html>');
    await page.addStyleTag({content: `*,::before,::after{box-sizing:border-box}body{margin:0;background:#dce9ec} ${css}`});
    await page.addScriptTag({content: bundle.outputFiles[0].text});
    await page.evaluate(() => {
      window.settings = {userSettings: {flags: [], windowFilter: {colorLayout: 'horizontal', showUnused: true},
        gridLayout: {enabled: true, windows: {windowFilterHorizontal: {x: 0, y: 0, width: 1750, height: 200}}}}, saveUserStorageNow: async () => {}};
      const manager = {templatesArray: [], shouldFilterColor: new Map(), onTemplatesChanged: () => () => {}, getTemplateStatisticsState: () => 'ready'};
      window.filter = new UI.WindowFilter({name: 'Chromora', version: 'test', settingsManager: settings, apiManager: {templateManager: manager}});
      filter.buildWindowed('horizontal');
    });
    await page.waitForSelector('#bm-window-filter.bm-grid-window');
    for (const mode of [
      {theme: 'light', ui: 'pixel'},
      {theme: 'dark', ui: 'pixel'},
      {theme: 'light', ui: 'standard'},
      {theme: 'dark', ui: 'standard'}
    ]) {
      for (const height of [200, 250]) {
        await page.evaluate(({mode, height}) => {
          document.documentElement.dataset.chromoraTheme = mode.theme;
          document.documentElement.dataset.chromoraUi = mode.ui;
          settings.userSettings.gridLayout.windows.windowFilterHorizontal.height = height;
          window.dispatchEvent(new Event('resize'));
        }, {mode, height});
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
        const metrics = await page.evaluate(() => {
          const root = document.getElementById('bm-window-filter');
          const scroll = root.querySelector('.bm-scrollable');
          const list = document.getElementById('bm-filter-flex');
          return {gap: root.getBoundingClientRect().bottom - scroll.getBoundingClientRect().bottom,
            width: list.firstElementChild.getBoundingClientRect().width,
            horizontalScroll: scroll.scrollWidth > scroll.clientWidth,
            verticalScroll: scroll.scrollHeight > scroll.clientHeight + 1,
            scrollHeight: scroll.scrollHeight, clientHeight: scroll.clientHeight,
            listHeight: list.getBoundingClientRect().height,
            cardHeight: list.firstElementChild.getBoundingClientRect().height,
            colorHeight: list.firstElementChild.querySelector('.bm-filter-container-rgb').getBoundingClientRect().height,
            rows: getComputedStyle(list).gridTemplateRows.split(' ').length};
        });
        assert.ok(metrics.gap <= 10, `${mode.theme}/${mode.ui}/${height}: extra space below scrollbar: ${metrics.gap}`);
        assert.ok(metrics.width >= 260, 'keep the original wide color cards');
        assert.ok(metrics.cardHeight - metrics.colorHeight <= 6, 'color background fills the card height with only its border/padding');
        assert.equal(metrics.horizontalScroll, true);
        assert.equal(metrics.verticalScroll, false, JSON.stringify(metrics));
        assert.equal(metrics.rows, 2, 'keep the original two rows');
        assert.equal(await page.locator('.bm-window-content .bm-filter-toolbar-horizontal').isVisible(), true);
        if (process.env.HORIZONTAL_HEIGHT_PREVIEW && mode.theme === 'light' && mode.ui === 'pixel' && height === 200) {
          await page.locator('#bm-window-filter').screenshot({path: process.env.HORIZONTAL_HEIGHT_PREVIEW});
        }
      }
    }
    assert.deepEqual(errors, []);
    await page.evaluate(() => filter.dispose());
  } finally {await browser.close();}
});
