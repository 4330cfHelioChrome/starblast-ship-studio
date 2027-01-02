const test = require('node:test');
const assert = require('node:assert');
const C = require('../flight.js');
const D = require('../duel.js');

let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const code = (o = {}) => ({ specs: { shield: { capacity: [100, 100], reload: [3, 3] }, generator: { capacity: [60, 60], reload: [20, 20] }, ship: { mass: 100, speed: [120, 120], rotation: [110, 110], acceleration: [110, 110], ...o } } });
const gun = (o = {}) => ({ p: [0, 0, 0], d: [-1, 0, 0], damage: [10, 10], speed: [180, 180], rate: 4, number: 1, recoil: 0, error: 0, spread: 0, type: 1, ...o });
const round = (r = 2) => ({ reach: r, radii: Array(100).fill(r), pts: Array.from({ length: 40 }, (_, k) => [r * Math.cos(k * Math.PI / 20), r * Math.sin(k * Math.PI / 20)]) });
const side = (s, o = {}, guns = [gun()]) => { const p = C.params(code(o), 1, 1); return { s: { ...C.start(p), ...s }, p, reach: 2, share: 1, gun: D.mainGun(guns.map(g => ({ g }))) }; };

test('the main gun is the direction most of the damage goes', () => {
  const g = D.mainGun([{ g: gun() }, { g: gun({ d: [1, 0, 0], damage: [2, 2] }) }]); assert.ok(Math.abs(g.off) < 1e-6); assert.equal(g.big, 10); assert.ok(Math.abs(g.range - 63) < 1);
  assert.ok(Math.abs(Math.abs(D.mainGun([{ g: gun({ d: [0, 1, 0] }) }]).off) - Math.PI / 2) < 1e-6); assert.equal(D.mainGun([]), null);
});
test('the pilot aims ahead of a moving ship so that the shot meets it, also from a moving ship', () => {
  for (const [vx, vy, mx, my] of [[0, .4, 0, 0], [-.3, .2, .3, .1], [.2, -.4, 0, -.4]]) {
    const s = { x: 0, y: 0, vx: mx, vy: my }, f = { x: 22, y: 6, vx, vy }, q = D.lead(s, f, 180), [x, y] = C.shotAt({ x: 0, y: 0, vx: mx, vy: my, a: q.a, speed: 180, lag: 0, age: q.t });
    assert.ok(Math.hypot(x - (f.x + vx * 60 * q.t), y - (f.y + vy * 60 * q.t)) < .3);
  }
});
test('the pilot turns to the other ship, closes in and fires; it holds its fire while it looks away', () => {
  const me = side({ x: 0, y: 0, r: Math.PI }), foe = side({ x: 45, y: 0 }), b = D.brain('hard', rnd); let first = null, near = 99; assert.equal(D.pilot(b, me, foe, 1, undefined, rnd).fire, false);
  for (let t = 2; t < 400; t++) { const u = D.pilot(b, me, foe, t, undefined, rnd); if (u.fire && first === null) { first = t; assert.ok(Math.abs(C.wrap(me.s.r - Math.atan2(-me.s.y, 45 - me.s.x))) < .3); } C.step(me.p, me.s, u); near = Math.min(near, Math.hypot(me.s.x - 45, me.s.y)); }
  assert.ok(first !== null && first < 200, String(first)); assert.ok(near < 30, String(near));
});
test('a ship that only rams dashes at the other one', () => {
  const me = side({ r: 0 }, { dash: { rate: 2, burst_speed: [200, 200], speed: [150, 150], acceleration: [70, 70], initial_energy: [30, 30], energy: [10, 10] } }, []), foe = side({ x: 25, y: 4 }), b = D.brain('hard', rnd); let near = 99, dashed = false;
  for (let t = 1; t < 300; t++) { C.step(me.p, me.s, D.pilot(b, me, foe, t, undefined, rnd)); dashed = dashed || me.s.dash; near = Math.min(near, Math.hypot(me.s.x - 25, me.s.y - 4)); } assert.ok(dashed); assert.ok(near < 3, String(near));
});
test('the pilot flies round an asteroid on its way', () => {
  const at = (i, j) => (i === 2 && j === 0 ? { x: 25, y: .5, r: 4 } : null), me = side({ r: 0 }), foe = side({ x: 60, y: 0 }), b = D.brain('normal', rnd); let gap = 99;
  for (let t = 1; t < 240; t++) { C.step(me.p, me.s, D.pilot(b, me, foe, t, at, rnd)); gap = Math.min(gap, Math.hypot(me.s.x - 25, me.s.y - .5) - 4); } assert.ok(gap > 0, String(gap)); assert.ok(me.s.x > 25);
});
test('a ship with a dash and guns that point backwards rams too, nose first', () => {
  const dash = { rate: 4, burst_speed: [200, 200], speed: [150, 150], acceleration: [70, 70], initial_energy: [1, 1], energy: [1, 1] }, rear = gun({ d: [1, 0, 0], recoil: 50 }), G = [{ g: rear }], p = C.params(code({ dash }), 1, 1);
  assert.ok(Math.abs(D.mainGun(G).off) > 3); assert.ok(D.mainGun(G, 1, C.params(code(), 1, 1))); assert.equal(D.mainGun(G, 1, p), null); assert.ok(D.mainGun([{ g: gun() }, { g: gun() }, { g: rear }], 1, p));
  const rammer = ship({ dash, mass: 600 }, [rear], 400); let won = 0; for (let k = 0; k < 4; k++) { const r = D.trial(rammer, ship(), k, 1, 'normal'); won += r.won === 0 ? 1 : 0; assert.ok(r.ships[0].dealt > r.ships[0].hit); } assert.ok(won >= 3, String(won));
});
test('ships push each other apart; the lighter one is hurt more, and a dash hurts more than it costs', () => {
  const ship = (x, v, mass, dash) => ({ s: { x, y: 0, vx: v, vy: 0, r: 0, dash }, hull: round(), p: { mass, speed: .5 }, u: {}, held: 0, on: 0 });
  assert.equal(D.clash(ship(0, 0, 100), ship(9, 0, 100)), null);
  const a = ship(0, .5, 400), b = ship(3.5, -.5, 100), h = D.clash(a, b); assert.ok(a.s.vx < .5 && b.s.vx > 0); assert.ok(h.b > 3 * h.a && h.a > 0); assert.ok(Math.abs(h.out) - Math.PI < 1e-6); assert.ok(h.blow && h.face.length > 1); a.s.vx = .5; b.s.vx = -.5; const g = D.clash(a, b); assert.ok(!g.blow && g.a < h.a / 10);       // the next blow only after a while
  const p = ship(0, .9, 300, true), q = ship(3.5, 0, 300), k = D.clash(p, q); assert.ok(Math.abs(k.b - 4 * k.a) < 1e-6);
});
test('ships that press on stay together and keep wearing each other down; ships that only drift past each other do not', () => {
  const run = thrust => {
    const S = [0, 1].map(k => ({ ...side({ x: k ? 3.6 : 0, r: k ? Math.PI : 0 }, { mass: 200 }), hull: round(), held: 0, on: 0, lost: 0 })), out = { blows: 0, late: 0, apart: 0 };
    for (let t = 0; t < 600; t++) {
      for (const [k, o] of S.entries()) { const w = S[1 - k].s; o.u = { aim: Math.atan2(w.y - o.s.y, w.x - o.s.x), thrust, rcs: true }; C.step(o.p, o.s, o.u); D.count(o); } const h = D.clash(S[0], S[1]); out.apart = Math.max(out.apart, Math.hypot(S[0].s.x - S[1].s.x, S[0].s.y - S[1].s.y));
      if (h) { if (h.blow) out.blows++; S[0].lost += h.a; S[1].lost += h.b; if (t >= 300) out.late += h.a; }
    }
    return { ...out, lost: S.map(o => o.lost) };
  };
  const on = run(true), off = run(false); assert.ok(on.blows >= 15 && on.apart < 5, JSON.stringify(on)); assert.ok(on.late > 30 && on.late < 150, JSON.stringify(on)); assert.ok(Math.abs(on.lost[0] - on.lost[1]) < 1e-6); assert.ok(off.lost[0] < 5, JSON.stringify(off));
});
const ship = (o = {}, guns = [gun()], shield = 100) => ({ p: C.params(code(o), 1, 1), arm: { full: shield, back: .05 }, hull: round(), model: { unit: .2 }, guns: guns.map(g => ({ g, v: C.volley(g, .2) })) });
const test60 = (a, b) => D.tally(Array.from({ length: 60 }, (_, k) => D.trial(a, b, k, 1, 'normal')));
test('the duel test: two equal ships win equally often, and the same ships always give the same figures', () => {
  const a = ship(), r = test60(a, a); assert.equal(r.rounds, 60); assert.equal(r.ships[0].won, r.ships[1].won); assert.ok(Math.abs(r.ships[0].dps - r.ships[1].dps) < 1e-9); assert.ok(r.open < .2 && r.ships[0].aim > .1 && r.ships[0].aim <= 1); assert.deepEqual(test60(a, a), r);
});
test('the duel test: a better shield, stronger guns or both show in the figures, on either side', () => {
  const a = ship(), base = test60(a, a), tough = test60(ship({}, [gun()], 150), a), strong = test60(ship({}, [gun({ damage: [15, 15], rate: 3 })]), a), other = test60(a, ship({}, [gun()], 150));
  assert.ok(tough.ships[0].won > .7, String(tough.ships[0].won)); assert.equal(other.ships[1].won, tough.ships[0].won); assert.ok(strong.ships[0].dps > base.ships[0].dps); assert.ok(tough.ships[0].kill > 0 && tough.ships[0].left > 0);
});
test('the duel test ends when nobody can win', () => {
  const none = ship({ speed: [30, 30] }, []), r = D.trial(none, none, 0, 1, 'normal'); assert.equal(r.won, null); assert.equal(r.time, 60); const q = D.tally([r]); assert.equal(q.open, 1); assert.equal(q.ships[0].aim, null); assert.equal(q.ships[0].kill, null);
});
