const test = require('node:test'), assert = require('node:assert/strict');
const X = require('../modes'), K = require('../match'), S = require('../mods'), { gameShip } = require('../ship-edit'), { build } = require('../model');
// made-up scripts, maps and ships with the shape of the real ones: nothing of a mod is kept here
const ship = (name, level, model, { shield = 200, dash = false } = {}) => gameShip({ name, level, model, size: 1, specs: { shield: { capacity: [shield, shield], reload: [4, 5] }, generator: { capacity: [100, 140], reload: [40, 50] }, ship: { mass: 100, speed: [100, 120], rotation: [90, 120], acceleration: [100, 120], ...(dash ? { dash: { rate: 1, burst_speed: [160, 160], speed: [130, 130], acceleration: [70, 70], initial_energy: [50, 50], energy: [20, 20] } } : {}) } },
  bodies: { main: { section_segments: 8, offset: { x: 0, y: 0, z: 0 }, position: { x: [0, 0, 0], y: [-60, 0, 50], z: [0, 0, 0] }, width: [0, 14, 0], height: [0, 10, 0], texture: [4], ...(dash ? {} : { laser: { damage: [30, 40], rate: 4, type: 1, speed: [160, 180], number: 1, error: 0 } }) } } });
const lit = o => `'${JSON.stringify(o)}'`, vars = L => L.map((s, i) => `var S_${i} = ${lit(s)};\n`).join(''), map = (n, wall = () => ' ') => Array.from({ length: n }, (_, j) => '"' + Array.from({ length: n }, (_, i) => wall(i, j)).join('') + '\\n"').join('+\n');
const two = 'shipspawn: [{x: -200, y: 0}, {x: 200, y: 0}], basedmg: [{x: -240, y: 40, x2: -160, y2: -40}, {x: 160, y: 40, x2: 240, y2: -40}]', box = (i, j) => (i === 30 && Math.abs(j - 30) < 6 ? '9' : ' ');
// a track of two long straights side by side, one narrow and one wide: every gate reaches into the other straight
const loop = `var twin = {sname: "Twin", map: ${map(100, (i, j) => (i >= 20 && i < 80 && j >= 40 && j < 51 && !(i >= 25 && i < 75 && j >= 43 && j < 45) ? ' ' : '9'))},\ncheckpoints: [{x: 0, y: 25, direction: 0, width: 100}, {x: 0, y: 85, direction: Math.PI, width: 100}],\nstarting_grid: {x1: -20, y1: 15, x2: -20, y2: 35, next_x: x => Math.max(-120, x - 10)}, drs: [{x: 100, y: 30}]};`;
const TEXT = {
  rumble: vars([5, 6].flatMap(l => [1, 2, 3].map(m => ship(`R${l}${m}`, l, m)))) + 'var ships_list = [["A"],["B"],["R51","R52","R53"],["R61","R62","R63"],["E"]];\n' + `var maps = [{name: "Test", author: "Me", map: ${map(60, box)}, ${two}}, {name: "Broken", author: "Me", map: "12", ${two}}];`,
  ctf: vars([1, 2, 3, 4, 5].map(m => ship('C' + m, 5, m))) + `var maps = [{name: "Test", author: "Me", map: ${map(60, box)}, flags: [{x: -240, y: 0}, {x: 240, y: 0}], shipSpawn: [{x: -200, y: 20}, {x: 200, y: 20}]}];`,
  sdc: vars([1, 2, 3, 4, 5, 6].map(m => ship('D' + m, 6, m))),
  src: vars([1, 2, 3, 4, 5].map(m => ship('F' + m, 1, m, { dash: true }))) + `var ring = {sname: "Ring", map: ${map(100, (i, j) => { const x = i - 49.5, y = j - 49.5, r = Math.hypot(x, y); return r < 20 || r > 32 ? '9' : ' '; })},\ncheckpoints: [{x: 260, y: 0, direction: Math.PI/2, width: 60}, {x: 0, y: 260, direction: Math.PI, width: 60}, {x: -260, y: 0, direction: Math.PI*1.5, width: 60}, {x: 0, y: -260, direction: 0, width: 60}],\nstarting_grid: {x1: 250, y1: -20, x2: 270, y2: -20, next_y: y => Math.max(-90, y - 10)}, drs: [{x: 0, y: 265}, {x: 20, y: 265}]};\n${loop}`,
  dtm: vars([...[1, 2, 3, 8, 9, 10].map(m => ship('M' + m, 7, m, { shield: 400 })), ship('Mother', 7, 91, { shield: 20000 }), ship('Mother', 7, 94, { shield: 20000 })]) + `var map = ${map(150)};`,
};
const mine = [ship('Bee', 6, 1), ship('Wasp', 6, 2)].map(s => ({ name: s.name, level: s.level, ship: s }));
function make(id, set = {}, { player = false, picks = {}, stats = 'own', seed = 5 } = {}) {
  let s = seed; const rnd = () => { s = s * 16807 % 2147483647; return s / 2147483647; }, plan = X.read(id, TEXT[id]), ships = K.series(X.fleet(id, TEXT[id], picks, mine, { stats, lost: n => ship(n, 3, 1) })); return K.create({ set: K.settings(id, set), ships, build, plan, player, rnd });
}
const run = (M, minutes, each = () => {}) => { while (!M.over && M.tick < minutes * 3600) { M.step(); each(); } for (const o of M.ships) assert.ok([o.s.x, o.s.y, o.s.vx, o.s.vy, o.shield, o.gems].every(Number.isFinite), o.call); return M; };

test('a script is read as text: maps with all they need, and an unexpected one is refused', () => {
  const p = X.read('rumble', TEXT.rumble); assert.deepEqual(p.fields.map(f => f.name), ['Test']); assert.equal(p.fields[0].rows.length, 60); assert.deepEqual(p.fields[0].bases[1], { x: 160, y: 40, x2: 240, y2: -40 }); const t = X.read('src', TEXT.src).fields[0]; assert.equal(t.gates.length, 4); assert.ok(Math.abs(t.gates[2].direction - 1.5 * Math.PI) < 1e-9); assert.deepEqual(t.grid.slice(0, 3), [{ x: 250, y: -20 }, { x: 270, y: -20 }, { x: 250, y: -30 }]);
  for (const id of ['rumble', 'ctf', 'src', 'dtm']) assert.throws(() => X.read(id, 'var x = 1;'), /changed/);
});
test('the settings have the standard values of the mods and their limits', () => {
  assert.equal(K.settings('rumble').points, 100); assert.equal(K.settings('src').speed, 1); assert.equal(K.settings('dtm', { mother: 1 }).mother, 10000); assert.equal(K.settings('nothing').mode, 'team'); assert.ok(!K.has('crystal', 'ctf') && K.has('laps', 'src') && !K.has('laps', 'team'));
});
test('every place has its ship: the one of the mod, another one or none; a mothership keeps its size and numbers', () => {
  const L = X.fleet('sdc', TEXT.sdc, { 601: 0, 602: 'out' }, mine); assert.deepEqual(L.map(s => s.name), ['Bee', 'D3', 'D4', 'D5', 'D6']); assert.throws(() => X.fleet('sdc', TEXT.sdc, Object.fromEntries([1, 2, 3, 4, 5, 6].map(m => [600 + m, 'out'])), mine), /at least one/);
  const m = X.fleet('dtm', TEXT.dtm, { 791: 1 }, mine, { reach: s => (s.name === 'Wasp' ? 10 : 40) }).find(s => s.mother); assert.equal(m.ship.size, 4); assert.deepEqual(m.ship.specs.shield.capacity, [20000, 20000]);
  const r = X.fleet('src', TEXT.src, { 101: 0 }, mine, { stats: 'mod' })[0]; assert.ok(r.ship.specs.ship.dash && !r.ship.bodies.main.laser); assert.ok(X.fleet('rumble', TEXT.rumble, {}, [], { lost: n => ship(n, 3, 1) }).some(s => s.name === 'A'));
});
test('ways lead around the walls of a map', () => {
  const wall = []; for (let y = -100; y <= 100; y += 10) wall.push({ x: 0, y, r: 5 }); const n = X.net(600, wall); assert.ok(!n.line(-60, 0, 60, 0, 2)); const p = n.path(-60, 0, 60, 0, 4); assert.deepEqual(p[p.length - 1], [60, 0]); assert.ok(p.some(q => Math.abs(q[1]) > 100)); assert.ok(p.every(q => n.clear(...q) > 1));
});
test('Rumble: destroyed ships are points, and the first team with enough of them wins', () => {
  const M = run(make('rumble', { points: 5, bots: 9 }), 20); assert.ok(M.over); assert.ok(M.over.draw || M.mod.teams[M.over.team].score >= 5); assert.equal(M.mod.teams.reduce((a, t) => a + t.score, 0) >= 5, true);
});
test('Rumble: a player chooses a ship before the start and is hurt in the base of the others', () => {
  const M = make('rumble', { bots: 1 }, { player: true }), me = M.me; M.step(); const o = M.mod.offer(me); assert.equal(o.codes.length, 3); assert.ok(M.choose(me, 2)); assert.equal(me.code, o.codes[2]); while (M.tick < 1200) M.step(); assert.ok(M.mod.offer(me).quiet); const home = { x: me.s.x, y: me.s.y }; Object.assign(me.s, { x: 0, y: 0 }); assert.equal(M.mod.offer(me), null); assert.ok(!M.choose(me, 0)); Object.assign(me.s, home);
  const b = M.mod.field.bases[1 - me.team]; me.s.x = (b.x + b.x2) / 2; me.s.y = (b.y + b.y2) / 2; const v = me.shield + me.gems; for (let k = 0; k < 70; k++) M.step(); assert.ok(me.down || me.shield + me.gems < v);
});
test('Capture the Flag: a flag that is brought home is a point, a lost one comes back, and a round ends with enough points', () => {
  const M = make('ctf', { bots: 1, points: 1, rounds: 1 }, { player: true }), me = M.me, flag = () => M.mod.marks().filter(q => q.type === 'flag'); while (M.tick < 620) M.step(); M.ships[1].s.x = 0; M.ships[1].s.y = -280;
  const [own, other] = M.mod.field.flags; Object.assign(me.s, { x: other.x, y: other.y, vx: 0, vy: 0 }); M.step(); assert.equal(flag()[1].by, me); assert.equal(M.mod.status().sides[1].flag, 'taken'); Object.assign(me.s, { x: own.x, y: own.y }); M.step(); assert.equal(flag()[1].by, null); assert.deepEqual([M.over.team, me.score >= 10], [me.team, true]);
});
test('Capture the Flag: a dropped flag goes back by its own team or on with the other, its carrier has its own color, ships change only at the spawn', () => {
  const M = make('ctf', { bots: 3 }, { player: true }), me = M.me, F = M.mod.field, flag = i => M.mod.marks().filter(q => q.type === 'flag')[i], at = (o, p) => Object.assign(o.s, { x: p.x, y: p.y, vx: 0, vy: 0 }); while (M.tick < 620) M.step();
  const foe = M.ships.find(o => o.team !== me.team), away = () => M.ships.forEach((o, i) => { if (o !== me && o !== foe) o.out = true; }); away(); at(foe, { x: 0, y: -280 }); at(me, F.spawns[me.team]);
  const codes = M.mod.offer(me).codes; me.shield = me.arm.full / 2; assert.ok(M.choose(me, codes.findIndex(c => c !== me.code))); assert.equal(me.shield, me.arm.full / 2); at(me, { x: 0, y: 200 }); assert.equal(M.mod.offer(me), null); assert.ok(!M.choose(me, 0));
  const plain = M.hueOf(me); at(me, F.flags[1 - me.team]); M.step(); assert.equal(flag(1 - me.team).by, me); assert.equal(M.hueOf(me), (plain + 30) % 360);
  const drop = p => { at(me, p); M.step(); me.shield = me.gems = me.safe = 0; M.wound(me, 1e6, foe); assert.ok(me.down); M.step(); };
  drop({ x: 100, y: 100 }); assert.equal(flag(1 - me.team).by, null); assert.ok(Math.hypot(flag(1 - me.team).x - 100, flag(1 - me.team).y - 100) < 3); at(foe, flag(1 - me.team)); M.step(); assert.equal(flag(1 - me.team).x, F.flags[1 - me.team].x);
  at(foe, F.flags[me.team]); M.step(); assert.equal(flag(me.team).by, foe); foe.shield = foe.gems = foe.safe = 0; M.wound(foe, 1e6, null); while (me.down) M.step(); away(); const p = flag(me.team); assert.equal(p.by, null);
  at(me, p); M.step(); assert.equal(flag(me.team).x, F.flags[me.team].x);
});
test('Gems fall out of a hit ship in SDC only of the mods; a destroyed one leaves more than it had, and the points for it stand where it was', () => {
  const sum = M => M.gems.reduce((a, g) => a + g.value, 0), hurt = (M, o, v) => { M.gems = []; Object.assign(o.s, { x: 0, y: 100, vx: 0, vy: 0 }); o.safe = 0; o.shield = 0; o.gems = 100; M.wound(o, v, M.me); for (let k = 0; k < 12; k++) M.step(); };
  for (const id of ['rumble', 'ctf', 'dtm']) { const M = make(id, { bots: 3 }, { player: true }); while (M.tick < 620) M.step(); const foe = M.ships.find(o => o.team !== M.me.team && !(M.mod.head && M.mod.head(o))); hurt(M, foe, 40); assert.equal(sum(M), 0, id); hurt(M, foe, 1e6); assert.ok(foe.down, id); assert.equal(sum(M), 0, id); assert.equal(M.fx.wins.length, 1, id); }
  const M = make('sdc', { bots: 1 }, { player: true }), me = M.me, foe = M.ships[1]; while (!(me.sdc.at && me.sdc.at.phase === 2)) { assert.ok(M.tick < 20000); M.step(); } hurt(M, foe, 40); assert.ok(sum(M) >= 38 && sum(M) <= 40, sum(M));
  for (let k = 0; k < 40; k++) M.step(); me.gems = 0; const g = M.gems.find(q => !q.by), score = me.score; const n = 1 - Math.exp(-g.age / 60); Object.assign(me.s, { x: g.x + g.ox + g.vx * n, y: g.y + g.oy + g.vy * n, vx: 0, vy: 0 }); M.step(); assert.ok(me.gems > 0); assert.equal(me.score, score);
  M.fx.wins = []; const had = 30; M.gems = []; foe.safe = 0; foe.shield = 0; foe.gems = had; M.wound(foe, 1e6, me); assert.ok(foe.down); assert.ok(sum(M) > had, sum(M)); assert.deepEqual(M.fx.wins.map(q => q.n), [1]);
});
test('SDC: ships fight in pairs, the arena gets smaller, and the best one wins', () => {
  let least = 1e9; const M = make('sdc', { bots: 4, minutes: 2, duel: 1 }); run(M, 8, () => { if (M.tick % 60 === 0) for (const q of M.mod.marks()) least = Math.min(least, q.r); }); assert.ok(least < 150); assert.ok(M.over); const s = M.ships.map(o => o.sdc); assert.equal(s.reduce((a, q) => a + q.win, 0), s.reduce((a, q) => a + q.loss, 0)); assert.ok(s.some(q => q.win + q.draw > 0));
});
test('SRC: bots qualify, race round the track and are placed', () => {
  const M = run(make('src', { bots: 4, laps: 1, qualify: 60 }), 10); assert.ok(M.over && M.over.ship); assert.deepEqual(M.ships.map(o => o.race.done).sort(), [1, 2, 3, 4]); assert.ok(M.ships.every(o => !o.kills));
});
test('SRC: gates that reach into the track beside them do not lead the bots through the walls', () => {
  const M = make('src', { field: 2, bots: 5, laps: 3, qualify: 60 }); assert.equal(M.mod.field.name, 'Twin'); const L = M.mod.line(); for (const p of L) assert.ok(M.rocks.every(q => !q || Math.hypot(q.x - p[0], q.y - p[1]) > q.r + 5), p.join()); assert.ok(L.length * 5 > 1000);
  let all = 0, hit = 0; run(M, 10, () => { for (const o of M.ships) { all++; if ([...o.contacts.values()].some(t => t.last === M.tick)) hit++; } }); assert.ok(M.over); assert.ok(hit < .02 * all, hit + ' of ' + all); assert.ok(M.ships.every(o => o.race.best));
});
test('SRC: only batteries fill the energy, in the qualification and from the second lap on', () => {
  assert.ok(!K.has('energyRegen', 'src') && K.has('energyRegen', 'sdc')); const M = make('src', { field: 1, bots: 1, laps: 3, qualify: 60 }, { player: true }), me = M.me, there = () => M.mod.marks().filter(q => q.type === 'battery'), put = (x, y) => { Object.assign(me.s, { x, y, vx: 0, vy: 0 }); M.step(); };
  M.step(); assert.equal(there().length, 2); assert.equal(me.s.energy, me.p.energy); me.s.energy = 5; for (let k = 0; k < 300; k++) M.step(); assert.equal(me.s.energy, 5); M.mod.reset(me); assert.equal(me.s.energy, 5); put(0, 265); assert.equal(me.s.energy, me.p.energy); assert.equal(there().length, 1); put(260, 0); for (let k = 0; k < 40; k++) M.step(); assert.equal(there().length, 2);
  while (M.tick < 60 * 60 + 11 * 60 + 60) M.step(); assert.equal(me.s.energy, 0); assert.equal(there().length, 0); put(0, 265); assert.equal(me.s.energy, 0); const bot = M.ships[1]; while (bot.race.lap < 2) { assert.ok(M.tick < 20000); M.step(); } assert.equal(there().length, 2); put(0, 265); assert.equal(me.s.energy, me.p.energy);
});
test('Destroy the Mothership: the abilities work, and the team whose mothership falls loses', () => {
  const M = make('dtm', { bots: 5, mother: 20000, captain: 2 }, { player: true }), me = M.me; while (M.tick < 601) M.step(); assert.ok(me.entry.mother && me.shield === 20000); assert.equal(M.mod.tools(me).length, 5); assert.ok(M.mod.use(me, 0)); assert.ok(!M.mod.use(me, 0)); const v = me.p.speed; for (let k = 0; k < 70; k++) M.step(); assert.ok(me.p.speed < v && me.shield > 19000); assert.ok(M.mod.tools(me)[0].ready < 1);
  const foe = M.mod.heads[1 - me.team]; Object.assign(foe.s, { x: 1.0 * (foe.team ? -400 : 400), y: 0, vx: 0, vy: 0 }); run(M, 25); assert.ok(M.over); assert.ok(M.mod.heads[1 - M.over.team].down);
});
test('Destroy the Mothership: a mothership has its own color, and a bot that is shot at turns on the attacker', () => {
  const M = make('dtm', { bots: 9 }); while (M.tick < 601) M.step(); const H = M.mod.heads; assert.deepEqual(H.map(o => M.hueOf(o)), [240, 0]); assert.deepEqual(M.mod.marks().filter(q => q.point).map(q => q.hue), [240, 0]);
  const o = M.ships.find(q => q.team === 0 && q !== H[0]), f = M.ships.find(q => q.team === 1 && q !== H[1]); assert.equal(M.hueOf(o), 180); for (const q of M.ships) if (q !== o && q !== f && !H.includes(q)) q.out = true;
  Object.assign(H[0].s, { x: -300, y: 300 }); Object.assign(H[1].s, { x: 300, y: -300 }); Object.assign(o.s, { x: 0, y: 0, vx: 0, vy: 0 }); Object.assign(f.s, { x: 0, y: 45, vx: 0, vy: 0 }); o.safe = f.safe = 0; M.wound(o, 20, f); o.mind.next = 0; M.step();
  assert.equal(o.mind.foe, f); o.hitAt = -1e9; o.mind.next = 0; M.step(); assert.equal(o.mind.foe, H[1]);
});
test('bots change their ships where a mod lets them, in the race only in the qualification; a mothership never does', () => {
  for (const id of ['rumble', 'ctf', 'sdc', 'src', 'dtm']) { let n = 0; for (const seed of [5, 6, 7]) { const M = make(id, {}, { seed }), heads = M.mod.heads; run(M, id === 'src' ? 9 : 5); n += M.ships.reduce((a, o) => a + (o.changes || 0), 0); if (heads) for (const h of M.mod.heads) assert.ok(!h || !h.changes || [791, 794].includes(h.code)); if (n) break; } assert.ok(n > 0, id); }
});
test('after a fight some bots fly back, some stay, some go on; in its base a bot stands still while its shield comes back', () => {
  const kinds = new Set(); let still = 0, slow = 0; const M = make('rumble', {}, { seed: 9 }); run(M, 8, () => { for (const o of M.ships) { if (o.down || !o.mind) continue; if (o.mind.mood) kinds.add(o.mind.mood.kind); if (o.mind.goal === 'still' && !o.mind.mood) { still++; if (Math.hypot(o.s.vx, o.s.vy) < .1) slow++; } } }); assert.deepEqual([...kinds].sort(), ['back', 'on', 'stay']); assert.ok(still > 300 && slow / still > .6, slow + ' of ' + still);
});
test('Destroy the Mothership: the motherships of the computer use their abilities and meet', () => {
  const M = make('dtm', {}, { seed: 11 }), used = new Set(), use = M.mod.use; M.mod.use = (o, i) => { const r = use(o, i); if (r) used.add(i); return r; }; let met = 0; run(M, 12, () => { const [a, b] = M.mod.heads; if (a && b && M.far(a.s, b.s) < 80) met++; }); assert.ok(met > 300, 'met ' + met); assert.deepEqual([...used].sort(), [0, 1, 2, 3, 4]);
});
