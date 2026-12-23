const test = require('node:test');
const assert = require('node:assert');
const C = require('../flight.js');
const A = require('../aliens.js');

const seeded = (s = 1) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const disc = r => C.outline(A.plain(r));
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const target = (x, y, o) => ({ x, y, vx: 0, vy: 0, on: true, reach: 2, ...o });

test('every alien type has its levels, and a type has the numbers of the game', () => {
  assert.equal(Object.keys(A.TYPES).length, 11);
  assert.deepEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map(A.levels), [4, 3, 2, 1, 3, 2, 4, 3, 3, 3, 2]);
  const c = A.stats(10, 4); assert.equal(c.shield, 1000); assert.equal(c.regen, 2, 'the last number counts for all further levels'); assert.deepEqual(c.split, [2, 6]);
  for (const t in A.TYPES) for (let l = 1; l <= A.levels(t); l++) { const s = A.stats(+t, l); for (const k of ['damage', 'rate', 'laser', 'speed', 'accel', 'shield', 'regen', 'mass', 'scale', 'hue', 'near']) assert.ok(Number.isFinite(s[k]), t + k); if (s.split) assert.ok(s.split[0] < l && s.split[0] >= 1); }
  assert.deepEqual([0, 40, 60, 120, 180, 300, 340].map(A.colour), ['Red', 'Orange', 'Yellow', 'Green', 'Cyan', 'Purple', 'Pink']);
});
test('every alien comes to a target, gets a shot or a ram at it, and none flies faster than it can', () => {
  for (const t in A.TYPES) for (let l = 1; l <= A.levels(t); l++) {
    const rnd = seeded(7 + l), a = A.make(+t, l, 45, 10, disc(6), rnd), goal = target(0, 0); let min = 99, shots = 0, dashes = 0;
    for (let k = 0; k < 60 * 60; k++) {
      const was = a.dash; A.step(a, goal, [a], rnd); if (a.dash > was) dashes++; shots += A.shoot(a, goal, rnd).length; min = Math.min(min, Math.hypot(a.x, a.y));
      assert.ok(Math.hypot(a.vx, a.vy) <= .004 * Math.max(a.s.speed, a.s.way === 'ram' ? a.s.laser : 0) + 1e-9, a.s.name);
    }
    assert.ok(min < 36, a.s.name + ' stays away: ' + min); assert.ok(a.s.way === 'ram' ? dashes > 3 : shots > 3, a.s.name + l + ': ' + shots); assert.ok(Math.hypot(a.x, a.y) < 80, a.s.name + ' is lost');
  }
});
test('an alien without a target circles and does not shoot', () => {
  const rnd = seeded(3), a = A.make(10, 1, 20, 0, disc(6), rnd), t = target(0, 0, { on: false });
  for (let k = 0; k < 1200; k++) { A.step(a, t, [a], rnd); assert.equal(A.shoot(a, t, rnd).length, 0); } assert.ok(Math.hypot(a.x, a.y) < 60);
});
test('a shot led by the right amount meets a target that flies on', () => {
  const v = [4, 9], w = A.lead(20, 5, v[0], v[1], 100); let best = 99;
  for (let t = 0; t < 2; t += .002) { const f = C.flown(100, t); best = Math.min(best, Math.hypot(20 + v[0] * t - f * Math.cos(w), 5 + v[1] * t - f * Math.sin(w))); }
  assert.ok(best < .1, best); assert.equal(A.lead(200, 0, 0, 0, 100), null);
});
test('a Fork shoots four shots ahead only, a Chicken in every direction', () => {
  const f = A.make(18, 1, 0, 0, disc(3), seeded()), c = A.make(10, 1, 0, 0, disc(6), seeded()); for (const a of [f, c]) { a.age = 999; a.r = 0; a.beat = 1; }
  assert.equal(A.shoot(f, target(-15, 0), seeded()).length, 0); const s = A.shoot(f, target(15, 0), seeded()); assert.equal(s.length, 4); assert.ok(s.every(q => Math.abs(q.a) < .2 && q.damage === 15)); assert.ok(s[0].y > s[3].y, 'the first gun is on the left'); assert.equal(A.shoot(f, target(15, 0), seeded()).length, 0, 'it loads again');
  assert.equal(A.shoot(c, target(-15, 0), seeded()).length, 1);
});
test('a shot hits the outline of an alien, the nearer of two, and not the way beside it', () => {
  const a = A.make(10, 3, 20, 0, disc(5), seeded()), b = A.make(10, 3, 10, 0, disc(5), seeded()); a.age = b.age = 99; const Q = [a, b].map(A.body), h = A.struck([0, 0], [30, 0], Q);
  assert.equal(h.body.alien, b); near(h.x, 7, .8); assert.equal(A.struck([0, 5], [30, 5], Q), null); assert.ok(A.struck([0, 3.6], [30, 3.6], Q, 1)); near(A.radius(Q[0], Math.PI / 2), 3, .5);
});
test('shield: an alien dies at zero, comes back over time before that, and is pushed by shots', () => {
  const a = A.make(10, 2, 0, 0, disc(5), seeded()); assert.equal(A.wound(a, 15, 0), false); assert.ok(a.vx > 0); for (let k = 0; k < 120; k++) A.step(a, target(30, 0), [a], seeded(k + 1)); near(a.shield, 7, 1e-6); assert.equal(A.wound(a, 8), true);
});
test('what comes out of a destroyed alien, and the brood of a fortress', () => {
  const out = (t, l, child) => A.remains({ ...A.make(t, l, 0, 0, disc(5), seeded()), child }); assert.equal(out(10, 1).length, 0); assert.deepEqual(out(10, 4), Array(6).fill([10, 2])); assert.equal(out(10, 2, true).length, 2); assert.equal(out(16, 3).length, 3); assert.equal(out(16, 2, true).length, 0, 'the parts of a piranha do not split again');
  const f = A.make(12, 1, 30, 0, disc(15), seeded()), rnd = seeded(5); let n = 0; for (let k = 0; k < 60 * 40; k++) n += (A.step(f, target(0, 0), [f], rnd) || []).length; assert.equal(n, 10);
});
test('ramming: the heavier one takes less, and both bounce off', () => {
  const run = (mass, type, level) => { const a = A.make(type, level, 6, 0, disc(5), seeded()); a.age = 99; const s = { vx: .5, vy: 0 }, hull = disc(2), b = { x: 6 - A.radius(A.body(a), Math.PI) - 1.8, y: 0, r: 0, k: 1, radii: hull.radii, reach: hull.reach }; return { h: A.ram(b, s, mass, a), s, a }; };
  const big = run(400, 10, 1), small = run(60, 12, 1); assert.ok(big.h.alien > 10 && big.h.ship < big.h.alien / 4, JSON.stringify(big.h)); assert.ok(small.h.ship > small.h.alien); assert.ok(small.s.vx < .1 && big.a.vx > .3);
});
test('aliens keep apart and slide off asteroids', () => {
  const L = [1, 2, 3].map(k => A.make(10, 1, .1 * k, 0, disc(6), seeded(k))), rnd = seeded(9); for (let k = 0; k < 400; k++) L.forEach(a => A.step(a, target(20, 0), L, rnd)); assert.ok(Math.hypot(L[0].x - L[1].x, L[0].y - L[1].y) > 1.2);
  const a = A.make(10, 1, -2, 0, disc(6), seeded()); a.vx = .2; assert.ok(A.graze(a, { x: 0, y: 0, r: 2 }) > 0); assert.ok(a.vx < 0 && a.x < -2); assert.equal(A.graze(a, { x: 20, y: 0, r: 2 }), 0);
});
test('an OBJ file becomes a model with an outline; anything else is refused', () => {
  const m = A.parse('# x\r\nv -4 0 0\r\nv 1 1 0\r\nv 1 -1 0\r\nvt 0 1 0\r\nvn 0 0 1\r\nf 1/1/1 2/1/1 3/1/1\r\n'); assert.deepEqual(m.faces, [{ i: [0, 1, 2], t: [0, 0, 0], n: [0, 0, 0] }]); near(C.outline(m).radii[0], 4, .01);
  assert.throws(() => A.parse('<html>')); assert.throws(() => A.parse('v 0 0 0\nf 1 2 3'));
});
