// The test flight without a screen: one ship among asteroids and aliens, by the same rules as the Studio's (FlightCore, AlienCore, GemCore, DuelCore), and the tests made from it.
// Chance comes from a seed, so the same ship always gives the same figures and only an edit changes them.
const C = require('../flight.js'), A = require('../aliens.js'), G = require('../gems.js'), D = require('../duel.js'), Model = require('../model.js');
const T = C.TICK, wrap = C.wrap, round = (v, d = 2) => (Number.isFinite(v) ? +v.toFixed(d) : null);
const dice = seed => { let v = (seed * 7919 + 1) % 2147483647; const next = () => { v = (v * 16807) % 2147483647; return v / 2147483647; }; next(); next(); return next; };
const MODES = { team: 1.2, survival: 1.2, other: 1 };

// what a ship brings to a flight, as gear() of the Studio's flight.js: up 0 (no upgrades) .. 1 (all of them), mod: the speed factor of the game mode. A ship of tier 7 has no upgrades.
function gear(ship, up = 1, mod = 1.2) {
  const one = Number(ship.level) >= 7, lv = one ? 0 : up, model = Model.build(ship); if (!model.bounds) throw new Error('The ship has no complete part, so it cannot fly (see check_ship).');
  if (one) for (const g of model.guns) { g.damage = [g.damage[0], g.damage[0]]; g.speed = [g.speed[0], g.speed[0]]; }
  return { up: lv, model, cargo: G.capacity(ship.level), p: C.params(ship, lv, mod), arm: C.armour(ship, lv), guns: model.guns.map(g => ({ g, v: C.volley(g, model.unit), next: 0 })), hull: C.outline(model) };
}

class World {
  // rocks: 'field' (the asteroid field of the test flight), 'none', or one rock { x, y, r } alone
  constructor(kit, { rocks = 'field', gems = false, seed = 1 } = {}) {
    Object.assign(this, kit, { rocks, rnd: dice(seed), tick: 0, s: C.start(kit.p), shield: kit.arm.full, gems: gems ? kit.cargo : 0, hurt: new Map(), broken: new Map(), touch: new Map(), queue: [], kicks: [], shots: [], bolts: [], foes: [], loose: [], dead: false, log: [],
      sum: { fired: 0, hit: 0, rocks: 0, gems: 0, kills: 0, taken: 0 } });
    this.guns = kit.guns.map(q => ({ ...q, next: 0 })); this.at = this.at.bind(this);
  }
  say(what) { this.log.push({ t: round(this.tick / T, 1), what }); }
  at(i, j) {
    let r = null; if (this.rocks === 'field') r = C.rock(i, j); else if (this.rocks !== 'none' && Math.floor(this.rocks.x / 10) === i && Math.floor(this.rocks.y / 10) === j) r = { ...this.rocks, key: 0 };
    if (!r) return null; const w = this.hurt.get(r.key); if (!w || !w.back) return r; if (this.tick < w.back) return null; this.hurt.delete(r.key); return r;
  }
  free = (x, y) => { const r = this.at(Math.floor(x / 10), Math.floor(y / 10)); return !r || Math.hypot(x - r.x, y - r.y) > r.r; };
  wear(r, damage) {                                             // damage to a rock; returns what it really took
    const w = this.hurt.get(r.key) || { hp: C.health(r.r), back: 0, r }; if (w.back) return 0; this.hurt.set(r.key, w); const took = Math.min(damage, w.hp); w.hp -= damage; if (w.hp > 0) return took;
    w.back = this.tick + C.BACK; this.broken.set(r.key, r); this.sum.rocks++; this.loose.push(...G.mine(r, this.free, this.rnd)); this.say(`An asteroid of radius ${round(r.r, 1)} breaks and drops ${G.ore(r.r)} gems`); return took;
  }
  suffer(damage) {
    if (this.dead || !(damage > 0)) return; this.sum.taken += damage; const w = G.hit(this, damage), s = this.s;
    if (w.lost > 0) for (const g of G.drop(w.lost, s, a => this.edge(a), this.hull.reach, this.free, this.rnd)) this.loose.push(Object.assign(g, { from: this.taker }));
    if (w.dead) { this.dead = true; this.say('The ship is destroyed'); }
  }
  edge(a) { return A.radius({ r: this.s.r, k: 1, radii: this.hull.radii }, a); }
  get shape() { return { x: this.s.x, y: this.s.y, r: this.s.r, k: 1, radii: this.hull.radii, reach: this.hull.reach }; }
  crash(u) {                                                    // the ship against the asteroids around it
    const { s, p, hull } = this, R = hull.reach, a = v => Math.floor((v - R) / 10), b = v => Math.floor((v + R) / 10), way = u.thrust || s.dash ? 1 : u.back ? -1 : 0;
    for (let i = a(s.x); i <= b(s.x); i++) for (let j = a(s.y); j <= b(s.y); j++) {
      const r = this.at(i, j); if (!r) continue; const w = this.hurt.get(r.key), h = C.bump(hull, s, p.mass, r, w ? w.hp / C.health(r.r) : 1, this.rnd); if (!h) continue;
      const t = this.touch.get(r.key) || { last: -99, hit: -99 }, fresh = this.tick - t.last > 6, press = way !== 0 && way * (Math.cos(s.r) * h.ox + Math.sin(s.r) * h.oy) < .15, v = Math.hypot(s.vx, s.vy); t.last = this.tick; this.touch.set(r.key, t); let damage = 0;
      if (fresh && (press || h.speed > .06)) this.say(`The ship runs into an asteroid of radius ${round(r.r, 1)}`);
      if (fresh && (press || h.speed > .06) || press && this.tick - t.hit >= C.BEAT) { t.hit = this.tick; damage = C.strike(h, s, p.mass, s.dash ? p.dash.speed : p.speed, press); }
      if (press || v > .05) damage += C.grindDamage(h);
      if (damage) { this.suffer(this.wear(r, damage)); if (this.dead) return; }
    }
  }
  tip(q) { const [x, y] = C.shotAt(q); return [x + Math.cos(q.a) * q.body, y + Math.sin(q.a) * q.body]; }
  // one tick of a shot against rocks and bodies; hit(body): what it does there. false: it is gone
  fly(q, bodies, wide, hit) {
    const a = q.age ? this.tip(q) : [q.x, q.y]; q.age += 1 / T; if (q.age >= q.life) return false;
    const b = this.tip(q), h = C.hit(a, b, this.at), f = bodies.length ? A.struck(a, b, bodies, wide) : null;
    if (f && !(h && Math.hypot(h.x - a[0], h.y - a[1]) < f.far)) { hit(f.body); return false; }
    if (h) { if (!q.alien) this.sum.hit += q.damage; this.wear(h.rock, q.damage); return false; } return true;
  }
  put(type, level, x, y, hull, child) { if (this.foes.length < A.MOST) this.foes.push(Object.assign(A.make(type, level, x, y, hull, this.rnd), { child: !!child })); }
  destroy(a) {
    const i = this.foes.indexOf(a); if (i < 0) return; this.foes.splice(i, 1); this.sum.kills++; if (this.sum.kills <= 12) this.say(`${a.s.name} (level ${a.s.level}) is destroyed`);
    const out = A.remains(a); A.ring(out.length, a.x, a.y, .5 * A.size(a), this.rnd).forEach(([x, y], k) => this.put(out[k][0], out[k][1], x, y, a.hull, true));
  }
  // One tick. u: the controls { aim, thrust, back, fire, rcs }
  step(u) {
    this.tick++; const { s, p } = this; if (this.dead) return;
    C.step(p, s, u); this.crash(u); if (this.dead) return;
    if (u.fire) for (const q of C.trigger(this.guns, s, this.tick, this.up)) { q.v.shots.forEach((b, j) => this.queue.push({ q, j, from: { r: s.r, vx: s.vx, vy: s.vy }, at: this.tick + Math.round(b.delay * T) })); this.kicks.push(q.g); }
    this.queue = this.queue.filter(b => { if (b.at > this.tick) return true; const q = C.shot(b.q.g, b.q.v, b.j, { ...s, ...b.from }, this.model.unit, this.up, this.rnd); this.sum.fired += q.damage; this.shots.push(q); return false; });
    for (const g of this.kicks.splice(0)) C.recoil(g, s);
    this.shield = Math.min(this.arm.full, this.shield + this.arm.back);
    const t = { x: s.x, y: s.y, vx: s.vx, vy: s.vy, on: true, reach: this.hull.reach };
    for (const a of this.foes.slice()) {
      const young = A.step(a, t, this.foes, this.rnd); if (young && this.brood) A.ring(young.length, a.x, a.y, .8 * A.size(a), this.rnd).forEach(([x, y], k) => this.put(young[k][0], young[k][1], x, y, this.brood, true));
      for (const q of A.shoot(a, t, this.rnd)) this.bolts.push(Object.assign(q, { alien: true }));
      const R = .6 * A.size(a) + 5; if (this.rocks !== 'none') for (let i = Math.floor((a.x - R) / 10); i <= Math.floor((a.x + R) / 10); i++) for (let j = Math.floor((a.y - R) / 10); j <= Math.floor((a.y + R) / 10); j++) { const r = this.at(i, j), d = r && A.graze(a, r); if (d) this.wear(r, d); }
      const h = A.ram(this.shape, s, p.mass, a); if (h && h.alien) { this.suffer(h.ship); if (A.wound(a, h.alien)) this.destroy(a); if (this.dead) return; }
    }
    this.bolts = this.bolts.filter(q => this.dead || this.fly(q, [this.shape], C.leastShot(q.damage).thick / 3, () => this.suffer(q.damage)));
    this.shots = this.shots.filter(q => this.fly(q, this.foes.map(A.body), 0, b => { this.sum.hit += q.damage; if (A.wound(b.alien, q.damage, q.a)) this.destroy(b.alien); }));
    this.loose = G.step(this.loose, this.dead ? [] : [this.taker], g => { this.sum.gems += g.value; });
  }
  get taker() { const w = this; return this._taker || (this._taker = { s: w.s, cargo: w.cargo, get gems() { return w.gems; }, set gems(v) { w.gems = v; }, touch: (x, y, r) => Math.hypot(x - w.s.x, y - w.s.y) < w.edge(Math.atan2(y - w.s.y, x - w.s.x)) + r }); }
}

/* ----- the pilots ----- */
const still = r => ({ aim: r, thrust: false, back: false, fire: false, rcs: true });
// towards the point (x, y), stopping `keep` units before it, round the asteroids in between
function steer(w, x, y, keep, into) {
  const s = w.s, dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy) || 1e-6, u = still(Math.atan2(dy, dx)), reach = w.hull.reach; let block = null, first = Math.min(d - 1, 30 + reach);
  for (let i = Math.floor((s.x - first - 5) / 10); i <= Math.floor((s.x + first + 5) / 10); i++) for (let j = Math.floor((s.y - first - 5) / 10); j <= Math.floor((s.y + first + 5) / 10); j++) {
    const r = w.at(i, j); if (!r || r.key === into) continue; const X = r.x - s.x, Y = r.y - s.y, on = (X * dx + Y * dy) / d, side = (Y * dx - X * dy) / d; if (on > 0 && on < first && Math.abs(side) < r.r + .8 * reach + .5) { first = on; block = { r, side }; }
  }
  if (block) { const a = Math.atan2(block.r.y - s.y, block.r.x - s.x), far = Math.hypot(block.r.x - s.x, block.r.y - s.y); u.aim = a - Math.sign(block.side || 1) * Math.min(1.7, Math.asin(Math.min(1, (block.r.r + reach + 1.5) / far))); u.thrust = true; return { u, d, blocked: true }; }
  u.thrust = d > keep && Math.cos(wrap(u.aim - s.r)) > .6; return { u, d, blocked: false };
}
// digs for gems: the nearest gem that lies ready, else the nearest asteroid, by shots or, without guns, by ramming
function miner(w) {
  const s = w.s, gun = D.mainGun(w.guns, w.up, w.p); let gem = null, near = 60;
  if (w.gems < w.cargo) for (const g of w.loose) { if (g.by || g.age < G.WAIT) continue; const [x, y] = G.at(g), d = Math.hypot(x - s.x, y - s.y); if (d < near) { near = d; gem = [x, y]; } }
  if (gem) { const k = 3000 / Math.max(1, w.p.accel) / Math.LN2; return steer(w, gem[0] - k * s.vx, gem[1] - k * s.vy, .4).u; }       // it aims at where it would come to rest, so it does not circle round the gem
  if (w.goal === undefined || !(w.goal && w.at(w.goal.i, w.goal.j)) || w.tick % 300 === 0) {
    let best = Infinity; w.goal = null; const a = Math.floor(s.x / 10), b = Math.floor(s.y / 10);
    for (let i = a - 9; i <= a + 9; i++) for (let j = b - 9; j <= b + 9; j++) { const r = w.at(i, j); if (!r) continue; const h = w.hurt.get(r.key), d = Math.hypot(r.x - s.x, r.y - s.y) - r.r + (h ? h.hp : C.health(r.r)) / 15; if (d < best) { best = d; w.goal = { i, j }; } }
  }
  const r = w.goal && w.at(w.goal.i, w.goal.j); if (!r) return { ...still(s.r), thrust: true };
  if (!gun) { const q = steer(w, r.x, r.y, 0, r.key), off = Math.abs(wrap(q.u.aim - s.r)), k = w.p.dash; if (!q.blocked && k) q.u.fire = s.dash ? off < 1 : off < .2 && q.d < 45 && s.energy >= Math.min(w.p.energy, 1.5 * k.start) && w.tick % 3 > 0; return q.u; }
  const keep = r.r + w.hull.reach + Math.min(10, .3 * gun.range), q = steer(w, r.x, r.y, keep, r.key); if (q.blocked) return q.u;
  q.u.aim = wrap(q.u.aim - gun.off); if (gun.off) q.u.thrust = q.d > keep && Math.cos(wrap(q.u.aim - s.r)) > .6; q.u.back = q.d < keep - 3; q.u.fire = q.d - r.r < .9 * gun.range && Math.abs(wrap(q.u.aim - s.r)) < Math.max(.04, Math.atan(.6 * r.r / q.d)); return q.u;
}
// fights the nearest alien with the pilot of the duels
function fighter(w, level) {
  const s = w.s, a = w.foes.reduce((q, f) => { const d = Math.hypot(f.x - s.x, f.y - s.y); return !q || d < q.d ? { f, d } : q; }, null); if (!a) return still(s.r);
  if (w.brain === undefined) { w.brain = D.brain(level, w.rnd); w.gun = D.mainGun(w.guns, w.up, w.p); }
  if (w.foe !== a.f) { w.foe = a.f; w.brain.seen = []; }
  const full = w.arm.full; return D.pilot(w.brain, { s, p: w.p, reach: w.hull.reach, share: (w.shield + w.gems) / (full + w.gems), gun: w.gun }, { s: a.f, reach: A.size(a.f), share: a.f.shield / a.f.s.shield }, w.tick, w.rocks === 'none' ? undefined : w.at, w.rnd);
}

/* ----- the tests ----- */
// The figures of a ship, and what its guns really do: how long it can keep firing, and how long it takes for asteroids
function measure(ship, up = 1, mode = 'team') {
  const kit = gear(ship, up, MODES[mode] || 1.2), { p, arm, guns, up: lv } = kit, f = C.figures(p), size = C.extent(kit.model), cost = guns.reduce((n, q) => n + C.cost(q.g, lv) * q.g.rate, 0);
  const out = {
    size: { length: round(size.length), width: round(size.width) }, speed: { top: round(f.top, 1), seconds_to_90_percent: round(f.t90), seconds_for_half_turn: round(f.half) },
    shield: { capacity: round(arm.full, 1), regen_per_second: round(arm.back * T, 1), seconds_to_refill: round(arm.full / (arm.back * T), 1) }, energy: { capacity: round(p.energy, 1), regen_per_second: round(p.reload * T, 1) }, mass: p.mass, gem_cargo: kit.cargo,
    guns: guns.map(({ g }) => { const v = C.stat(g.speed, lv), d = C.stat(g.damage, lv); return { part: g.key, type: g.type === 2 ? 'pulse' : 'stream', damage_per_volley: round(d * g.number, 1), shots: g.number, volleys_per_second: g.rate, shot_speed: round(v), range: round(C.flown(v, C.lifeOf(v)), 1), recoil: g.recoil || 0, direction_degrees: Math.round(-Math.atan2(g.d[1], -g.d[0]) * 180 / Math.PI) + 0 }; }),
  };
  if (p.dash) out.dash = { burst_speed: round(f.burst, 1), speed: round(f.dash, 1), energy_to_start: p.dash.start, energy_per_second: round(p.dash.cost * T, 1) };
  if (guns.length) {
    const w = new World(kit, { rocks: 'none' }), u = { ...still(w.s.r), fire: true }; let dry = null, five = 0;
    for (let t = 0; t < 30 * T; t++) { w.step(u); if (dry === null && guns.some(q => w.s.energy < C.cost(q.g, lv) && w.guns.every(x => w.tick >= x.next || w.s.energy < C.cost(x.g, lv)))) dry = w.tick / T; if (t === 5 * T - 1) five = w.sum.fired; }
    out.fire = { energy_per_second_wanted: round(cost, 1), burst_damage_per_second: round(cost, 1), sustained_damage_per_second: round((w.sum.fired - five) / 25, 1), seconds_until_energy_runs_short: dry === null ? null : round(dry, 1), drift_after_30_seconds: round(Math.hypot(w.s.x, w.s.y), 1) };
  }
  out.asteroids = [1.5, 3, 5].map(r => {
    const gun = D.mainGun(guns, lv, p), far = r + kit.hull.reach + (gun ? Math.min(12, .5 * gun.range) : 20), k = Math.ceil(far / 10) * 10 + 5, w = new World(kit, { rocks: { x: 5, y: k, r } }); w.s.x = 5; w.s.y = k - far; if (gun) w.s.r = wrap(Math.PI / 2 - gun.off);
    while (!w.sum.rocks && w.tick < 90 * T && !w.dead) { const u = still(gun ? wrap(Math.atan2(k - w.s.y, 5 - w.s.x) - gun.off) : Math.atan2(k - w.s.y, 5 - w.s.x)); u.fire = gun ? true : !!p.dash && (w.s.dash ? true : w.s.energy >= Math.min(p.energy, 1.5 * p.dash.start) && w.tick % 3 > 0); u.thrust = !gun; if (gun && gun.off === 0) { const d = Math.hypot(5 - w.s.x, k - w.s.y); u.thrust = d > far + 2; } w.step(u); }
    return { radius: r, health: round(C.health(r), 0), seconds_to_break: w.sum.rocks ? round(w.tick / T, 1) : null, gems_inside: G.ore(r), ...(w.sum.taken ? { shield_lost: round(w.sum.taken, 0) } : {}), ...(w.dead ? { ship_destroyed: true } : {}) };
  });
  return out;
}

const compass = r => { const d = Math.round(90 - r * 180 / Math.PI) % 360; return (d + 360) % 360; }, radians = d => wrap((90 - d) * Math.PI / 180);
const LONGEST = 180;
// A flight step by step through the asteroid field. steps: { seconds, do: 'mine' | heading | go_to, thrust, back, fire, rcs }; headings as on a compass: 0 is up (ahead at the start), 90 right
function fly(ship, steps, { up = 1, mode = 'team', gems = false, seed = 1 } = {}) {
  const w = new World(gear(ship, up, MODES[mode] || 1.2), { gems, seed }), track = [], rows = [], total = steps.reduce((n, q) => n + (Number(q.seconds) || 0), 0); if (!(total > 0)) throw new Error('Every step needs "seconds" above 0.'); if (total > LONGEST) throw new Error(`A flight can take ${LONGEST} seconds at most; these steps take ${round(total)}.`);
  const every = Math.max(1, total / 14); let next = 0;
  const row = k => rows.push({ t: round(w.tick / T, 1), step: k + 1, x: round(w.s.x, 1), y: round(w.s.y, 1), heading: compass(w.s.r), speed: round(Math.hypot(w.s.vx, w.s.vy) * T, 1), energy: round(w.s.energy, 0), shield: round(w.shield, 0), gems: w.gems });
  row(0);
  steps.forEach((q, k) => {
    let last = w.s.r;
    for (let t = Math.round(q.seconds * T); t > 0 && !w.dead; t--) {
      let u;
      if (q.do === 'mine') u = miner(w);
      else {
        u = still(last); if (Number.isFinite(q.heading)) u.aim = radians(q.heading);
        if (Array.isArray(q.go_to)) { const [x, y] = q.go_to.map(Number), z = steer(w, x, y, w.hull.reach + 15 * Math.hypot(w.s.vx, w.s.vy)); u.aim = z.d > 1 ? z.u.aim : last; u.thrust = z.u.thrust; }
        last = u.aim; if (q.thrust !== undefined) u.thrust = !!q.thrust; u.back = !!q.back; u.fire = !!q.fire; if (q.rcs === false) u.rcs = false;
      }
      w.step(u); if (w.tick / T >= next + every) { next = w.tick / T; row(k); }
      if (w.tick % 6 === 0) track.push([w.s.x, w.s.y, Math.hypot(w.s.vx, w.s.vy) / Math.max(1e-6, w.p.speed)]);
    }
  });
  row(steps.length - 1); if (!track.length) track.push([w.s.x, w.s.y, 0]);
  const X = track.map(p => p[0]), Y = track.map(p => p[1]), m = 32, rocks = [], F = n => Math.floor(n / 10);
  const wide = Math.max(40, Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)) / 2 + m, cx = (Math.max(...X) + Math.min(...X)) / 2, cy = (Math.max(...Y) + Math.min(...Y)) / 2;
  for (let i = F(cx - wide); i <= F(cx + wide); i++) for (let j = F(cy - wide); j <= F(cy + wide); j++) { const r = C.rock(i, j); if (r) rocks.push([r.x, r.y, r.r, w.broken.has(r.key)]); }
  let way = 0; track.forEach((p, i) => { if (i) way += Math.hypot(p[0] - track[i - 1][0], p[1] - track[i - 1][1]); });
  return { world: w, track, rocks, rows, distance: round(way, 0) };
}

// Aliens: the ship flown by the pilot of the duels against `count` of a kind, several times. hull(type): the outline of an alien
function battle(ship, { type, level, count, up = 1, mode = 'team', gems = false, rounds = 5, pilot = 'normal', rocks = false, hull, brood }) {
  const kit = gear(ship, up, MODES[mode] || 1.2), out = [], until = Date.now() + 15000, seconds = 120;
  for (let k = 0; k < rounds && (k === 0 || Date.now() < until); k++) {
    const w = new World(kit, { rocks: rocks ? 'field' : 'none', gems, seed: k + 1 }); w.brood = brood || hull;
    const far = Math.max(18, kit.hull.reach + 1.5 * hull.reach * A.stats(type, level).scale + 12); for (const [x, y] of A.ring(count, 0, 0, far, w.rnd)) w.put(type, level, x, y, hull);
    while (!w.dead && w.foes.length && w.tick < seconds * T) w.step(fighter(w, pilot));
    out.push({ won: !w.dead && !w.foes.length, dead: w.dead, time: w.tick / T, kills: w.sum.kills, left: w.dead ? 0 : w.shield / kit.arm.full, taken: w.sum.taken, aim: w.sum.fired ? w.sum.hit / w.sum.fired : null });
  }
  const n = out.length, mean = (R, f) => (R.length ? R.reduce((q, r) => q + f(r), 0) / R.length : null), W = out.filter(r => r.won);
  return { rounds: n, won: W.length, destroyed: out.filter(r => r.dead).length, not_finished_in_2_minutes: out.filter(r => !r.dead && !r.won).length, seconds_to_win: round(mean(W, r => r.time), 1), shield_left_when_won: W.length ? Math.round(100 * mean(W, r => r.left)) + ' %' : null, aliens_destroyed_per_round: round(mean(out, r => r.kills), 1), damage_taken_per_round: round(mean(out, r => r.taken), 0), shots_that_hit: out[0].aim === null ? null : Math.round(100 * mean(out, r => r.aim || 0)) + ' %' };
}

// Two ships, flown equally well by the computer (DuelCore.trial): the figures of the Studio's Duel test
function duel(a, b, { up = 1, mode = 'team', level = 'normal', rounds = 200 } = {}) {
  const mod = MODES[mode] || 1.2, x = gear(a, up, mod), y = gear(b, up, mod), R = [], until = Date.now() + 15000;
  do R.push(D.trial(x, y, R.length, up, level)); while (R.length < rounds && (Date.now() < until || R.length % 2));
  const q = D.tally(R), side = s => ({ rounds_won: Math.round(100 * s.won) + ' %', damage_per_second: round(s.dps, 1), shots_that_hit: s.aim === null ? null : Math.round(100 * s.aim) + ' %', shield_left_when_it_wins: s.left === null ? null : Math.round(100 * s.left) + ' %', seconds_to_win: round(s.kill, 1) });
  return { rounds: q.rounds, mean_seconds: round(q.time, 1), undecided: Math.round(100 * q.open) + ' %', ship: side(q.ships[0]), opponent: side(q.ships[1]) };
}
module.exports = { World, gear, measure, fly, battle, duel, MODES, LONGEST };
