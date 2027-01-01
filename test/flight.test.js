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
  const p = C.params(ship), s = fly(p, C.start(p), { fire: true }, 1); assert.ok(s.dash && s.vy > .78); near(s.energy, 50 - .5 + 1 / 12);
  fly(p, s, { fire: true }, 116); assert.ok(s.dash); fly(p, s, { fire: true }, 5); assert.ok(!s.dash, 'out of energy');
  const t = fly(p, C.start(p), { fire: true }, 1); fly(p, t, { fire: false }, 1); assert.ok(!t.dash);
});
test('shots leave the gun with the ship\'s speed added, fan out, and slow down', () => {
  const m = M.build(SHIP), p = C.params(SHIP), s = C.start(p); s.vx = .5; const g = m.guns[0], v = C.volley(g), q = v.shots.map((_, j) => C.shot(g, v, j, s, m.unit, 1, () => .5));
  assert.equal(q.length, 3); near(q[1].x, 0); near(q[1].y, 1.5); near(q[1].a, Math.PI / 2); near(Math.abs(q[2].a - q[0].a), Math.PI / 6);
  assert.equal(C.cost(m.guns[0], 1), 30); q[1].age = 1; const [x, y] = C.shotAt(q[1]); near(x, 30); near(y - 1.5, 200 * (1 - Math.exp(-.5)));
});
test('a shot is never smaller than in the game, whatever the size of the ship', () => {
  const g = damage => ({ p: [0, 0, 0], d: [-1, 0, 0], damage: [damage, damage], speed: [100, 200], rate: 1, type: 1, number: 1, spread: 0, error: 0, recoil: 0 }), thick = (d, unit) => .11264 * Math.pow(C.volley(g(d), unit).size, 1.5) * unit, long = (d, unit) => C.volley(g(d), unit).body * unit + thick(d, unit);
  for (const d of [3, 12, 84, 250]) for (const unit of [2, 3, 6]) { const w = 3.48 * Math.pow(d / 10, .75); assert.ok(thick(d, unit) >= .1299 * w && long(d, unit) >= .3 * w, [d, unit].join()); }
  assert.ok(thick(12, 8) > thick(12, 2)); assert.equal(C.volley(g(12)).size, 1);      // large ships keep their larger shots
});
test('a volley: shots without a spread are one, a burst leaves one after the other', () => {
  const g = { p: [0, 0, 0], d: [-1, 0, 0], damage: [10, 20], speed: [100, 200], rate: 1, type: 1, number: 3, spread: 0, error: 0, recoil: 0 };
  const one = C.volley(g); assert.equal(one.units, 1); near(C.shot(g, one, 0, C.start(C.params(SHIP)), 2, 1).damage, 60);
  const many = C.volley({ ...g, number: 20, recoil: 20 }); assert.equal(many.units, 20); assert.ok(many.shots[19].delay > many.shots[1].delay && many.shots[19].lag > many.shots[1].lag);
  near(C.flown(150, C.lifeOf(150)), 63); assert.equal(C.lifeOf(90), 2); assert.equal(C.fade(150, 0, 2), 1); near(C.fade(150, 2, 2), 0);
});
test('recoil pushes against the shot, by the gun alone, and can pass the top speed', () => {
  const g = { d: [-1, 0, 0], number: 1, recoil: 200 }, p = C.params(SHIP), of = q => { const s = C.start(p); C.recoil(q, s); near(s.vx, 0); return -s.vy; };
  near(of(g), C.recoil({ d: [-1, 0, 0], number: 2, recoil: 100 }, C.start(p))); near(of({ ...g, recoil: 0 }), 0); near(of({ ...g, recoil: 100, number: 2 }), of(g));
  const all = [25, 50, 100, 200, 400, 800, 1200].map(recoil => of({ ...g, recoil })); assert.ok(all.every((v, i) => !i || v > 1.15 * all[i - 1]));
  const s = C.start(p); assert.ok(of(g) > .2 && of(g) < .35); for (let i = 0; i < 8; i++) C.recoil(g, s); assert.ok(-s.vy > p.speed); const v = s.vy; fly(p, s, {}, 25); near(s.vy, v / 2, 1e-6);
  assert.equal(C.params({}).mass, 100);
});
test('a shot on a bare hull bursts into sparks and a small fireball that grow with the damage', () => {
  const h = { x: 3, y: 4, out: 0 }, n = d => C.burn(h, d, () => .5).length, wide = d => Math.max(...C.burn(h, d, () => .5).map(q => q.size)); assert.ok(n(5) > C.sparks(h, 5).length); assert.ok(n(40) > n(5) && wide(40) > wide(5)); assert.ok(n(5000) < 150);
  for (const q of C.burn(h, 30)) { assert.ok(Math.hypot(q.x - 3, q.y - 4) < 1 && q.life > 0 && q.life < 2 && q.size > 0); q.age = q.life; assert.ok(C.sparkAt(q).every(Number.isFinite)); }
});
test('a shot stops at the first asteroid on its way, however fast it is, and throws sparks off it', () => {
  const at = (i, j) => (i === 1 && j === 0 ? { x: 15, y: 5, r: 2 } : null), h = C.hit([0, 5], [40, 5], at);
  assert.ok(h.x > 13 && h.x < 13.5); near(Math.abs(h.out), Math.PI, 1e-6); assert.equal(C.hit([0, 9], [40, 9], at), null);
  const few = C.sparks(h, 5), lots = C.sparks(h, 100); assert.ok(lots.length > few.length && lots.length < 100); const q = lots[0]; q.age = q.life; assert.ok(C.sparkAt(q).every(Number.isFinite));
});
test('a pair of guns fires together, and takes turns once the energy is short; a fully upgraded Trident then fires on forever', () => {
  const g = side => ({ side, rate: 2.5, number: 1, damage: [4, 8] }), p = C.params({ specs: { generator: { capacity: [50, 80], reload: [15, 20] }, ship: {} } }), s = C.start(p), guns = [g('L'), g('R')].map(g => ({ g, next: 0 })), log = [];
  for (let t = 1; t <= 60 * 120; t++) { C.step(p, s, { aim: s.r, rcs: true }); const f = C.trigger(guns, s, t, 1); if (f.length) log.push({ t, who: f.map(q => q.g.side).join('') }); }
  assert.equal(log[0].who.length, 2); const late = log.filter(e => e.t > 600);
  late.forEach((e, i) => { assert.equal(e.who.length, 1); if (i) { assert.notEqual(e.who, late[i - 1].who); assert.equal(e.t - late[i - 1].t, 24); } });      // 8 energy every 0.4 s is just what the generator makes
});
test('light guns fire on while a heavy pair takes turns (FuryStar); a pulse is ready when it is loaded and paid for', () => {
  const g = (side, rate, d, type = 1) => ({ g: { side, rate, number: 1, damage: [d, d], type }, next: 0 }), p = C.params({ specs: { generator: { capacity: 150, reload: 40 }, ship: {} } }), s = C.start(p), guns = [g('L', 2, 18), g('R', 2, 18), g('a', 4, 2), g('b', 4, 2)], n = {}; let seq = '';
  for (let t = 1; t <= 60 * 60; t++) { C.step(p, s, { aim: s.r, rcs: true }); for (const q of C.trigger(guns, s, t, 1)) if (t > 1200) { n[q.g.side] = (n[q.g.side] || 0) + 1; if (q.g.rate === 2) seq += q.g.side; } }
  assert.ok(n.a > 150 && n.b > 150 && Math.abs(n.L - n.R) <= 1 && !/LL|RR/.test(seq));
  const P = [g('P', 1, 30, 2)]; assert.equal(C.pulse(guns, s, 1, 1), null); s.energy = 29; assert.equal(C.pulse(P, s, 1, 1), false); s.energy = 30; assert.equal(C.pulse(P, s, 1, 1), true); C.trigger(P, s, 1, 1); s.energy = 99; assert.equal(C.pulse(P, s, 30, 1), false);
});
test('energy comes back during a dash, so a small gun fires on when the large ones have used it up (U-Afterburn)', () => {
  const p = C.params({ specs: { generator: { capacity: 800, reload: 150 }, ship: { speed: 130, rotation: 60, acceleration: 80, dash: { rate: 4, burst_speed: 120, speed: 120, acceleration: 100, initial_energy: .03, energy: .03 } } } }), s = C.start(p);
  const g = (id, dmg, rate) => ({ g: { id, damage: [dmg, dmg], rate, number: 1, type: 1 }, next: 0 }), guns = [g('rear', 20, 10), g('left', 200, 1.5), g('right', 200, 1.5)], shots = [];
  for (let t = 0; t < 1200; t++) { C.step(p, s, { aim: s.r, fire: true, rcs: true }); for (const q of C.trigger(guns, s, t, 1)) if (q.g.id === 'rear') shots.push(t); }
  assert.ok(s.dash); assert.ok(shots[shots.length - 1] > 1180); const late = shots.filter(t => t >= 600).length / 10; assert.ok(late > 3 && late < 4.5, 'half of the 7.5 a second it has without a dash: ' + late); assert.ok(shots.every((t, i) => !i || t - shots[i - 1] < 90));
});
test('the camera stays closer behind a fast ship, never swings past it, and the ship turns about its own place', () => {
  const run = v => { const c = { x: 0, y: 0, pace: 0 }, s = { x: 0, y: 0, vx: v, vy: 0 }; for (let i = 0; i < 300; i++) { s.x += v; C.follow(c, s); } const gap = s.x - c.x; s.vx = 0; let left = 0; for (let i = 0; i < 40; i++) { C.follow(c, s); assert.ok(c.x <= s.x); if (s.x - c.x > .1 * gap) left++; } return { gap, left }; };
  const [a, b, d] = [.25, .65, 4].map(run); assert.ok(a.gap > 1 && b.gap > a.gap && b.gap < 3 && d.gap < 5, [a.gap, b.gap, d.gap].join()); assert.ok(b.gap / .65 < a.gap / .25 && d.left < 25 && d.left < a.left);
  near(C.headingTo(20, 0, 3, 0), 0); near(C.headingTo(3, 20, 3, 0), Math.PI / 2);      // the pointer straight above the ship: straight up
  for (const x of [.1, 1, 2.9, 3, 9]) near(C.headingTo(x, 0, 3, 0), 0);                  // the ship never passes the pointer
  assert.equal(C.headingTo(0, 0, 3, 0), null);
});
// flies a ship straight at a rock until the rock breaks or 20 seconds are over, as the page does it
function ram(ship, mass, r, off = 0) {
  const p = C.params(ship), hull = C.outline(M.build(ship)), s = C.start(p), rock = { x: 0, y: 0, r }, o = { deep: 0, back: 0, blows: 0, still: 0, hp: C.health(r), face: 0, met: 0 }; let seed = 1, last = -99, hit = -99, idle = 0; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  s.y = -r - hull.reach - 6; s.x = off;
  for (o.t = 0; o.t < 1200 && o.hp > 0; o.t++) {
    C.step(p, s, { aim: Math.PI / 2, thrust: true, rcs: true }); const h = C.bump(hull, s, mass, rock, o.hp / C.health(r), rnd); let d = 0;
    if (h) { const press = Math.sin(s.r) * h.oy + Math.cos(s.r) * h.ox < .15; if (o.t - last > 6 || press && o.t - hit >= C.BEAT) { hit = o.t; o.blows++; d += C.strike(h, s, mass, p.speed, press); } if (o.t - last > 6) o.met++; last = o.t; d += C.grindDamage(h); o.deep = Math.max(o.deep, h.depth); o.face = Math.max(o.face, h.face.length); o.hp -= d; }
    o.back = Math.max(o.back, -s.vy / p.speed); idle = o.met && !d && Math.hypot(s.vx, s.vy) < .004 ? idle + 1 : 0; o.still = Math.max(o.still, idle);
  }
  return o;
}
test('mass against an asteroid: a light ship is thrown back once and then stays at the rock, a heavy one digs in and breaks it; none hops or comes to rest', () => {
  const a = ram(SHIP, 60, 4), b = ram(SHIP, 165, 4), c = ram(SHIP, 500, 4), say = JSON.stringify([a, b, c]);
  assert.ok(a.deep < 1 && b.deep < c.deep && c.deep > 2, say); assert.ok(a.back > .1 && a.back < .5 && b.back < .3 && c.back < .2, say); assert.ok(a.blows > 10 && c.hp <= 0 && c.t < b.t, say);
  for (const o of [a, b, c]) assert.ok(o.still < 12 && o.met <= 3, say); assert.ok(c.face > 5, 'the whole side touches');
  assert.equal(C.bump(C.outline(M.build(SHIP)), { x: 0, y: 0, vx: 0, vy: 0, r: 0 }, 100, { x: 0, y: 20, r: 4 }), null);
});
test('the outline keeps the gap between two claws open, and a rock that fits goes into it', () => {
  const bar = (x, y0, y1, w) => ({ section_segments: 8, offset: { x, y: 0, z: 0 }, position: { x: [0, 0], y: [y0, y1], z: [0, 0] }, width: [w, w], height: [10, 10], texture: [1] });
  const claw = { name: 'C', size: 1, specs: SHIP.specs, bodies: { main: bar(0, 0, 60, 60), arm: bar(60, -120, 60, 20) } }, m = M.build(claw), hull = C.outline(m), at = a => Math.max(...hull.pts.filter(q => Math.abs(C.wrap(Math.atan2(q[1], q[0]) - a)) < .04).map(q => Math.hypot(...q)));
  assert.ok(at(0) < .5 && at(Math.atan2(1.2, 2.4)) > 2.4, at(0) + ' ' + at(Math.atan2(1.2, 2.4)));
  const s = { x: 0, y: 0, vx: 0, vy: 0, r: 0 }; assert.equal(C.bump(hull, { ...s }, 100, { x: 1.9, y: 0, r: .6 }), null);
  const h = C.bump(hull, s, 100, { x: 1.9, y: 0, r: 1.4 }); assert.ok(h.face.some(q => q.y > .6) && h.face.some(q => q.y < -.6)); near(h.oy, 0, 1e-6);
});
test('the ship rears up with the recoil and comes to rest again; side guns lift their side', () => {
  const run = (g, push) => { const o = { x: 0, y: 0, vx: 0, vy: 0 }; let top = 0; C.kickLean(o, g, push); for (let i = 0; i < 60; i++) { C.swing(o); top = Math.max(top, Math.hypot(o.x, o.y)); } return { top, end: Math.hypot(o.x, o.y), o }; }, nose = { d: [-1, 0, 0] };
  const top = [.036, .066, .126, .24, .42, .66].map(push => run(nose, push)); top.forEach((q, i) => { assert.ok(q.end < .05); if (i) assert.ok(q.top > 1.3 * top[i - 1].top, 'more recoil, more lean'); }); near(top[3].top, .34, .04); assert.ok(top[5].top <= 1.1);
  const o = { x: 0, y: 0, vx: 0, vy: 0 }; C.kickLean(o, nose, .5); C.swing(o); assert.ok(o.x > 0); near(o.y, 0); const l = { x: 0, y: 0, vx: 0, vy: 0 }; C.kickLean(l, { d: [0, 1, 0] }, .5); C.swing(l); near(l.x, 0); assert.ok(l.y !== 0);
  const w = { x: 0, y: 0, vx: 0, vy: 0 }; for (let i = 0; i < 200; i++) { C.kickLean(w, nose, .8); C.swing(w); } assert.ok(Math.hypot(w.x, w.y) <= 1.1 + 1e-9);
});
test('asteroids take more damage the larger they are; heavy ships break them faster', () => {
  assert.equal(C.health(1), 6); assert.equal(C.health(5), 750); const wide = r => { const e = C.explosion({ x: 5, y: 5, r }); assert.ok(e.every(q => q.life < 2)); return Math.max(...e.map(q => Math.hypot(q.x - 5, q.y - 5) + q.size)) / r; }, blast = [1, 3, 5].map(wide); assert.ok(blast[0] < 1 && blast[1] > 1.2 * blast[0] && blast[2] > 1.2 * blast[1], blast.join()); const h = { ox: 0, oy: -1, speed: .4, depth: 2, grind: 1 }, s = { vx: 0, vy: .4 };
  near(C.strike(h, s, 500, .4, false), 160); near(C.grindDamage(h), 3); near(C.grindDamage({ ...h, grind: 0 }), 0); near(s.vy, .4);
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
test('the highlight of a hit shield stays on for a moment, goes out twice, ends within a second and starts again', () => {
  const o = { glint: C.GLINT }, lit = Array.from({ length: 70 }, () => C.glint(o)); assert.ok(lit.slice(0, 18).every(v => v === 1)); assert.equal(lit.filter((v, k) => k && !v && lit[k - 1]).length, 3); assert.ok(lit.slice(40).every(v => v === 0));
  assert.equal(C.glint({}), 0); const s = { glint: C.GLINT }; for (let t = 0; t < 300; t++) { if (t % 15 === 0) s.glint = C.GLINT; assert.equal(C.glint(s), 1); }       // under steady fire: no flicker
  const c = { glint: C.GLINT }; let last = 2; while (c.glint > 0) { const v = C.glint(c, true); assert.ok(v < last && v > 0); last = v; }
});
test('the steering circle turns the ship with a small push, thrusts past the ring and keeps the knob inside', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' ' + b), S = 60;
  assert.equal(C.stick(3, -4, S).aim, null); assert.equal(C.stick(3, -4, S).thrust, false);
  near(C.stick(0, 20, S).aim, Math.PI / 2); near(C.stick(-20, 0, S).aim, Math.PI); assert.equal(C.stick(20, 0, S).thrust, false); assert.equal(C.stick(40, 0, S).thrust, true);
  assert.equal(C.stick(33, 0, S, true).thrust, true); assert.equal(C.stick(33, 0, S, false).thrust, false); assert.equal(C.stick(29, 0, S, true).thrust, false);
  const far = C.stick(300, 400, S); near(far.aim, Math.atan2(4, 3)); assert.ok(far.thrust && Math.hypot(far.x, far.y) < S); near(C.stick(10, 5, S).x, 10);
});
test('a ship that has just come back: its highlight goes on and off twice a second, and ends', () => {
  const on = Array.from({ length: 121 }, (_, t) => C.guard(120 - t)); assert.equal(on[0], 0); assert.equal(on[120], 0); assert.equal(on.filter(Boolean).length, 60); assert.equal(on.filter((v, i) => v && !on[i - 1]).length, 4); assert.equal(C.guard(50, true), .5); assert.equal(C.guard(0, true), 0);
});
test('the eight upgrades one by one: all at the end equals the full ship, one alone changes only its own figure', () => {
  const ship = { level: 3, specs: { shield: { capacity: [100, 200], reload: [2, 4] }, generator: { capacity: [50, 90], reload: [10, 20] }, ship: { mass: 100, speed: [80, 120], rotation: [50, 90], acceleration: [60, 110] } } }, one = { shieldRegen: 1, energyRegen: 1, speed: 1.2 };
  const at = (q, o = one) => C.tuned(ship, [{ damage: [10, 20], speed: [100, 150] }], q, o), none = new Array(8).fill(0), all = new Array(8).fill(1);
  assert.deepEqual(at(none).p, C.params(ship, 0, 1.2)); assert.deepEqual(at(all).p, C.params(ship, 1, 1.2)); assert.deepEqual(at(all).arm, C.armour(ship, 1));
  const q = none.slice(); q[4] = 1; const g = at(q); assert.deepEqual(g.guns[0].damage, [20, 20]); assert.deepEqual(g.guns[0].speed, [100, 100]); assert.deepEqual(g.arm, at(none).arm);
  assert.equal(at(none, { ...one, shieldRegen: 2 }).arm.back, 2 * at(none).arm.back);
});
test('the friction factor: less of it lets a ship coast further, 1 changes nothing', () => {
  const p = C.params({ level: 1, specs: { ship: { mass: 60, speed: 100, rotation: 90, acceleration: 100 } } }, 0, 1.2), go = f => { const s = C.start(p); s.vx = 1; for (let i = 0; i < 30; i++) { const { vx, vy } = s; C.step(p, s, { aim: 0 }); C.rub(p, s, vx, vy, f); } return s.x; };
  const still = () => { const s = C.start(p); s.vx = 1; for (let i = 0; i < 30; i++) C.step(p, s, { aim: 0 }); return s.x; };
  assert.equal(go(1), still()); assert.ok(go(.5) > go(1)); assert.ok(go(2) < go(1));
});
