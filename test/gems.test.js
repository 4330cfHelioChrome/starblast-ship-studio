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
test('lost gems break into whole pieces that add up, start under the hull and fly outwards to all sides', () => {
  const rnd = seeded(); for (const n of [1, 2, 7, 40, 320, 980]) { const L = G.split(n, rnd); assert.equal(sum(L), n); assert.ok(L.every(v => Number.isInteger(v) && v >= 1) && L.length <= 14); }
  const L = G.drop(300, { x: 10, y: 5 }, () => 3, 4, undefined, rnd); assert.equal(sum(L.map(g => g.value)), 300);
  for (const g of L) {
    let far = -1; for (g.age = 0; g.age < 400; g.age++) { const [x, y] = G.at(g), d = Math.hypot(x - 10, y - 5); if (!g.age) assert.ok(d <= 1.5 + 1e-9 && G.out(g) === 0); assert.ok(d > far); far = d; }
    assert.ok(far > 7.1 && far < 10.9); g.age = 0;
  }
  const still = seeded(3), moved = seeded(3), A = G.drop(50, { x: 0, y: 0 }, () => 3, 4, undefined, still), B = G.drop(50, { x: 0, y: 0, vx: .4, vy: 0 }, () => 3, 4, undefined, moved); A.forEach((g, i) => { assert.ok(B[i].vx > g.vx); assert.equal(B[i].vy, g.vy); });
  assert.ok(new Set(L.map(g => Math.sign(g.vx) + ',' + Math.sign(g.vy))).size === 4); assert.deepEqual(G.drop(.9, { x: 0, y: 0 }, () => 1), []);
  assert.ok(G.drop(300, { x: 0, y: 0 }, () => 3, 4, x => x > 0, rnd).filter(g => g.x + g.ox + g.vx > 0).length > 8);         // away from an asteroid where it can
});
test('a gem can be picked up only after half a second, flies into the ship and fills no more than the cargo; otherwise it vanishes after ten seconds', () => {
  const ship = { s: { x: 0, y: 0 }, gems: 75, cargo: 80, touch: () => true }, gem = () => ({ value: 10, x: 4, y: 0, vx: 3, vy: 0, age: 0, seed: 0, by: null, eaten: 0 });
  let L = [gem()]; for (let t = 1; t < G.WAIT; t++) L = G.step(L, [ship]); assert.equal(ship.gems, 75); L = G.step(L, [ship]); assert.equal(ship.gems, 80); assert.equal(L[0].by, ship);
  let far = 99; while (L.length) { const d = Math.hypot(...G.at(L[0])); assert.ok(d <= far + .1); far = d; L = G.step(L, [ship]); } assert.ok(far < 1);
  L = [gem()]; let t = 0; while (L.length && t < 2000) { L = G.step(L, [ship]); t++; } assert.equal(t, G.STAY + G.SHRINK); assert.equal(ship.gems, 80);       // a full ship flies over it
});
test('the ship that lost a gem gets it back once the gem has been clear of it, or after two seconds; each pick-up is told with its number', () => {
  const ship = { s: { x: 0, y: 0 }, gems: 0, cargo: 80, touch: (x, y, r) => Math.hypot(x, y) < 3 + r }, told = [], run = (g, n) => { let L = [g]; for (let i = 0; i < n; i++) L = G.step(L, [ship], (q, x, y) => told.push([q.value, Math.hypot(x, y)])); return L; };
  const gem = far => ({ value: 10, x: 0, y: 0, ox: 3, oy: 0, vx: far, vy: 0, age: 0, seed: 0, by: null, eaten: 0, from: ship });
  let [g] = run(gem(5), 200); assert.equal(g.by, null); assert.equal(g.from, null); assert.equal(ship.gems, 0); Object.assign(ship.s, { x: 5, y: 0 }); ship.touch = () => true; run(g, 1); assert.equal(ship.gems, 10); assert.equal(told.length, 1); assert.equal(told[0][0], 10); assert.ok(told[0][1] > 7);
  ship.gems = 0; ship.touch = () => true; run(gem(.2), 4 * G.WAIT - 1); assert.equal(ship.gems, 0); run(gem(.2), 4 * G.WAIT); assert.equal(ship.gems, 10);
});
test('the number of a pick-up rises, fades and is gone after two seconds', () => {
  const L = [0, 30, 60, 90, 120].map(G.note); assert.deepEqual(L[0], { rise: 0, fade: 1, size: 1 }); for (let i = 1; i < 5; i++) assert.ok(L[i].rise > L[i - 1].rise && L[i].fade < L[i - 1].fade); assert.equal(L[4].fade, 0); assert.equal(G.NOTE, 120);
});
test('a broken asteroid drops gems: more for a large one, also for the damage it takes, in larger pieces that drift apart to about its edge', () => {
  const C = require('../flight.js'), rnd = seeded(5), n = [1, 2, 3, 4, 5].map(G.ore); assert.deepEqual(n, [1, 2, 8, 26, 63]); for (let r = 2.5; r < 5; r += .5) assert.ok(G.ore(r + .5) / C.health(r + .5) > G.ore(r) / C.health(r));
  for (const r of [1, 2, 3.3, 5]) for (let k = 0; k < 20; k++) {
    const L = G.mine({ x: 7, y: -4, r }, undefined, rnd); assert.equal(sum(L.map(g => g.value)), G.ore(r));
    for (const g of L) { assert.ok(Math.hypot(g.x - 7, g.y + 4) < .5 * r); g.age = 400; const [x, y] = G.at(g), d = Math.hypot(x - 7, y + 4); assert.ok(d > .3 && d < r + 1, String(d)); }
  }
  const ship = { s: { x: 7, y: -4 }, gems: 0, cargo: 80, touch: () => true }; let L = G.mine({ x: 7, y: -4, r: 5 }, undefined, rnd); for (let t = 0; t < 100; t++) L = G.step(L, [ship]); assert.equal(ship.gems, 63); assert.equal(L.length, 0);
});
test('the gem factor changes how much an asteroid drops, not where the gems go', () => {
  const rnd = seeded(), r = { x: 0, y: 0, r: 5 }, n = rich => sum(G.mine(r, undefined, rnd, rich).map(g => g.value));
  assert.equal(n(1), G.ore(5)); assert.equal(n(2), 2 * G.ore(5)); assert.equal(n(0), 0);
});
