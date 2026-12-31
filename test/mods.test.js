const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../mods'), { gameShip } = require('../ship-edit');
// made-up scripts with the shape of the real ones: nothing of a mod is kept here
const ship = (name, level, model, more = {}) => { const o = { name, level, model, size: 1, specs: { shield: { capacity: [100, 100 + model], reload: [2, 3] }, generator: { capacity: [40, 60], reload: [10, 15] }, ship: { mass: 60, speed: [100, 120], rotation: [100, 120], acceleration: [100, 120] } },
  bodies: { main: { section_segments: 8, offset: { x: 0, y: 0, z: 0 }, position: { x: [0, 0, 0], y: [-60, 0, 50], z: [0, 0, 0] }, width: [0, 14, 0], height: [0, 10, 0], texture: [4], laser: { damage: [6, 8], rate: 3, type: 1, speed: [140, 170], number: 1, error: 0 } } }, ...more }; return gameShip(o); };
const lit = o => `'${JSON.stringify(o).replace(/'/g, "\\'")}'`, mine = [ship("Bird's", 6, 1), ship('Wasp', 6, 2), ship('Wasp', 3, 1)].map(s => ({ name: s.name, level: s.level, ship: s }));
const run = (text, get) => new Function(text + `\nreturn ${get};`)(), opts = { compile: gameShip, keep: false };
const sdc = Array.from({ length: 6 }, (_, i) => `let S_${601 + i} = ${lit(ship('S' + i, 6, i + 1))};\n`).join('') + 'let ships = [];\n' + Array.from({ length: 6 }, (_, i) => `ships.push(S_${601 + i});\n`).join('');
const rumble = `var a = {};\na.X = ${lit(ship('Two', 6, 2))};\nvar ships = [];\nfor (let ship in a) ships.push(a[ship]);\nvar ships_list = [\n  ["A","B"],\n  ["C"],\n  ["D"],\n  ["One","Two"],\n  ["E"]\n];\n`;

test('a script without changes stays as it is', () => { for (const [id, t] of [['sdc', sdc], ['rumble', rumble]]) assert.equal(C.make(id, t, {}, [], opts).split('\n').slice(3).join('\n'), t); });
test('SDC: ships fill the places, empty ones leave no gap in the numbers', () => {
  const P = C.slots('sdc', sdc), p = C.fillIn('sdc', P, mine); assert.deepEqual(P.map(q => q.code), [601, 602, 603, 604, 605, 606]); assert.deepEqual(p, { 601: 0, 602: 1, 603: 'out', 604: 'out', 605: 'out', 606: 'out' });
  p[605] = null; const L = run(C.make('sdc', sdc, p, mine, opts), 'ships').map(s => JSON.parse(s)); assert.deepEqual(L.map(s => [s.name, s.model, s.typespec.code]), [["Bird's", 1, 601], ['Wasp', 2, 602], ['S4', 3, 603]]);
});
test('Rumble: names on the buttons are unique and lead to the right ship; ships that the script does not hold are added', () => {
  const P = C.slots('rumble', rumble), p = C.fillIn('rumble', P, mine), out = C.make('rumble', rumble, p, mine, opts), L = run(out, 'ships').map(s => JSON.parse(s)), N = run(out, 'ships_list'); assert.equal(P.length, 7); assert.equal(L.length, 7); assert.equal(new Set(N.flat()).size, 7);
  N.forEach((row, r) => row.forEach((n, i) => assert.equal(L.find(s => s.typespec.code === 100 * (r + 3) + i + 1).name, n))); assert.ok(L.every(s => s.typespec.radius > 0 && s.typespec.lasers.length));
});
test('the stats of the mod can be kept, and a changed script is refused', () => {
  const L = run(C.make('sdc', sdc, { 603: 0 }, mine, { ...opts, keep: true }), 'ships').map(s => JSON.parse(s)); assert.equal(L[2].name, "Bird's"); assert.deepEqual(L[2].specs.shield.capacity, [100, 103]);
  assert.throws(() => C.slots('rumble', 'var x = 1;'), /changed/); assert.throws(() => C.make('rumble', rumble, { 301: 'out' }, mine, opts), /empty/);
});
