import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const filename = process.argv[2] || 'dist/Chromora.user.js';
const source = fs.readFileSync(filename, 'utf8');
new vm.Script(source, {filename});
assert.ok(source.startsWith('// ==UserScript=='));
assert.ok(source.includes('// ==/UserScript=='));
assert.ok(source.includes('Build Hash:'));
assert.ok(!source.includes('chromoraFontInjectionPoint'));
assert.ok(!source.includes('GM_getResourceText("CSS-BM-File")'));
assert.ok(!source.includes('fonts.googleapis.com'));
for (const field of ['windowMain', 'windowTemplates', 'windowSettings', 'windowFilter', 'collapsed', 'isOpen',
  'gridLayout', 'sortPrimary', 'sortSecondary', 'showUnused', 'colorLayout', 'layoutSizes', 'requestSequence', 'blobID', 'automatedClicks', 'bm-last-me', 'bm-revision']) {
  assert.ok(source.includes(field), `Bundle lost the public contract ${field}`);
}
assert.ok(source.includes('Roboto Mono'), 'Missing bundled monospace font family Roboto Mono');
assert.ok(source.includes(fs.readFileSync('build/assets/RobotoMonoLatin.woff2').toString('base64')), 'Missing bundled font face RobotoMonoLatin.woff2');
assert.ok(source.includes('SIL OPEN FONT LICENSE'));
console.log(`Bundle contracts, syntax, embedded fonts and licenses verified: ${filename}`);
