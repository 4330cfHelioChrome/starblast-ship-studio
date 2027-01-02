const test = require('node:test'), assert = require('node:assert/strict');
const K = require('../match.js'), S = require('../sets.js'), N = require('../match-ui.js'), { build } = require('../model.js');
// made-up ships: two for every tier but the first
const ship = (level, model) => ({ name: 'S' + level + model, level, model, size: 1 + level * .15, specs: { shield: { capacity: [60 + 40 * level, 90 + 60 * level], reload: [2 + level, 3 + level] }, generator: { capacity: [40 + 20 * level, 60 + 30 * level], reload: [10 + 5 * level, 15 + 8 * level] }, ship: { mass: 50 + 40 * level, speed: [110, 135], rotation: [70, 100], acceleration: [90, 120] } },
  bodies: { main: { section_segments: 8, offset: { x: 0, y: 0, z: 0 }, position: { x: [0, 0, 0, 0], y: [-70, -60, 50, 60], z: [0, 0, 0, 0] }, width: [0, 18, 18, 0], height: [0, 10, 10, 0], texture: [4], laser: { damage: [5 * level, 8 * level], rate: 3, type: 1, speed: [140, 170], number: 1, error: 0 } } } });
const LIST = [1, 2, 3, 4, 5, 6, 7].flatMap(l => (l === 1 ? [1] : [1, 2]).map(m => ({ ship: ship(l, m), name: 'S' + l + m }))), ships = K.series(LIST);
const dice = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const make = (mode, o = {}, more = {}) => K.create({ set: K.settings(mode, o), ships, build, rnd: dice(o.pattern || 7), ...more });
const run = (M, n) => { while (n-- > 0 && !M.over) M.step(); };

test('settings: the standard values of the modes, limits, and only what belongs to the mode', () => {
  const t = K.settings('team'), s = K.settings('survival', { teams: 1, bots: 999, speed: 'x', stationSize: 3 }); assert.equal(t.teams, 3); assert.equal(t.crystal, 2); assert.equal(t.finalTime, undefined);
  assert.equal(s.teams, 0); assert.equal(s.bots, 60); assert.equal(s.speed, 1.2); assert.equal(s.stationSize, undefined); assert.equal(K.settings('team', { teams: 0 }).teams, 2); assert.equal(K.settings('team', { map: 73 }).map, 80);
});
test('a series upgrades by the rule of the game, or as its list says', () => {
  assert.deepEqual(ships[0].next, [201, 202]); assert.deepEqual(ships[ships.length - 1].next, []); const own = K.series([{ ship: ship(1, 1), next: [202, 999] }, { ship: ship(2, 1) }, { ship: ship(2, 2) }]); assert.deepEqual(own[0].next, [202]);
  const T = S.tree({ ships: [{ name: 'A', id: 'a', tier: 1, to: ['c'] }, { name: 'B', id: 'b', tier: 2, cls: ['X'] }, { name: 'C', id: 'c', tier: 2 }, { name: 'D', id: 'd', tier: 3, code: false }] }); assert.deepEqual(T.map(o => [o.code, o.next]), [[101, [202]], [201, []], [202, []]]);
  assert.equal(S.tree({ ships: [{ name: 'B', id: 'b', tier: 2, cls: ['X'] }, { name: 'C', id: 'c', tier: 2 }] }, 'Y').length, 1);
});
test('a station is a tree of parts and shuts in no place around it', () => {
  for (const size of [1, 2, 3, 4]) for (let k = 0; k < 40; k++) {
    const L = K.layout(size, k), x0 = Math.min(...L.map(m => m.x)), y0 = Math.min(...L.map(m => m.y)), at = new Set(L.map(m => Math.round(m.x - x0) + ',' + Math.round(m.y - y0))), D = [[1, 0], [0, 1], [-1, 0], [0, -1]]; assert.equal(at.size, L.length);
    let joints = 0; for (const c of at) { const [x, y] = c.split(',').map(Number); if (at.has(x + 1 + ',' + y)) joints++; if (at.has(x + ',' + (y + 1))) joints++; } assert.equal(joints, L.length - 1, 'no ring');
    for (let x = 0; x < 30; x++) for (let y = 0; y < 30; y++) { if (at.has(x + ',' + y)) continue; assert.ok(D.filter(([a, b]) => at.has(x + a + ',' + (y + b))).length < 3); assert.ok(!D.every(([a, b]) => { for (let d = 1; d < 30; d++) if (at.has(x + a * d + ',' + (y + b * d))) return true; return false; }), 'a closed yard'); }
  }
});
test('in Survival nobody is protected after the spawn', () => {
  const M = make('survival', { bots: 3 }); for (const o of M.ships) { assert.equal(o.safe, 0); assert.equal(o.shield, o.arm.full); } const o = M.ships[1]; M.wound(o, 1e6, M.ships[0]); o.down = 1; M.step(); assert.equal(o.down, 0); assert.equal(o.safe, 0);
});
test('stations: the right parts, every depot and spawn module at an end, the same number gives the same station', () => {
  for (const size of [1, 2, 3, 4]) for (let k = 1; k < 12; k++) {
    const L = K.layout(size, k), n = t => L.filter(m => m.type === t).length; assert.deepEqual([n('deposit'), n('spawning'), n('structure')], K.MODULES[size]); assert.deepEqual(L, K.layout(size, k));
    const near = m => L.filter(o => Math.abs(Math.hypot(o.x - m.x, o.y - m.y) - 1) < 1e-6).length; for (const m of L) { if (m.type !== 'structure') assert.equal(near(m), 1); assert.equal(near(m), { N: 1, NS: 2, NE: 2, NES: 3, NESW: 4 }[m.shape]); }
  }
});
test('the map has no edge: distances and asteroids go on past it, and the ring of the stations is empty', () => {
  const M = make('team', { map: 40 }); assert.equal(M.d1(399), -1); const r = M.rocks.find(Boolean), i = Math.floor(r.x / 10), j = Math.floor(r.y / 10), a = M.at(i, j), b = M.at(i + 40, j - 80); assert.equal(a.key, b.key); assert.ok(Math.abs(b.x - a.x - 400) < 1e-6 && Math.abs(b.y - a.y + 800) < 1e-6);
  for (const h of M.stations) assert.ok(M.at(Math.floor(h.x / 10), Math.floor(h.y / 10)) === null);
});
test('upgrades: gems, stats, the next ship, lives and the ship before', () => {
  const M = make('survival', { bots: 1, lives: 1 }), o = M.me; assert.equal(o.cargo, 20); assert.equal(M.upgrade(o, 0), false); o.gems = 7; const full = o.arm.full; assert.ok(M.upgrade(o, 0)); assert.equal(o.gems, 2); assert.ok(o.arm.full > full); o.gems = 20; assert.equal(M.upgrade(o, 0), false, 'tier 1 has one step');
  assert.ok(M.evolve(o, 1)); assert.equal(o.code, 202); assert.equal(o.gems, 0); assert.equal(o.lives, 1); assert.equal(o.cargo, 80);
  const foe = M.ships[1]; foe.s.x = o.s.x + 3; foe.s.y = o.s.y; foe.safe = o.safe = 0; o.shield = 0; M.shots.push({ x: o.s.x, y: o.s.y, vx: 0, vy: 0, a: 0, speed: 100, life: 1, damage: 500, lag: 0, body: .1, age: 0, o: foe, wide: .3 }); M.step(); assert.ok(o.down > 0); assert.equal(foe.kills, 1); assert.equal(o.code, 101); assert.equal(o.ups[0], 1, 'its old stats are kept'); run(M, 300); assert.equal(o.down, 0);
});
test('team: the depot takes the gems, the station grows, loses its parts and with the last depot and spawn module the team', () => {
  const M = make('team', { bots: 2, teams: 2 }), o = M.me, h = M.stations[0], d = h.modules.find(m => m.type === 'deposit'); o.gems = 20; o.loose = 0; o.s.x = d.px - .9 * h.k * Math.cos(d.r); o.s.y = d.py - .9 * h.k * Math.sin(d.r); M.step(); assert.equal(o.dock, d); run(M, 60); assert.equal(o.gems, 20, 'nothing goes before the player says so'); const stay = o.stay; o.level = 3; assert.ok(M.donate(o)); run(M, 30); assert.equal(o.stay, stay); assert.deepEqual(M.fx.gave, [3]); assert.ok(M.donate(o), 'stop'); run(M, 90); assert.equal(o.gems, 17); assert.equal(o.stay, stay - 90); assert.ok(M.donate(o)); assert.equal(h.gems, 3); assert.equal(o.gems, 17); run(M, 30 * 6); assert.equal(o.giving, false); assert.equal(M.donate(o), false); assert.equal(h.gems, 20); assert.equal(o.gems, 0); assert.equal(o.credits, 20); o.level = 1; assert.equal(M.under(o, o.s.x, o.s.y), 1); assert.ok(Math.hypot(o.s.x - d.px, o.s.y - d.py) < .5, 'it is inside'); o.credits = 100; assert.ok(M.buy(o, 'rocket')); assert.equal(o.ammo.rocket, 4); assert.ok(M.leave(o));
  assert.equal(M.reachOf(o), 3); M.give(h, 780); assert.equal(h.level, 2); assert.equal(h.gems, 0); assert.equal(M.reachOf(o), 4);
  const foe = M.stations[1]; for (const m of foe.modules) if (m.type !== 'structure') { m.shield = 1; M.shots.push({ x: m.px, y: m.py, vx: 0, vy: 0, a: 0, speed: 100, life: 1, damage: 50, lag: 0, body: .1, age: 0, o, wide: .3 }); } M.step(); assert.equal(foe.alive, false); assert.equal(M.over.team, 0);
});
test('a destroyed part comes back for a share of the upgrade cost, and friendly shots do nothing', () => {
  const M = make('team', { bots: 1, teams: 2, stationCapacity: 4 }), h = M.stations[0], m = h.modules[0], shot = (o, at) => M.shots.push({ x: at.px, y: at.py, vx: 0, vy: 0, a: 0, speed: 100, life: 1, damage: 50, lag: 0, body: .1, age: 0, o, wide: .3 }); shot(M.me, m); M.step(); assert.equal(m.shield, m.full); m.shield = 1; shot(M.ships[1], m); M.step(); assert.equal(m.alive, false); M.give(h, 199); assert.equal(m.alive, false); M.give(h, 1); assert.equal(m.alive, true); assert.equal(h.gems, 0);
});
test('the own station stops a ship from every side, and its depot opens only at the entrance', () => {
  for (let i = 0; i < 24; i++) {
    const M = make('team', { bots: 1, teams: 2 }), o = M.me, h = M.stations[0], d = h.modules.find(m => m.type === 'deposit'), a = Math.PI * i / 12, off = Math.abs(((a - d.r - Math.PI) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI), R = h.k + o.hull.reach + 3;
    o.loose = 0; o.s.x = d.px + R * Math.cos(a); o.s.y = d.py + R * Math.sin(a); o.s.vx = o.s.vy = 0; o.s.r = a + Math.PI; let near = 99; for (let k = 0; k < 240 && !o.dock; k++) { o.u.aim = Math.atan2(d.py - o.s.y, d.px - o.s.x); o.u.thrust = true; o.shield = o.arm.full; M.step(); near = Math.min(near, Math.hypot(o.s.x - d.px, o.s.y - d.py)); }
    if (off < .35) assert.equal(o.dock, d, 'through the entrance ' + i); if (off > 1.2) { assert.equal(o.dock, null, 'not from the side ' + i); assert.ok(near > .8 * h.k, 'not through the wall ' + i + ' ' + near); } assert.equal(o.deaths, 0);
  }
});
test('ships that touch push and hurt each other, friends too, but friends get no points for it', () => {
  for (const team of [0, 1]) {
    const M = make('team', { bots: 2, teams: 2 }), a = M.ships[0], b = M.ships.find(o => o !== a && o.team === team) || M.ships.find(o => o !== a); b.team = team; a.team = 0; const x = M.stations[0].x + 200, y = M.stations[0].y; M.rocks.fill(null);
    for (const [o, d, v] of [[a, 0, .3], [b, a.hull.reach + b.hull.reach + 1, -.3]]) { o.bot = false; o.dock = null; o.down = o.safe = o.loose = o.undock = 0; Object.assign(o.u, { thrust: false, back: false, fire: false, launch: false }); Object.assign(o.s, { x: x + d, y, r: 0, vx: v, vy: 0 }); o.u.aim = 0; o.shield = o.arm.full; }
    let low = 1, near = Infinity; for (let i = 0; i < 90; i++) { M.step(); low = Math.min(low, a.shield / a.arm.full); near = Math.min(near, M.d1(b.s.x - a.s.x)); } assert.ok(near > 0, 'they went through each other'); assert.ok(b.s.vx > -.05 || M.d1(b.s.x - a.s.x) > near); assert.ok(low < 1); assert.equal(a.hitBy === b, team === 1);
  }
});
test('without a spawn module the ships of a team come back somewhere else and without protection', () => {
  const M = make('team', { bots: 2, teams: 2 }), o = M.ships[0], h = M.stations[o.team], back = () => { o.dock = null; o.down = 1; M.step(); }; back(); assert.ok(o.safe > 0 && Math.hypot(M.d1(o.s.x - h.x), M.d1(o.s.y - h.y)) < 3 * h.k * h.size);
  for (const m of h.modules) if (m.type === 'spawning') m.alive = false; const at = new Set(); for (let i = 0; i < 5; i++) { back(); assert.equal(o.safe, 0); assert.equal(o.shield, o.arm.full); for (const q of M.stations) assert.ok(Math.hypot(M.d1(o.s.x - q.x), M.d1(o.s.y - q.y)) > 2 * q.k * q.size); at.add(Math.round(o.s.x)); } assert.ok(at.size > 3);
});
test('bots do not stand still', () => {
  for (const mode of ['team', 'survival']) { const M = make(mode, { bots: 8 }), still = new Map(); let all = 0, idle = 0; for (let i = 0; i < 7200; i++) { M.step(); for (const o of M.ships.filter(o => o.bot)) { if (o.down || o.dock || o.out) { still.set(o, 0); continue; } all++; const n = Math.hypot(o.s.vx, o.s.vy) < .04 ? (still.get(o) || 0) + 1 : 0; still.set(o, n); if (n > 180) idle++; } } assert.ok(idle < .02 * all, mode + ': ' + (100 * idle / all).toFixed(1) + ' %'); }
});
test('the compiled size of a ship counts where only the scale differs from its code', () => {
  const C = require('../flight.js'), s = ship(3, 1), R = C.outline(build(s)).radii, shape = k => Array.from({ length: 50 }, (_, i) => k * R[2 * i]); assert.equal(C.sized(s, build), s);
  assert.equal(C.sized({ ...s, typespec: { shape: shape(1.03) } }, build).size, s.size); assert.ok(Math.abs(C.sized({ ...s, typespec: { shape: shape(1.2) } }, build).size - 1.2 * s.size) < .02); assert.equal(C.sized({ ...s, typespec: { shape: shape(0) } }, build).size, s.size);
});
test('pods: bought for 120 credits in the depot, at most as many as the tier; attack pods hurt ships, mining pods asteroids only, defense pods take shots, and a destroyed ship can leave some behind', () => {
  const M = make('team', { bots: 5, teams: 2 }), o = M.me, d = M.stations[0].modules.find(m => m.type === 'deposit'); assert.equal(M.buy(o, 'attack'), false); o.credits = 1000; o.level = 3; o.dock = d; o.docked = 0; o.stay = 1e9; for (const t of ['attack', 'mining', 'defense']) assert.ok(M.buy(o, t)); assert.equal(o.credits, 640); assert.equal(M.buy(o, 'mining'), false); run(M, 5); assert.equal(o.pods.length, 3);
  o.dock = null; const f = M.ships.find(q => q.team !== o.team); M.step = (g => () => { f.s.x = o.s.x + 14; f.s.y = o.s.y; f.s.vx = f.s.vy = 0; f.safe = o.safe = 0; f.down = 0; f.u.fire = false; o.shield = o.arm.full; o.u.fire = false; for (const p of o.pods) p.shield = p.t.shield; g(); })(M.step); for (const q of M.ships) if (q !== o && q !== f) { q.out = true; } o.s.x = M.half - 3; o.s.y = 0; o.undock = o.loose = 1e9; f.arm = { ...f.arm, back: 0 }; const b = f.shield = 60; run(M, 180); assert.ok(f.shield < b, 'the attack pod fires over the edge of the map');
  for (let k = 0; k < 20 && !M.loot.length; k++) { o.down = 0; o.pods = []; for (let i = 0; i < 6; i++) M.podFor(o, 'mining'); o.gems = 0; o.shield = 1; o.safe = 0; M.wound(o, 1e6, f); } assert.ok(M.loot.length > 0); assert.equal(o.pods.length, 0);
  o.down = 0; o.ammo = { rocket: 4 }; o.arm2 = 'rocket'; o.credits = 50; o.gems = 0; o.shield = 1; o.safe = 0; M.wound(o, 1e6, f); assert.deepEqual(o.ammo, {}); assert.equal(o.arm2, null); assert.equal(o.credits, 50, 'bought weapons are lost, credits are not');
});
test('the warning comes when the shield of the own ship is used up, at most every five seconds', () => {
  const M = make('team', { bots: 1, teams: 2 }), o = M.me; o.safe = 0; o.gems = 0; o.shield = 1.5; const hit = () => M.wound(o, 1.2, null, null, true); hit(); assert.equal(M.fx.warn, true); M.fx.warn = false; o.shield = 1.5; hit(); assert.equal(M.fx.warn, false); M.tick += 400; o.shield = 1.5; hit(); assert.equal(M.fx.warn, true);
});
test('survival: the last phase starts by time, gives one life each and ends with one ship', () => {
  const M = make('survival', { bots: 6, finalTime: 1, map: 20 }, { player: false }); run(M, 3601); assert.ok(M.final); assert.ok(M.ships.every(o => o.lives === 1)); run(M, 60 * 60 * 9); assert.ok(M.over, 'the bots look for each other'); assert.ok(M.ships.filter(o => !o.out).length <= 1);
});
test('bots dig, grow, bring gems home and fight; everything stays a number', () => {
  const M = make('team', { bots: 9, map: 60 }, { player: false }); for (let k = 0; k < 40; k++) { run(M, 600); for (const o of M.ships) assert.ok(isFinite(o.s.x + o.s.y + o.s.vx + o.shield + o.gems) && o.gems >= 0 && o.gems <= o.cargo + 1e-6); } assert.ok(Math.max(...M.ships.map(o => o.level)) >= 3); assert.ok(M.stations.some(h => h.level > 1 || h.gems > 0)); assert.ok(M.ships.some(o => o.score > 50));
});
test('the parts of a station: read from the page of the game as it is written there, and plain ones of our own', () => {
  const part = (type, hook) => `add({type:"${type}",${hook ? `hook:"${hook}",` : ''}id:"x",generate(t){const e=new Zz9(t).qQ1(4);const n={type:"${type}",size:.5,bodies:[]};n.bodies.main={v:e};return n}})`, page = `a;(STATION_MODULES=new this.StationModules).${[part('deposit'), part('spawning'), ...['N', 'NS', 'NE', 'NES', 'NESW'].map(h => part('structure', h))].join(',STATION_MODULES.')},this.StationModel=class{}`;
  const o = N.sort(JSON.parse(JSON.stringify(new Function(N.program(page))()))); assert.equal(o.NES.length, 3); assert.ok(o.deposit[0].bodies.main.v < 4); assert.throws(() => N.program('nothing')); for (const k in N.plain) for (const m of N.plain[k]) assert.ok(build({ ...m, name: k, size: .5 }).faces.length > 20);
});
test('every bot has a name of the game, a job and a ship tree that can be flown', () => {
  const M = make('team', { bots: 17, teams: 3 }), by = new Map(ships.map(e => [e.code, e])), bots = M.ships.filter(o => o.bot); assert.ok(bots.every(o => K.NAMES.includes(o.call))); assert.equal(K.NAMES.length, 44);
  for (const o of bots) { assert.ok(K.ROLES[o.role]); assert.equal(o.tree[0], o.code); o.tree.slice(1).forEach((c, i) => assert.ok(by.get(o.tree[i]).next.includes(c))); }
  for (const t of [0, 1, 2]) for (const r of ['miner', 'fighter', 'raider', 'support']) assert.ok(M.ships.some(o => o.team === t && o.role === r), t + r); const many = make('team', { bots: 60, teams: 2 }).ships.map(o => o.call); assert.ok(many.filter(n => n !== 'You').every(n => K.NAMES.includes(n)), 'plain names, without numbers'); assert.ok(new Set(many).size < many.length, 'several bots may have the same name'); assert.equal(new Set(M.stations.map(h => h.name)).size, 3);
});
test('a team attacks with ships of tier 6 and 7 when it is strong enough or a station is weak, and not at the start', () => {
  const go = (level, hurt, minutes, dare = true) => { const M = make('team', { bots: 12, teams: 2, map: 60 }, { player: false }); M.tick = minutes * 3600; for (const o of M.ships) { const e = ships.find(q => q.level === (o.team ? 1 : level)); Object.assign(o, { entry: e, level: e.level, code: e.code }); if (o.mind) Object.assign(o.mind, { dareOf: e.level, dareTo: Infinity, dare }); } if (hurt) for (const m of M.stations[1].modules.slice(1)) m.alive = false; run(M, 400); return M.stations[0].raid; };
  assert.ok(!go(1, false, 3)); assert.ok(!go(4, true, 12)); assert.ok(go(6, true, 12)); assert.ok(!go(6, true, 12, false)); const r = go(7, true, 30); assert.equal(r.target.team, 1); assert.ok(r.with.size >= 2);
});
test('the best of a team: destroyed ships, gems, healing', () => { const M = make('team', { bots: 5, teams: 2 }), [a, b] = M.ships.filter(o => o.team === 1); a.kills = 2; b.kills = 1; b.given = 50; assert.deepEqual(M.best(1), { killer: a, giver: b, healer: null }); assert.equal(M.best(0).killer, null); });
const place = (M, L) => { M.rocks.fill(null); const x = M.stations[0] ? M.stations[0].x + 200 : 0, y = M.stations[0] ? M.stations[0].y : 0; L.forEach(([o, dx, vx = 0]) => { o.bot = false; o.dock = null; o.down = o.safe = o.loose = o.undock = 0; Object.assign(o.u, { thrust: false, back: false, fire: false, launch: false, aim: 0 }); Object.assign(o.s, { x: x + dx, y, r: 0, vx, vy: 0 }); o.shield = o.arm.full; }); };
test('a ship that has just come back is solid, but takes no damage', () => {
  const M = make('team', { bots: 2, teams: 2 }), a = M.ships[0], b = M.ships.find(o => o.team === 1); place(M, [[a, 0, .3], [b, a.hull.reach + b.hull.reach + 1, -.3]]); a.safe = 600; let low = 1, near = 9;
  for (let i = 0; i < 90; i++) { M.step(); low = Math.min(low, b.shield / b.arm.full); near = Math.min(near, M.d1(b.s.x - a.s.x)); assert.equal(a.shield, a.arm.full); } assert.ok(near > 0 && low < 1);
});
test('a destroyed ship loses half of its points, and the more it had the more its destroyer gets', () => {
  const won = score => { const M = make('team', { bots: 2, teams: 2 }), a = M.ships[0], b = M.ships.find(o => o.team === 1); place(M, [[a, 0], [b, 60]]); b.score = score; a.score = 0; b.gems = 0; M.wound(b, 1e6, a); assert.ok(b.down > 0); assert.equal(b.score, score / 2); assert.equal(M.fx.rips.length, 0); return a.score; }; assert.equal(won(0), 10); assert.equal(won(1000), 260);
});
test('the weapon store of Survival opens anywhere and turns gems into credits, that of Team only in the depot', () => {
  const M = make('survival', { bots: 1 }), o = M.me; place(M, M.ships.map((q, i) => [q, 80 * i])); o.credits = 90; o.gems = 12; assert.ok(!M.buy(o, 'rocket')); assert.ok(M.market(o)); assert.ok(!M.buy(o, 'rocket')); assert.ok(M.donate(o)); run(M, 12 * 30 + 5); assert.equal(o.gems, 0); assert.equal(o.credits, 102); assert.equal(o.score, 0);
  assert.ok(M.buy(o, 'rocket')); assert.equal(o.ammo.rocket, 4); M.market(o, false); assert.ok(!M.buy(o, 'mine')); const T = make('team'); assert.ok(!T.market(T.me));
});
test('signals: the bots of the team answer and do it', () => {
  const M = make('team', { bots: 8, teams: 2 }), me = M.me, L = M.ships.filter(o => o.bot && o.team === 0); run(M, 300); for (const o of L) { o.s.x = me.s.x + 20; o.s.y = me.s.y; o.shield = o.arm.full; } assert.ok(!M.say(me, 'Z')); assert.ok(M.say(me, 'F')); assert.equal(L.filter(o => o.order && o.order.kind === 'follow').length, 3); run(M, 150); assert.ok(L.some(o => o.said === 'Y')); M.say(me, 'T'); assert.ok(L.every(o => !o.order)); assert.equal(me.said, 'FT');
});
test('teams in Survival: at most three, allies let each other be, and in the end only one can win', () => {
  const M = make('survival', { bots: 4, map: 40 }), me = M.me, [a, b, c] = M.ships.filter(o => o.bot); a.mind = { ...a.mind, social: 1 }; a.s.x = me.s.x + 15; a.s.y = me.s.y; assert.ok(M.say(me, 'T')); assert.ok(M.allied(me, a)); M.wound(a, 1, me); assert.ok(M.allied(me, a), 'a stray shot is forgiven');
  a.safe = 0; for (let i = 0; i < 8; i++) M.wound(a, .1 * a.arm.full, me); assert.ok(!M.allied(me, a), 'an attack is not'); const Q = make('survival', { bots: 6, finalTime: 1, map: 20 }, { player: false }); Q.ships.slice(0, 3).forEach(o => { o.mind.social = 1; }); run(Q, 60 * 60 * 12); assert.ok(Q.over && Q.ships.filter(o => !o.out).length <= 1);
});
test('bots keep clear of asteroids and shoot back', () => {
  const M = make('survival', { bots: 12, map: 60 }, { player: false }); let n = 0, back = 0; const hit = new Map(); for (let i = 0; i < 60 * 60 * 8; i++) { M.step(); for (const o of M.ships) { if (o.hitAt === M.tick && !(hit.get(o) > M.tick - 600)) hit.set(o, M.tick); if (hit.get(o) === M.tick - 120 && !o.down) { n++; if (o.mind.goal === 'fight') back++; } } } assert.ok(n > 10 && back / n > .5, back + ' of ' + n); assert.ok(M.ships.reduce((a, o) => a + o.deaths, 0) < 40);
});
test('bots of a match can have materials and laser shapes of their own, as standard they have none', () => {
  const A = make('team', { bots: 12 }), B = make('team', { bots: 12, looks: true, beams: true }), of = (M, k) => new Set(M.ships.filter(o => o.bot).map(o => o[k])); assert.equal(of(A, 'look').size, 1); assert.equal(of(A, 'style').size, 1); assert.ok(of(B, 'look').size + of(B, 'style').size > 2); assert.ok(B.ships.filter(o => o.bot && !o.ecp).every(o => o.look === A.ships.find(q => q.bot).look && o.style === A.ships.find(q => q.bot).style));
});
test('ships that stand in one another at the start pass through until they are apart, then they collide', () => {
  const M = make('survival', { bots: 1, map: 40 }), me = M.me, b = M.ships.find(o => o.bot); const put = (o, x) => Object.assign(o.s, { x, y: 0, vx: 0, vy: 0 }); M.rocks.length = 0; me.safe = b.safe = 0; me.thru = new Set([b]); b.thru = new Set([me]);
  const hold = () => { b.u = { aim: 0 }; b.mind.next = Infinity; }; put(me, 0); put(b, 1); hold(); M.step(); assert.ok(Math.hypot(b.s.x - me.s.x, b.s.y - me.s.y) < 2, 'not pushed apart'); assert.ok(me.thru.has(b));
  put(b, 60); hold(); M.step(); assert.ok(!me.thru.has(b) && !b.thru.has(me)); put(me, 0); put(b, 1); for (let i = 0; i < 30; i++) { hold(); M.step(); } assert.ok(Math.hypot(b.s.x - me.s.x, b.s.y - me.s.y) > 2, 'pushed apart now');
});
test('one ship after the other leaves the spawn modules, the player first', () => {
  const M = make('team', { bots: 20, teams: 2 }), out = []; assert.ok(!M.me.down); for (let i = 0; i < 600; i++) { M.step(); out.push(M.ships.filter(o => !o.down).length); } assert.ok(out[0] < M.ships.length); assert.equal(out[599], M.ships.length); assert.ok(out.every((n, i) => !i || n - out[i - 1] <= 2 * 4), 'not all at once');
});
test('a shot that hits at once is still seen for a moment', () => {
  const M = make('survival', { bots: 1, map: 40 }), me = M.me, b = M.ships.find(o => o.bot); M.eye = { x: 0, y: 0, r: 60 }; me.safe = b.safe = 0; me.thru = b.thru = new Set(); Object.assign(me.s, { x: 0, y: 0, vx: 0, vy: 0, r: 0 }); Object.assign(b.s, { x: me.hull.reach + b.hull.reach + .3, y: 0, vx: 0, vy: 0 }); b.mind.next = Infinity; Object.assign(me.u, { aim: 0, fire: true }); let seen = 0; for (let i = 0; i < 40; i++) { b.u = { aim: 0 }; M.step(); if (M.fx.stubs.length) seen++; } assert.ok(seen > 5, 'frames with it: ' + seen); me.u.fire = false; for (let i = 0; i < 60; i++) { b.u = { aim: 0 }; M.step(); } assert.equal(M.fx.stubs.filter(q => q.o === me).length, 0);
});
