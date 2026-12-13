const test = require('node:test'), assert = require('node:assert');
const E = require('../ship-edit.js'), M = require('../model.js');
const ship = () => ({ name: 't', scale: 1, bodies: { main: { section_segments: 8, offset: { x: 0, y: 0, z: 0 }, position: { x: [0, 0, 0], y: [-20, 0, 20], z: [0, 0, 0] }, width: [10, 20, 10], height: [10, 20, 10], texture: [1] } } });
const verts = (s, sec) => { const m = M.build(s); return m.sections.find(x => x.key === 'bodies.main' && x.sec === sec).v.map(i => m.vertices[i]); };
test('movePoint pulls one side of a ring, the opposite side stays', () => {
  const s = ship(), before = verts(s, 1);
  const u = before.reduce((b, v, i) => (v[1] > before[b][1] ? i : b), 0);        // the point furthest sideways
  const lo = Math.min(...before.map(v => v[1])), hi = before[u][1];
  assert.ok(E.movePoint(s, 'bodies.main', 1, u, [0, 0.1, 0], 1));
  const after = verts(s, 1);
  assert.ok(Math.abs(after[u][1] - (hi + 0.1)) < 0.02, 'the point moved by 0.1');
  assert.ok(Math.abs(Math.min(...after.map(v => v[1])) - lo) < 0.02, 'the other side did not move');
  assert.deepEqual(verts(s, 0).map(v => v[1].toFixed(3)), verts(ship(), 0).map(v => v[1].toFixed(3)));
});
test('removeSection and dupSection keep the lists in step', () => {
  const s = ship(); assert.ok(E.dupSection(s, 'bodies.main', 1));
  assert.deepEqual(s.bodies.main.width, [10, 20, 20, 10]); assert.equal(s.bodies.main.position.y.length, 4);
  assert.ok(E.removeSection(s, 'bodies.main', 2)); assert.deepEqual(s.bodies.main.width, [10, 20, 10]);
  assert.equal(E.removeSection(s, 'bodies.main', 0) && E.removeSection(s, 'bodies.main', 0), false, 'two sections stay');
});
test('addPrimitive makes bodies that build', () => {
  for (const k of ['cube', 'sphere', 'cylinder', 'plane']) {
    const s = ship(), id = E.addPrimitive(s, k); assert.ok(id.startsWith('bodies.' + k));
    const m = M.build(s); assert.ok(m.faces.filter(f => f.key === id).length >= 8, k);
  }
  assert.equal(E.addPrimitive(ship(), 'x'), null);
});
test('joinBodies makes one body from two', () => {
  const s = ship(); s.bodies.two = JSON.parse(JSON.stringify(s.bodies.main)); s.bodies.two.offset.y = 50;
  const r = E.joinBodies(s, ['bodies.main', 'bodies.two']);
  assert.equal(r.id, 'bodies.main'); assert.equal(Object.keys(s.bodies).length, 1);
  assert.deepEqual(s.bodies.main.position.y, [-20, 0, 20, 30, 50, 70]); assert.equal(s.bodies.main.width.length, 6); assert.equal(s.bodies.main.texture.length, 5);
  assert.ok(M.build(s).faces.length > 0);
  const t = ship(); t.bodies.c = { ...JSON.parse(JSON.stringify(t.bodies.main)), section_segments: 6 };
  assert.ok(E.joinBodies(t, ['bodies.main', 'bodies.c']).fail);
});
test('bevelSection cuts a corner and validate finds problems', () => {
  const s = ship(); assert.ok(E.bevelSection(s, 'bodies.main', 1, 0.25));
  assert.equal(s.bodies.main.width.length, 4); assert.deepEqual(s.bodies.main.position.y, [-20, -5, 5, 20]);
  assert.equal(E.bevelSection(s, 'bodies.main', 0, .3), false);
  const bad = ship(); bad.bodies.main.width = [10]; assert.ok(E.validate(bad).some(x => x.level === 'error'));
  assert.ok(E.validate(ship()).some(x => /cannon/.test(x.msg)));
});
test('faceUV maps into the 8 x 8 sheet', () => {
  const f = { tex: 9, uv: [[0, 0], [1, 0], [1, 1]] }, q = E.faceUV(f, n => ({ col: n % 8, row: Math.floor(n / 8), frac: 0 }));
  assert.ok(Math.abs(q[0][0] - 1 / 8) < 1e-9 && Math.abs(q[1][0] - 2 / 8) < 1e-9); assert.ok(Math.abs(q[0][1] - (1 - 1 / 8)) < 1e-9);
});
test('capSection closes an end, mergeSections pinches rings to a point', () => {
  const s = ship(); assert.equal(E.capSection(s, 'bodies.main', 2), 'end'); assert.deepEqual(s.bodies.main.width, [10, 20, 10, 0]); assert.deepEqual(s.bodies.main.position.y, [-20, 0, 20, 20]);
  assert.equal(E.capSection(s, 'bodies.main', 0), 'start'); assert.deepEqual(s.bodies.main.height, [0, 10, 20, 10, 0]); assert.equal(s.bodies.main.texture.length, 3);
  assert.equal(E.capSection(s, 'bodies.main', 2), false);
  const t = ship(); assert.ok(E.mergeSections(t, 'bodies.main', [0, 1])); assert.deepEqual(t.bodies.main.width, [0, 0, 10]); assert.deepEqual(t.bodies.main.position.y, [-10, -10, 20]);
  assert.ok(M.build(s).faces.length > 0);
});
test('cloneFor copies only the touched parts', () => {
  const s = ship(); s.bodies.two = JSON.parse(JSON.stringify(s.bodies.main));
  const c = E.cloneFor(s, ['bodies.main']); c.bodies.main.width[0] = 99;
  assert.equal(s.bodies.main.width[0], 10); assert.strictEqual(c.bodies.two, s.bodies.two); assert.notStrictEqual(c.bodies, s.bodies);
});
test('texture 111 is the rainbow tile and is not flagged', () => {
  const T = require('../textures.js'); assert.equal(T.tile(111).t, 39); assert.equal(T.tile(111.4).t, 39);
  const s = ship(); s.bodies.main.texture = [111, 4]; assert.ok(!E.validate(s).some(x => /texture/.test(x.msg)));
});
test('dupRun copies a block of sections after (or before) the run', () => {
  const s = ship(); assert.ok(E.dupRun(s, 'bodies.main', 1, 2, false));
  assert.deepEqual(s.bodies.main.width, [10, 20, 10, 20, 10]); assert.equal(s.bodies.main.position.y.length, 5);
  const t = ship(); assert.ok(E.dupRun(t, 'bodies.main', 0, 1, true));
  assert.deepEqual(t.bodies.main.width, [10, 20, 10, 20, 10]);
  const u = ship(); assert.ok(E.dupRun(u, 'bodies.main', 2, 2, false)); assert.deepEqual(u.bodies.main.width, [10, 20, 10, 10]);
});
test('Location X of a one-sided body follows its sections (and setting it moves them)', () => {
  const s = ship(); s.bodies.main.position.x = [0, 10, 0];
  assert.equal(E.fieldValue(s.bodies.main, 'body', 'offset.x'), 3.33);
  E.setField(s.bodies.main, 'body', 'offset.x', 13.33); assert.deepEqual(s.bodies.main.position.x, [10, 20, 10]);
  s.bodies.main.offset.x = 5;                                                       // a mirrored body keeps using offset.x
  assert.equal(E.fieldValue(s.bodies.main, 'body', 'offset.x'), 5); E.setField(s.bodies.main, 'body', 'offset.x', 8); assert.equal(s.bodies.main.offset.x, 8);
  const m = ship(); E.move(m, 'bodies.main', [0, 0.1, 0]);                         // moving sideways shows in Location X
  assert.ok(E.fieldValue(m.bodies.main, 'body', 'offset.x') > 0);
});
