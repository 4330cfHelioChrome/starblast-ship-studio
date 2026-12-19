const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// dock.js runs in the page; here it gets a tiny window so its layout helpers can be tested
const sb = { window: {}, localStorage: { getItem: () => null, setItem() {} }, document: { createElement: () => ({}) }, matchMedia: () => ({ matches: true }) };
vm.createContext(sb); vm.runInContext(fs.readFileSync('dock.js', 'utf8'), sb);
const { norm, valid, DEFAULT } = sb.window.StudioDock._test;
const plain = x => JSON.parse(JSON.stringify(x));               // (arrays made inside the sandbox are of another realm)
const st = (...p) => ({ t: 'stack', p, a: p[0] });

test('the standard layout has the four windows once each, with Code and Properties in one frame', () => {
  const d = DEFAULT(); assert.ok(valid(d));
  assert.deepEqual(plain(d.root.c.map(c => c.p)), [['work'], ['model'], ['props', 'code']]);
});
test('a saved layout that lost or doubled a window is not used', () => {
  assert.equal(valid({ root: { t: 'row', c: [st('work'), st('model')], s: [1, 1] }, floats: [] }), false);
  assert.equal(valid({ root: { t: 'row', c: [st('work', 'model'), st('props', 'code', 'work')], s: [1, 1] }, floats: [] }), false);
  assert.equal(valid({ root: { t: 'row', c: [st('work', 'model'), st('props')], s: [1, 1] }, floats: [{ x: 1, y: 2, w: 300, h: 300, n: st('code') }] }), true);
});
test('tidying: empty frames go, a split of one becomes its child, a split inside a split of the same direction joins it', () => {
  const t = norm({ t: 'row', c: [{ t: 'stack', p: [], a: null }, { t: 'col', c: [st('model')], s: [1] }, { t: 'row', c: [st('props'), st('code')], s: [1, 3] }], s: [5, 2, 2] });
  assert.equal(t.t, 'row'); assert.deepEqual(plain(t.c.map(c => c.p[0])), ['model', 'props', 'code']); assert.deepEqual(plain(t.s), [2, 0.5, 1.5]);
  assert.equal(norm({ t: 'col', c: [{ t: 'stack', p: [], a: null }], s: [1] }), null);
});
