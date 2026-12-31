const test = require('node:test'), assert = require('node:assert/strict'), B = require('../aibuild'), Model = require('../model'), Code = require('../mcp/code'), { TEMPLATES } = require('../templates');
const ship = id => Code.read(TEMPLATES.find(t => t.id === id).code), last = S => S[S.length - 1].frame(1), copy = o => JSON.parse(JSON.stringify(o));
test('a new ship grows part by part, and the last moment is exactly the ship', () => {
  for (const t of TEMPLATES) {
    const to = ship(t.id), S = B.plan(null, to), n = ['bodies', 'wings', 'tori'].reduce((s, g) => s + Object.keys(to[g] || {}).length, 0); assert.equal(S.length, n, t.id); assert.deepEqual(last(S), to, t.id);
    let faces = 0; for (const s of S) { for (const k of [0, .3, 1]) assert.ok(Model.build(s.frame(k)).vertices.flat().every(Number.isFinite), t.id + ' ' + s.id); const f = Model.build(s.frame(1)).faces.length; assert.ok(f >= faces, s.id); faces = f; }
  }
});
test('a change moves only what changed; parts go away; stats alone need no steps', () => {
  const a = ship('fighter'), b = copy(a), [first, second] = Object.keys(a.bodies); b.bodies[first].width = b.bodies[first].width.map(w => w * 2); delete b.bodies[second]; b.bodies.extra = copy(a.bodies[first]);
  const S = B.plan(a, b); assert.deepEqual(S.map(s => [s.id, s.gone]), [['bodies.' + second, true], ['bodies.' + first, false], ['bodies.extra', false]]); assert.deepEqual(last(S), b); assert.deepEqual(S[0].frame(1).bodies[second], undefined);
  const w = i => S[1].frame(i).bodies[first].width.reduce((x, y) => x + y); assert.ok(w(0) < w(.5) && w(.5) < w(1)); assert.deepEqual(S[1].frame(.5).bodies[first].texture, b.bodies[first].texture, 'textures are not blended'); assert.deepEqual(ship('fighter'), a, 'the ships given stay as they are');
  const c = copy(a); c.specs.ship.speed = [1, 2]; assert.equal(B.plan(a, c).length, 0); assert.equal(B.plan(a, a).length, 0);
});
test('a ship with many parts takes no longer than about 12 seconds', () => { for (const n of [1, 10, 40, 100]) assert.ok(B.pace(n) * n <= 12100); assert.ok(B.pace(3) <= 700); });
