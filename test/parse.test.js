const test = require('node:test');
const assert = require('node:assert/strict');

test('detectCode tells ship editor code, modding code and plain ship JSON apart', () => {
  const { detectCode } = require('../parse');
  const ship = { name: 'Test_Ship', bodies: { a: { section_segments: 8, position: { x: [0, 0], y: [-10, 10], z: [0, 0] }, width: [0, 5], height: [0, 5], texture: [1] } }, wings: {}, specs: { ship: { mass: 1 } } };
  assert.equal(detectCode('').kind, 'empty');
  assert.equal(detectCode(JSON.stringify(ship)).kind, 'json');
  const mod = detectCode(`var s1 = '${JSON.stringify(ship)}';\nthis.options = { ships: [s1], root_mode: "survival" };`);
  assert.equal(mod.kind, 'mod'); assert.equal(mod.ships[0].name, 'Test Ship');
  assert.equal(detectCode('return model = \n  name: "X"\n  bodies:\n    a:\n      section_segments: 8').kind, 'editor');
  assert.equal(detectCode('var model = {name: "X", bodies: {}};\nreturn model;').kind, 'editor');
  assert.equal(detectCode('this.options = { root_mode: "survival" };').kind, 'mod-noships');
  assert.equal(detectCode('hello world').kind, 'unknown');
});


test('compactCoffee puts plain arrays back on one line and wraps long ones', () => {
  const { compactCoffee } = require('../parse');
  const src = "return model =\n  position:\n    x: [\n      0\n      0\n      -1.5\n    ]\n    name: 'a'\n";
  assert.equal(compactCoffee(src), "return model =\n  position:\n    x: [0, 0, -1.5]\n    name: 'a'\n");
  const long = '  y: [\n' + Array.from({ length: 60 }, (_, i) => '    ' + (i * 10) + '\n').join('') + '  ]\n';
  const out = compactCoffee(long, 80);
  assert.ok(out.split('\n').every(l => l.length <= 80));
  assert.ok(out.includes('[0, 10, 20') && out.trim().endsWith(']'));
  const objs = 'a: [\n  {\n    x: 1\n  }\n]\n';
  assert.equal(compactCoffee(objs), objs);                   // arrays of objects are left alone
});

test('viewLasers turns compiled cannons into editor units, and isMarker finds the team ring bodies', () => {
  const { viewLasers, isMarker } = require('../parse');
  const o = { size: 1.2, bodies: { a: {} }, typespec: { lasers: [{ x: 1.2, y: -2.4, z: 0, angle: 0, damage: [1, 2], rate: 2, number: 1 }] } };
  const l = viewLasers(o); assert.deepEqual([l[0].x, l[0].y, l[0].z, l[0].rate], [50, -100, 0, 2]);
  assert.equal(viewLasers({ ...o, bodies: { a: { laser: {} } } }), null); assert.equal(viewLasers({ ...o, lasers: [] }), null); assert.equal(viewLasers({ size: 1, bodies: {} }), null);
  assert.ok(isMarker('teamMarker') && isMarker('teamMarkerOuter') && !isMarker('marker'));
});
