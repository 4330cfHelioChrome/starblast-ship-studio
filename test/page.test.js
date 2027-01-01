const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('index.html links the files the build copies, and every vendored script it loads exists', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  for (const f of ['style.css', 'model.js', 'parse.js', 'textures.js', 'editor.js', 'ship-edit.js', 'templates.js', 'gif.js', 'dock.js', 'flight.js', 'workspace.js', 'ui.js']) assert.ok(new RegExp(`(href|src)="${f.replace('.', '\\.')}"`).test(html), f);
  for (const m of html.matchAll(/loadScript\('([^']+)'\)/g)) assert.ok(fs.existsSync(m[1]), m[1]);
  assert.ok(fs.existsSync('images/favicon.svg') && fs.existsSync('images/readme.png'));
});

test('the example ship is valid: the page can read it and build a model with a cannon', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const code = /const STARTER = `([\s\S]*?)`;/.exec(html)[1];
  assert.ok(code.startsWith('return model ='));
  const CoffeeScript = (() => { const m = { exports: {} }; new Function('module', 'exports', 'window', fs.readFileSync('vendor/coffeescript.js', 'utf8').replace(/\}\)\(this\);?\s*$/, '})(exports);') )(m, m.exports, {}); return m.exports.CoffeeScript || m.exports; })();
  const ship = new Function(CoffeeScript.compile(code, { bare: true }))();
  const { build } = require('../model');
  const m = build(ship);
  assert.ok(m.faces.length > 20 && m.guns.length === 2);
});

test('the guide page exists, uses the stylesheet and covers the main tools', () => {
  const g = fs.readFileSync('guide.html', 'utf8');
  assert.ok(g.includes('href="style.css"') && g.includes('href="index.html"'));
  for (const w of ['<kbd>Ctrl+P</kbd>', 'Loop cut', 'Mirror', 'Snap', 'field of view', 'Decimal part', 'Edit mode', 'Reference images', 'Ramming', 'All shortcuts']) assert.ok(g.includes(w), w);
  for (const f of g.match(/guide-img\/[\w-]+\.jpg/g)) assert.ok(fs.existsSync(f), 'missing picture ' + f);
  assert.ok(fs.readFileSync('index.html', 'utf8').includes('href="guide.html"'));
});
test('every guide translation has the same sections, keys, pictures and links as the English guide', () => {
  const ids = h => (h.match(/<h2 id="[\w-]+"/g) || []).join(), kbd = h => (h.match(/<kbd>[^<]*<\/kbd>/g) || []).length, img = h => (h.match(/guide-img\/[\w-]+\.jpg/g) || []).join();
  const en = fs.readFileSync('guide.html', 'utf8'), tr = fs.readdirSync('.').filter(f => /^guide-[a-z]{2}\.html$/.test(f));
  assert.ok(tr.length >= 1);
  for (const f of tr) {
    const t = fs.readFileSync(f, 'utf8');
    assert.equal(ids(t), ids(en), f + ': sections'); assert.equal(img(t), img(en), f + ': pictures');
    assert.ok(Math.abs(kbd(t) - kbd(en)) <= 3, f + ': key labels ' + kbd(t) + ' vs ' + kbd(en));
    assert.ok(t.includes('<body><div class="gwrap">') && t.includes('</style></head>') && t.trim().endsWith('</html>'), f + ': page frame');
    assert.ok(en.includes('href="' + f + '"') && t.includes('href="guide.html"'), f + ': language links');
  }
});
test('the download page for the program exists, is linked from the Studio and only links this project\'s releases', () => {
  const d = fs.readFileSync('download.html', 'utf8');
  assert.ok(d.includes('href="style.css"') && d.includes('href="index.html"') && d.includes('starblast-ship-studio-desktop'));
  assert.ok(fs.readFileSync('index.html', 'utf8').includes('href="download.html"'));
  assert.ok(fs.readFileSync('build.js', 'utf8').includes("download.html"));
  const hosts = new Set((d.match(/https?:\/\/[^/"'\s)]+/g) || []).map(u => new URL(u).host));
  for (const h of hosts) assert.ok(['github.com', 'api.github.com'].includes(h), 'unexpected address in the page: ' + h);
});
test('the ship material preview: a bar under the 3D view with the hue and the five Elite Commander Pass materials, and a shader that uses them', () => {
  const h = fs.readFileSync('index.html', 'utf8');
  assert.ok(/id="matSel"/.test(h));
  for (const m of ['zinc', 'alloy', 'carbon', 'titanium', 'gold']) { assert.ok(h.includes(`<option value="${m}"`), m + ' option'); assert.ok(new RegExp(`\\b${m}:`).test(h), m + ' in the table'); }
  const bar = h.slice(h.indexOf('id="hueBar"')), menu = h.slice(h.indexOf('id="lookMenu"'), h.indexOf('id="hueBar"'));
  for (const id of ['hue', 'hueNum', 'matSeg', 'matSel']) { assert.ok(bar.includes(`id="${id}"`), id + ' in the bar'); assert.ok(!menu.includes(`id="${id}"`), id + ' only there'); }
  assert.ok(menu.includes('id="laserSel"') && !h.includes('swatches'));
  assert.ok(h.includes('uMatOn') && h.includes('setMaterial'));
});

test('there is a Report a bug button that opens a GitHub issue with the version', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  assert.ok(html.includes('id="bugBtn"') && html.includes("issues/new?") && html.includes('dataset.app'));
});

test('Blender-like frame: menu bar, mode select, status bar', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  for (const m of ['File', 'Edit', 'Add', 'View', 'Help']) assert.ok(html.includes(`id="mb${m}"`), m + ' menu');
  assert.ok(html.includes('id="modeSel"') && html.includes('id="statusBar"') && html.includes('id="sbHint"'));
  for (const id of ['openBtn', 'newBtn', 'exportBtn', 'aboutBtn', 'bugBtn', 'editBtn', 'undoBtn', 'redoBtn']) assert.ok(html.includes(`id="${id}"`), id + ' is kept for the scripts and the desktop program');
});
