// The habits of the bots in a match: what they upgrade, throw to others, leave behind, and what they do to stations
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const K = require('../match.js'), W = require('../arms.js'), { build } = require('../model.js');
const src = fs.readFileSync(path.join(__dirname, 'match.test.js'), 'utf8').split('\n').slice(3, 9).join('\n'), { ships, make } = new Function('K', 'build', src + '\nreturn { ships, make };')(K, build);
const steps = (M, n) => { while (n-- > 0 && !M.over) M.step(); }, put = (o, x, y, r = 0) => Object.assign(o.s, { x, y, r, vx: 0, vy: 0 }), code = l => ships.find(s => s.level === l).code;

test('bots like stat 4 best, then 2, 7 and 8, then 1 and 3, then 6, and 5 least; the order differs from bot to bot', () => {
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, at = Array(8).fill(0), firsts = new Set(), N = 4000; for (let i = 0; i < N; i++) { const L = K.ranking(rnd); assert.deepEqual(L.slice().sort(), [0, 1, 2, 3, 4, 5, 6, 7]); firsts.add(L[0]); L.forEach((k, n) => { at[k] += n / N; }); }
  const group = [[3], [1, 6, 7], [0, 2], [5], [4]].map(g => g.reduce((a, k) => a + at[k], 0) / g.length); for (let i = 1; i < 5; i++) assert.ok(group[i] > group[i - 1] + .3, String(group)); assert.ok(Math.abs(at[1] - at[6]) < .2 && Math.abs(at[0] - at[2]) < .2); assert.ok(firsts.size > 5);
});
test('gems thrown to another ship: the square of the tier, out ahead, for the one they are meant for', () => {
  const M = make('survival', { bots: 2, map: 60 }), [me, a, b] = M.ships; M.rocks.length = 0; for (const o of M.ships) o.safe = 0; M.wear(a, code(4), Array(8).fill(0)); put(a, 0, 0); put(b, 14, 0); put(me, 200, 200); a.gems = 100; b.gems = 0;
  assert.equal(M.toss(a, b), 16); assert.equal(a.gems, 84); const L = M.gems.filter(g => g.gift === a); assert.equal(L.reduce((n, g) => n + g.value, 0), 16); assert.ok(L.every(g => g.only === b)); a.gems = 3; assert.equal(M.toss(a, b), 3); assert.equal(M.toss(a, b), 0);
});
test('a destroyed ship leaves all its pods and weapons, others take them', () => {
  const M = make('survival', { bots: 2, map: 60 }), me = M.me, b = M.ships[1]; M.rocks.length = 0; M.wear(b, code(3), Array(8).fill(0)); b.pods = []; for (const t of ['attack', 'defense', 'mining']) b.pods.push({ type: t, x: b.s.x, y: b.s.y, r: 0 }); b.ammo = { rocket: 7, mine: 20 }; b.shield = 0; b.gems = 0; b.lives = 1; b.safe = 0; M.wound(b, 1e6, me); 
  const n = t => M.loot.filter(g => g.type === t); assert.equal(n('attack').length + n('defense').length + n('mining').length, 3); assert.equal(n('rocket').reduce((a, g) => a + g.n, 0), 7); assert.equal(n('mine').reduce((a, g) => a + g.n, 0), 20); assert.deepEqual(b.ammo, {});
  M.loot.splice(0, 1e3, ...n('rocket')); const all = M.loot.reduce((a, g) => a + g.n, 0); me.ammo = {}; for (const g of M.loot) { g.x = 0; g.y = 0; g.vx = g.vy = 0; } for (let i = 0; i < 240 && M.loot.length; i++) { put(me, 0, 0); M.step(); } assert.equal(me.ammo.rocket, all);
});
test('with the looks switched on one bot in seven to fifteen is an ECP with a look of its own, without them none', () => {
  for (const bots of [14, 30, 60]) for (const pattern of [1, 2, 3]) { const M = make('survival', { bots, pattern, looks: true, beams: true }), L = M.ships.filter(o => o.ecp), B = M.ships.filter(o => o.bot && !o.ecp); assert.ok(L.length >= Math.floor(bots / 15) && L.length <= Math.ceil(bots / 7), bots + ': ' + L.length); assert.equal(new Set(B.map(o => o.look + '/' + o.style)).size, 1); assert.ok(L.every(o => o.look !== B[0].look || o.style !== B[0].style)); }
  assert.equal(make('team', { bots: 30 }).ships.filter(o => o.ecp).length, 0); const only = make('team', { bots: 30, looks: true }); assert.equal(new Set(only.ships.map(o => o.style)).size, 1);
});
test('a bot with a hold full of mines flies to a station of others and leaves them there', () => {
  const M = make('team', { bots: 5, teams: 2, map: 80, skill: 'hard' }), o = M.ships.find(q => q.bot && q.team === 0), h = M.stations[1]; M.rocks.length = 0; for (const q of M.ships) if (q !== o) { q.dead = true; q.down = 1e6; } M.wear(o, code(5), Array(8).fill(0)); o.role = 'raider'; o.safe = 0; o.credits = 0; o.gems = 0; o.ammo = { mine: 24, heavy: 2 }; Object.assign(o.mind, { terror: 'mine', need: 300, planned: 5, bombAt: 0, deposit: false }); o.shield = o.arm.full; put(o, h.x - 60, h.y);
  let most = 0; for (let i = 0; i < 3600 && !(o.bombed > 0); i++) { M.step(); most = Math.max(most, M.arms.filter(w => w.o === o && Math.hypot(w.x - h.x, w.y - h.y) < 2 * h.k * h.size).length); } assert.ok(o.bombed > 0, o.mind.goal + JSON.stringify(o.ammo)); assert.ok(most >= 12, String(most)); assert.ok(o.mind.goal === 'retreat');
});
test('after that some of the team come to repair the station or to set off the mines', () => {
  const M = make('team', { bots: 17, teams: 2, map: 80, skill: 'hard' }), h = M.stations[0], foe = M.ships.find(q => q.team === 1); M.rocks.length = 0; steps(M, 1500);      // (until all have left the spawn modules)
  for (const q of M.ships) { if (q.team === 1) { q.dead = true; q.down = 1e6; } else if (q.bot) { M.wear(q, code(4), Array(8).fill(0)); q.safe = 0; q.shield = q.arm.full; put(q, h.x + 50, h.y + 6 * q.id - 30); } }
  for (let i = 0; i < 8; i++) { const w = W.make('mine', { ...foe.s, x: h.x + 2 * h.k * h.size * .5 + 12, y: h.y - 24 + 6 * i, vx: 0, vy: 0 }, M.tick); w.o = foe; M.arms.push(w); } const n0 = M.arms.length; for (const m of h.modules) m.shield *= .5; h.shaken = M.tick;
  const kinds = new Set(); for (let i = 0; i < 2400; i++) { M.step(); for (const q of M.ships) if (q.bot && q.mind.help) kinds.add(q.mind.help.kind); } assert.ok(kinds.size > 0); if (kinds.has('sweep')) assert.ok(M.arms.length < n0, 'mines left: ' + M.arms.length);
});
