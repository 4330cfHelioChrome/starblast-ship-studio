const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../flight'), M = require('../model');

const SHIP = { name: 'T', size: 1.5, specs: { generator: { capacity: [40, 60], reload: [10, 15] }, ship: { speed: [100, 150], rotation: [80, 120], acceleration: [90, 120], mass: 100 } },
  bodies: { main: { section_segments: 8, offset: { x: 0, y: 0, z: 0 }, position: { x: [0, 0], y: [-50, 50], z: [0, 0] }, width: [20, 20], height: [10, 10], texture: [1], laser: { damage: [5, 10], rate: 5, speed: [100, 200], number: 3, angle: 30 } } } };
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, a + ' is not ' + b);
const fly = (p, s, u, n) => { for (let i = 0; i < n; i++) C.step(p, s, Object.assign({ aim: s.r, rcs: true }, u)); return s; };

test('real size: 100 of the code numbers are 2 x size map units', () => {
  const e = C.extent(M.build(SHIP)); near(e.length, 3); near(e.width, .4 * 3, .1);
  near(C.extent(M.build({ ...SHIP, size: 3 })).length, 6);
  assert.equal(M.build({ bodies: SHIP.bodies }).unit, 2);
});
test('stats go from no upgrades to all of them; a mode can make ships faster', () => {
  near(C.params(SHIP, 0).speed * 60, 24); near(C.params(SHIP, 1).speed * 60, 36); near(C.params(SHIP, 1, 1.2).speed * 60, 43.2);
  assert.equal(C.params(SHIP, 0).energy, 40); assert.equal(C.params(SHIP).dash, null);
});
test('thrust closes half of the gap to the top speed every 3000 / acceleration ticks', () => {
  const p = C.params(SHIP), s = fly(p, C.start(p), { thrust: true }, 25); near(s.vy, p.speed / 2); near(s.vx, 0);
  const f = C.figures(p); near(f.top, 36); const t = fly(p, C.start(p), { thrust: true }, Math.round(f.t90 * 60)); near(t.vy / p.speed, .9, .003);
});
test('RCS brakes a ship that does not thrust; without it the ship glides', () => {
  const p = C.params(SHIP), a = fly(p, C.start(p), { thrust: true }, 200), v = a.vy, b = { ...a };
  near(fly(p, a, {}, 25).vy, v / 2, 1e-3); near(fly(p, b, { rcs: false }, 100).vy, v, 1e-9);
});
test('turning takes the short way, settles on the wanted heading, and a better turning stat is faster', () => {
  const p = C.params(SHIP), s = C.start(p); fly(p, s, { aim: 0 }, 300); near(s.r, 0, 1e-3);
  s.r = 3; C.step(p, s, { aim: -3, rcs: true }); assert.ok(s.r > 3 || s.r < -3);
  assert.ok(C.figures(C.params(SHIP, 1)).half < C.figures(C.params(SHIP, 0)).half);
});
test('dash: starts with the burst speed, costs energy, ends with the button or the energy', () => {
  const ship = { specs: { generator: { capacity: 100, reload: 10 }, ship: { speed: 80, rotation: 40, acceleration: 100, dash: { rate: 2, burst_speed: 200, speed: 150, acceleration: 70, initial_energy: 50, energy: 30 } } } };
  const p = C.params(ship), s = fly(p, C.start(p), { fire: true }, 1); assert.ok(s.dash && s.vy > .78); near(s.energy, 50 - .5);
  fly(p, s, { fire: true }, 98); assert.ok(s.dash); fly(p, s, { fire: true }, 5); assert.ok(!s.dash, 'out of energy');
  const t = fly(p, C.start(p), { fire: true }, 1); fly(p, t, { fire: false }, 1); assert.ok(!t.dash);
});
test('shots leave the gun with the ship\'s speed added, fan out, and slow down', () => {
  const m = M.build(SHIP), p = C.params(SHIP), s = C.start(p); s.vx = .5; const q = C.fire(m.guns[0], s, m.unit, 1, () => .5);
  assert.equal(q.length, 3); near(q[1].x, 0); near(q[1].y, 1.5); near(q[1].a, Math.PI / 2); near(Math.abs(q[2].a - q[0].a), Math.PI / 6);
  assert.equal(C.cost(m.guns[0], 1), 30); q[1].age = 1; const [x, y] = C.shotAt(q[1]); near(x, 30); near(y - 1.5, 200 * (1 - Math.exp(-.5)));
});
test('asteroids stay inside their square of the map, and the start is free of them', () => {
  let n = 0;
  for (let i = -20; i < 20; i++) for (let j = -20; j < 20; j++) { const r = C.rock(i, j); if (!r) continue; n++; assert.ok(r.r >= 1 && r.r <= 5); assert.ok(r.x - r.r >= i * 10 - 1e-9 && r.x + r.r <= i * 10 + 10 + 1e-9 && r.y - r.r >= j * 10 - 1e-9 && r.y + r.r <= j * 10 + 10 + 1e-9); }
  assert.ok(n > 100 && n < 900); assert.equal(C.rock(0, 0), null);
  const b = C.boulder(1); assert.ok(b.vertices.every(v => Math.hypot(...v) <= 1 + 1e-9) && b.faces.length === 500 && b.vertices.length === 252);
});
test('a ship without stats does not break the flight', () => {
  const p = C.params({}), s = fly(p, C.start(p), { thrust: true, fire: true }, 50); assert.ok([s.x, s.y, s.r].every(Number.isFinite)); assert.equal(C.figures(p).t90, Infinity);
});
