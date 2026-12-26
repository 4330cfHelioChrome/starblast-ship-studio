const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../gems.js');
const seeded = (s = 7) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, sum = L => L.reduce((a, b) => a + b, 0);

test('a ship of tier L holds 20 x L x L gems', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(G.capacity), [20, 80, 180, 320, 500, 720, 980]); assert.equal(G.capacity(undefined), 20);
});
test('damage takes the shield first, then the gems, and only then the ship', () => {
  const o = { shield: 50, gems: 80 };
  assert.deepEqual(G.hit(o, 30), { lost: 0, dead: false, soaked: 1 }); assert.equal(o.shield, 20);
  const w = G.hit(o, 60); assert.equal(w.lost, 40); assert.equal(w.dead, false); assert.deepEqual([o.shield, o.gems], [0, 40]);
  assert.equal(G.hit(o, 40).dead, false); assert.equal(o.gems, 0); assert.equal(G.hit(o, 1).dead, true);
  const p = { shield: 5, gems: 30 }, q = G.hit(p, 100); assert.ok(q.dead && q.lost === 30 && p.gems === 0);        // all gems fall out of a destroyed ship
  const r = { shield: 5, gems: 0 }; assert.ok(G.hit(r, 6).dead);
});
test('lost gems break into whole pieces that add up, start at the edge of the ship and fly outwards to all sides', () => {
  const rnd = seeded(); for (const n of [1, 2, 7, 40, 320, 980]) { const L = G.split(n, rnd); assert.equal(sum(L), n); assert.ok(L.every(v => Number.isInteger(v) && v >= 1) && L.length <= 14); }
  const L = G.drop(300, { x: 10, y: 5 }, () => 3, 4, undefined, rnd); assert.equal(sum(L.map(g => g.value)), 300);
  for (const g of L) { assert.ok(Math.abs(Math.hypot(g.x - 10, g.y - 5) - 3) < 1e-9); assert.ok(Math.hypot(g.x + g.vx - 10, g.y + g.vy - 5) >= 8 - 1e-9); }
  assert.ok(new Set(L.map(g => Math.sign(g.vx) + ',' + Math.sign(g.vy))).size === 4); assert.deepEqual(G.drop(.9, { x: 0, y: 0 }, () => 1), []);
  assert.ok(G.drop(300, { x: 0, y: 0 }, () => 3, 4, x => x > 0, rnd).filter(g => g.x + g.vx > 0).length > 8);         // away from an asteroid where it can
});
test('a gem can be picked up only after half a second, flies into the ship and fills no more than the cargo; otherwise it vanishes after ten seconds', () => {
  const ship = { s: { x: 0, y: 0 }, gems: 75, cargo: 80, touch: () => true }, gem = () => ({ value: 10, x: 4, y: 0, vx: 3, vy: 0, age: 0, seed: 0, by: null, eaten: 0 });
  let L = [gem()]; for (let t = 1; t < G.WAIT; t++) L = G.step(L, [ship]); assert.equal(ship.gems, 75); L = G.step(L, [ship]); assert.equal(ship.gems, 80); assert.equal(L[0].by, ship);
  let far = 99; while (L.length) { const d = Math.hypot(...G.at(L[0])); assert.ok(d <= far + .1); far = d; L = G.step(L, [ship]); } assert.ok(far < 1);
  L = [gem()]; let t = 0; while (L.length && t < 2000) { L = G.step(L, [ship]); t++; } assert.equal(t, G.STAY + G.SHRINK); assert.equal(ship.gems, 80);       // a full ship flies over it
});
