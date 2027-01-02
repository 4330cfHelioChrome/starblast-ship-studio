const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../series-tree.js'), C = require('../series.js');
const s = (id, tier, model, next) => ({ id, name: id, tier, own: { name: id, level: tier, model, next } });
const all = plan => C.arrange([s('a', 1, 1), s('b', 2, 1), s('c', 2, 2), s('d', 2, 3), s('e', 3, 1)], plan);

test('a line is made and cut; two at most, only to the next tier', () => {
  const L = all(); assert.deepEqual(L[0].next, ['b', 'c']); assert.deepEqual(T.toggle(L, 'a', 'b'), { next: ['c'] }); assert.ok(/two upgrades/.test(T.toggle(L, 'a', 'd').error));
  assert.deepEqual(T.toggle(all({ next: { a: ['d'] } }), 'a', 'b'), { next: ['b', 'd'] }, 'in the order of the numbers'); assert.equal(T.toggle(all({ next: { a: [] } }), 'a', 'e').v, 2); assert.ok(T.toggle(L, 'e', 'b').error); assert.ok(T.toggle(L, 'a', 'gone').error);
});
test('the choice of the game can be set against the numbers in the code', () => {
  const L = [s('a', 1, 1, [203]), s('b', 2, 1), s('c', 2, 2), s('d', 2, 3)]; assert.deepEqual(C.arrange(L)[0].next, ['d']); const q = C.arrange(L, { next: { a: 'game' } }); assert.deepEqual(q[0].next, ['b', 'c']); assert.ok(q[0].auto && !('next' in C.finish({ next: [203] }, q[0], q)));
});
test('the places: one row for a tier and one more, ships do not overlap, a gap before every ship and at the end', () => {
  const p = T.place(all(), 900), y = new Set([...p.at.values()].map(q => q.y)); assert.equal(p.rows.length, 4); assert.equal(y.size, 3); assert.equal(p.gaps.length, 5 + 4); assert.equal(p.width, 900); const row = ['b', 'c', 'd'].map(i => p.at.get(i).x); assert.ok(row[1] - row[0] > T.W && row[2] - row[1] > T.W);
  for (const q of p.at.values()) assert.ok(q.x > 0 && q.x + T.W < p.width && q.y + T.H < p.height); assert.equal(T.place([], 300).rows.length, 1);
});
test('the way to a ship and on from it', () => { const p = T.path(all(), 'b'); assert.deepEqual([...p.up].sort(), ['a', 'b']); assert.deepEqual([...p.down].sort(), ['b', 'e']); });
