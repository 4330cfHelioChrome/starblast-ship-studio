const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../series.js'), E = require('../ship-edit.js'), P = require('../parse.js');

const s = (id, tier, level, model, next) => ({ id, name: id, tier, own: { name: id, level, model, next } });
const show = L => L.map(x => `${x.code} ${x.id}`).join(', '), next = L => Object.fromEntries(L.map(x => [x.id, x.next.join()]));

test('a folder name tells its tier', () => {
  for (const [n, t] of [['Tier 3', 3], ['t3', 3], ['3', 3], ['3 - heavies', 3], ['티어 2', 2], ['3티어', 3], ['level_4', 4], ['Tier 30', 0], ['titan 3', 0], ['Old', 0], ['Tier 8', 0]]) assert.equal(C.tierOf(n), t, n);
});
test('the upgrades are those the game chooses: two neighbours at the same place in the next row', () => {
  assert.deepEqual([0, 1].map(i => C.rule(i, 2, 4)), [[0, 1], [2, 3]]); assert.deepEqual([0, 1, 2, 3].map(i => C.rule(i, 4, 5)), [[0, 1], [1, 2], [2, 3], [3, 4]]);
  assert.deepEqual(C.rule(0, 1, 1), [0]); assert.deepEqual(C.rule(2, 3, 1), [0]); assert.deepEqual(C.rule(0, 1, 0), []);
});
test('the folder decides the tier; the chosen order, then the number in the code decide the place', () => {
  const L = [s('c', 2, 2, 5), s('b', 2, 9, 1), s('a', 0, 1, 1), s('d', 0, 2, 3)];
  assert.equal(show(C.arrange(L)), '101 a, 201 b, 202 d, 203 c'); assert.equal(show(C.arrange(L, { order: ['c', 'gone', 'd'] })), '101 a, 201 c, 202 d, 203 b');
  assert.deepEqual(C.arrange(L).filter(x => x.wrong).map(x => x.id), ['b', 'd', 'c']);
});
test('upgrades: chosen ones win, then those in the code (by the old numbers), else the choice of the game', () => {
  const L = [s('a', 1, 1, 1), s('b', 2, 2, 7), s('c', 2, 2, 9), s('d', 2, 2, 11)]; assert.equal(next(C.arrange(L)).a, 'b,c');
  L[0].own.next = [209, 211]; assert.equal(next(C.arrange(L)).a, 'c,d'); L[0].own.next = [209, 299]; assert.equal(next(C.arrange(L)).a, 'b,c', 'a number that no ship has: the choice of the game');
  const all = C.arrange(L, { next: { a: ['d', 'gone'] } }); assert.deepEqual(all[0].next, ['d']);
  assert.deepEqual(C.finish({ name: 'a', level: 4, model: 4, next: [1] }, all[0], all), { name: 'a', level: 1, model: 1, next: [203] }); assert.ok(!('next' in C.finish({ next: [1] }, all[1], all)));
});
test('what is wrong with a series is named', () => {
  const say = (L, p) => C.problems(C.arrange(L, p)).map(([t, v]) => t.replace('{0}', v));
  assert.deepEqual(say([]), []); assert.deepEqual(say([s('a', 1, 1, 1), s('b', 2, 2, 1), s('c', 2, 2, 2)]), []);
  assert.deepEqual(say([s('a', 1, 1, 1), s('b', 3, 3, 1)]), ['Tier 2 has no ship: upgrades end below it', 'No upgrade leads to b']);
  assert.deepEqual(say([s('a', 1, 1, 1), s('b', 2, 2, 1), s('c', 2, 2, 2), s('d', 2, 2, 3)]), ['No upgrade leads to d']);
  assert.deepEqual(say([s('a', 1, 1, 1), { id: 'x', name: 'x', tier: 1, error: 'not a ship' }]), ['x cannot be read as a ship']);
});
test('the mod of a series holds every ship with what the game needs, and starts with the first', () => {
  const base = { name: 'One', level: 2, model: 1, size: 1, specs: {}, bodies: { main: { section_segments: 8, offset: { x: 10, y: 0, z: 0 }, position: { x: [0, 0], y: [-50, 50], z: [0, 0] }, width: [10, 10], height: [10, 10], texture: [1], laser: { damage: [5, 9], rate: 2, type: 1, speed: [100, 120] } } } };
  const code = E.modCode([base, { ...base, name: 'Two\nlines "x"', level: 3, next: [301] }], 'My */ series'), o = {}; new Function(code).call(o);
  assert.equal(o.options.starting_ship, 201); const [a, b] = o.options.ships.map(x => JSON.parse(x)); assert.equal(a.typespec.code, 201); assert.deepEqual(b.typespec.next, [301]); assert.equal(P.scriptShips(code).length, 2);
  assert.equal(a.typespec.shape.length, 50); assert.deepEqual(a.typespec.lasers.map(l => [l.x, l.y, l.number, l.damage]), [[.2, -1, 1, [5, 9]], [-.2, -1, 1, [5, 9]]]);
  assert.ok(Math.abs(a.typespec.radius - Math.hypot(1, .4)) < .05, String(a.typespec.radius)); assert.ok(!E.modCode({ ...base, level: 1 }).includes('starting_ship'));
});
