const test = require('node:test');
const assert = require('node:assert');
const C = require('../flight.js');
const A = require('../aliens.js');
const P = require('../pods.js');
const M = require('../model.js');

const ship = (o = {}) => ({ x: 0, y: 0, vx: 0, vy: 0, r: 0, ...o }), foe = (x, y, o) => ({ x, y, vx: 0, vy: 0, s: { scale: .25 }, hull: { reach: 6 }, ...o });
const settle = (type, n, s, f, ticks = 900) => { const L = Array.from({ length: n }, () => P.make(type, s)); for (let t = 0; t < ticks; t++) { if (s.vx) s.x += s.vx; L.forEach((p, k) => P.step(p, k, n, s, 2, t, f)); } return L; };

test('attack and mining pods stay behind the ship, defense pods all round it', () => {
  for (const type of ['attack', 'mining']) for (const p of settle(type, 5, ship(), null)) assert.ok(p.x < -1.5 && Math.hypot(p.x, p.y) < 10, type + ' ' + p.x);
  const d = settle('defense', 12, ship(), null); assert.ok(d.some(p => p.x > .5) && d.some(p => p.x < -.5) && d.some(p => p.y > .5) && d.some(p => p.y < -.5)); assert.ok(d.every(p => Math.hypot(p.x, p.y) < 5));
});
test('pods keep up with a ship that flies on, and turn with it', () => {
  const s = ship({ vx: .6 }); for (const type in P.TYPES) for (const p of settle(type, 3, { ...s }, null)) assert.ok(540 - p.x < 45 && Number.isFinite(p.y), type + ' ' + (540 - p.x));
  const up = ship({ r: Math.PI / 2 }); for (const p of settle('attack', 3, up, null)) { assert.ok(p.y < -1.5); assert.ok(Math.abs(C.wrap(p.r - up.r)) < .05); }
});
test('a defense pod goes between the ship and the alien', () => {
  for (const p of settle('defense', 4, ship(), foe(0, 15))) { assert.ok(p.y > 2 && Math.abs(p.x) < 2, p.x + ' ' + p.y); assert.equal(P.shoot(p, foe(0, 15), true, 1e6), null); }
});
test('an attack pod shoots twice a second at an alien and never without one; its shot meets the alien', () => {
  const f = foe(18, 6), s = ship(), [p] = settle('attack', 1, s, f); let n = 0, q; for (let t = 900; t < 1500; t++) { P.step(p, 0, 1, s, 2, t, f); const o = P.shoot(p, f, false, t); if (o) { n++; q = o; } } assert.equal(n, 20); assert.equal(q.damage, 5); assert.equal(q.speed, 100, 'slower than the shot of a mining pod'); assert.ok(!q.mine);
  assert.ok(Math.abs(C.wrap(Math.atan2(f.y - q.y, f.x - q.x) - q.a)) < .02); assert.equal(P.shoot(p, null, true, 1e6), null);
});
test('a mining pod shoots ahead once a second while the ship fires, and cannot hurt aliens', () => {
  const s = ship(), [p] = settle('mining', 1, s, null); assert.equal(P.shoot(p, null, false, 900), null); let n = 0; for (let t = 900; t < 1500; t++) { P.step(p, 0, 1, s, 2, t, null); const q = P.shoot(p, null, true, t); if (q) { n++; assert.ok(q.mine && q.damage === 10 && Math.abs(q.a) < .5); } } assert.equal(n, 10);
});
test('pods of one kind fire one after the other: the time between two shots is the time of one pod divided by their number', () => {
  const run = (type, n, f, ticks = 600) => { const L = settle(type, n, ship(), f), clock = { next: 0 }, at = []; for (let t = 900; t < 900 + ticks; t++) for (const q of P.volley(L, f, true, t, clock)) at.push(t); return at; };
  for (const [type, n, gap] of [['mining', 1, 60], ['mining', 2, 30], ['mining', 4, 15], ['mining', 7, 60 / 7], ['attack', 1, 30], ['attack', 3, 10]]) { const at = run(type, n, type === 'attack' ? foe(18, 6) : null); assert.ok(Math.abs(at.length - 600 / gap) <= 1, type + n + ': ' + at.length); at.forEach((t, k) => assert.ok(Math.abs(t - 900 - k * gap) <= 1, type + n + ' shot ' + k)); }
  assert.ok(Math.abs(run('mining', 200, null, 60).length - 200) <= 4, 'more pods than ticks'); const L = settle('mining', 4, ship(), null), c = { next: 0 }; assert.equal(P.volley(L, null, false, 950, c).length, 0); assert.equal(P.volley(L, null, true, 2000, c).length, 1, 'no burst after a pause');
});
test('the nearest alien in reach is the target', () => {
  const a = foe(30, 0), b = foe(0, 12); assert.equal(P.nearest([a, b], ship(), 2, P.GUARD), b); assert.equal(P.nearest([a], ship(), 2, P.GUARD), null); assert.equal(P.nearest([a], ship(), 2, P.SEE), a);
});
test('an alien shot hits a pod', () => {
  const p = P.make('defense', ship({ x: 5 })), h = A.struck([10, 0], [0, 0], [P.body(p)]); assert.equal(h.body.pod, p); assert.equal(A.struck([10, 2], [0, 2], [P.body(p)]), null);
});
test('the models: found in the text of a page, and plain shapes of our own', () => {
  assert.equal(P.find('a={},ATTACK_POD_MODEL={name:"x",b:{c:(()=>{return 1})()}},z={}', 'ATTACK_POD_MODEL'), '{name:"x",b:{c:(()=>{return 1})()}}'); assert.throws(() => P.find('nothing', 'ATTACK_POD_MODEL')); assert.throws(() => P.find('ATTACK_POD_MODEL={{', 'ATTACK_POD_MODEL'));
  for (const type in P.TYPES) { const m = M.build({ ...P.plain[type], size: P.SCALE }), e = C.extent(m); assert.ok(m.faces.length > 150 && e.length > .5 && e.length < 2, type + ' ' + e.length); }
});
