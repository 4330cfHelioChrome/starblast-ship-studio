const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../arcade'), K = require('../match'), A = require('../aliens'), { gameShip } = require('../ship-edit'), { build } = require('../model');
const ship = (level, model, name) => gameShip({ name, level, model, size: 1, specs: { shield: { capacity: [60 * level, 90 * level], reload: [3, 5] }, generator: { capacity: [50 * level, 70 * level], reload: [20 * level, 30 * level] }, ship: { mass: 60 + 30 * level, speed: [110, 130], rotation: [90, 120], acceleration: [100, 120] } },
  bodies: { main: { section_segments: 8, offset: { x: 0, y: 0, z: 0 }, position: { x: [0, 0, 0], y: [-60, 0, 50], z: [0, 0, 0] }, width: [0, 14, 0], height: [0, 10, 0], texture: [4], laser: { damage: [8 * level, 10 * level], rate: 4, type: 1, speed: [150, 180], number: 1, error: 0 } } } });
const ships = K.series([[1, 1], [2, 1], [2, 2], [3, 1], [3, 2], [3, 3], [4, 1], [4, 2]].map(([l, m]) => ({ code: 100 * l + m, name: `S${l}${m}`, ship: ship(l, m, `S${l}${m}`) })));
function make(mode, set = {}, player = false, seed = 7) { let s = seed; const rnd = () => { s = s * 16807 % 2147483647; return s / 2147483647; }; return K.create({ set: K.settings(mode, set), ships, build, player, rnd }); }
// plays on; nobody may stand still for long
function run(M, minutes, each = () => {}) {
  const still = new Map(); while (!M.over && M.tick < minutes * 3600) { M.step(); each(); for (const o of M.ships) { const calm = o.bot && !o.down && !o.out && !M.mod.idle(o) && !o.u.fire && Math.hypot(o.s.vx, o.s.vy) < .03; still.set(o, calm ? (still.get(o) || 0) + 1 : 0); assert.ok(still.get(o) < 300, `${o.call} stands still`); } }
  for (const o of M.ships) assert.ok([o.s.x, o.s.y, o.s.vx, o.s.vy, o.shield, o.gems, o.s.energy].every(Number.isFinite), o.call); return M;
}

test('the settings have the standard values of the modes, and only what a mode has', () => {
  assert.equal(K.settings('deathmatch').points, 12); assert.equal(K.settings('deathmatch').speed, 1.25); assert.equal(K.settings('battleroyale', { bots: 900 }).bots, 59); assert.equal(K.settings('invasion').waves, 10);
  assert.ok(K.has('waves', 'invasion') && !K.has('waves', 'deathmatch') && !K.has('shieldRegen', 'battleroyale') && !K.has('crystal', 'deathmatch')); assert.equal(R.WAVES.length, R.GEMS.length); for (const t of R.BREEDS) assert.ok(A.stats(t, 1), String(t));
});
test('Deathmatch: rounds to the points, one tier, every ship has a target that counts twice', () => {
  const M = make('deathmatch', { points: 4, rounds: 2, bots: 5 }); const before = new Map(); let two = 0;
  run(M, 20, () => { for (const o of M.ships) { const p = o.dm.points, b = before.get(o) || 0; if (p - b === 2) two++; before.set(o, p); } if (M.tick === 900) { assert.equal(new Set(M.ships.map(o => o.level)).size, 1); for (const o of M.ships) assert.ok(o.target && o.target !== o); } });
  assert.ok(M.over && M.over.ship); assert.ok(two > 0); assert.equal(M.ships.reduce((a, o) => a + o.dm.wins, 0), 2);
});
test('Battle Royale: one life, nothing fills up by itself, supplies and the field of the sun', () => {
  const M = make('battleroyale', { bots: 7, warmup: 5, sun: 1, map: 40 }); let zone = false, kinds = new Set();
  run(M, 25, () => { if (M.mod.zones.length) zone = true; for (const q of M.loot) kinds.add(q.type); if (M.tick === 200) assert.equal(M.ships.filter(o => o.out).length, 0); });
  assert.ok(M.over); assert.ok(zone && kinds.has('shield') && kinds.has('energy')); assert.ok(M.ships.filter(o => !o.out).length <= 1); assert.ok(M.ships.every(o => o.deaths <= 1)); assert.ok(M.mod.sun() > 0);
  const P = make('battleroyale', { bots: 2, warmup: 5 }, true); while (P.tick < 302) P.step(); P.me.shield = 1; P.me.s.energy = 1; const v = P.me.shield; for (const o of P.ships) if (o.bot) o.out = true; P.over = null; P.me.u.fire = false; for (let i = 0; i < 60 && !P.over; i++) P.step(); assert.ok(P.me.shield <= v && P.me.s.energy <= 1);
});
test('Invasion: waves come with finite gems, aliens are won against, ships have lives', () => {
  const M = make('invasion', { waves: 2, foes: .5, bots: 6 }); let most = 0, gems = 0; const seen = new Set();
  run(M, 20, () => { most = Math.max(most, M.aliens.length); for (const a of M.aliens) if (!seen.has(a)) { seen.add(a); if (!a.child) gems += a.gems; } }); assert.ok(M.over && M.over.won, JSON.stringify(M.over)); assert.equal(M.over.wave, 2); assert.ok(most <= A.MOST && seen.size >= 57 + 37); assert.ok(gems <= .76 * (R.GEMS[0] + R.GEMS[1])); assert.ok(M.ships.some(o => o.level > 1));
  const L = run(make('invasion', { foes: 5, bots: 1, lives: 1 }), 20); assert.ok(L.over && L.over.lost); assert.ok(L.ships.every(o => o.out));
});
test('names and colors are hidden from a player, not from who only watches', () => {
  const P = make('deathmatch', { bots: 3 }, true), W = make('deathmatch', { bots: 3 }); assert.ok(P.ships.filter(o => o !== P.me).every(o => P.nameOf(o) === '???')); assert.ok(W.ships.every(o => W.nameOf(o) === o.call)); assert.equal(W.me, null);
});
test('the settings of a match become the options of a real game, and what it has no option for is named', () => {
  const G = require('../gamemode'), e = K.exported(K.settings('invasion', { bots: 8, lives: 6, rocks: 2, waves: 4, foes: 2 })); assert.deepEqual(e.set, { max_players: 9, lives: 5, asteroids_strength: 2 }); assert.deepEqual(e.left.sort(), ['foes', 'waves']);
  const t = K.exported(K.settings('team', { teams: 2, stationSize: 3, healing: false, crystal: 3, damage: 2 }), 102); assert.equal(t.set.friendly_colors, 2); assert.equal(t.set.station_size, 3); assert.equal(t.set.healing_enabled, false); assert.equal(t.set.crystal_value, 3); assert.equal(t.set.start, '102'); assert.deepEqual(t.left, ['damage']);
  assert.deepEqual(K.exported(K.settings('deathmatch', { tier: 4, bots: 19 })).set, { tiers: [4] }); assert.ok('max_players' in K.exported(K.settings('survival')).set); for (const m of ['team', 'survival', ...Object.keys(R.LIMITS)]) assert.ok(G.writer(m, K.exported(K.settings(m)).set));
});
