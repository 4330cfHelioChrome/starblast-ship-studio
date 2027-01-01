const test = require('node:test');
const assert = require('node:assert');
const C = require('../flight.js');
const A = require('../aliens.js');
const W = require('../arms.js');
const M = require('../model.js');

const ship = (o = {}) => ({ x: 0, y: 0, vx: 0, vy: 0, r: 0, ...o }), foe = (x, y, reach = 2) => ({ x, y, r: 0, k: 1, radii: new Array(8).fill(reach), reach });
const fly = (w, ticks, foes = [], at = null) => { for (let t = 0; t < ticks; t++) { W.step(w, typeof foes === 'function' ? foes(t) : foes); const h = W.contact(w, typeof foes === 'function' ? foes(t) : foes, at); if (h) return { ...h, t: t + 1 }; } return null; };

test('each propelled weapon reaches its own speed: a rocket fast, a torpedo slowly', () => {
  const v = (type, ticks) => { const w = W.make(type, ship()); fly(w, ticks); return Math.hypot(w.vx, w.vy) * C.TICK; };
  assert.ok(Math.abs(v('rocket', 250) - 60) < .5); assert.ok(Math.abs(v('missile', 400) - 38.4) < .5); assert.ok(Math.abs(v('torpedo', 150) - 16.8) < .5, 'half of its speed after 2.5 seconds');
});
test('a rocket starts with the speed of the ship; a mine is laid behind it and comes to rest', () => {
  const s = ship({ vx: .5, x: 7 }), r = W.make('rocket', s), m = W.make('heavy', s); assert.deepEqual([r.x, r.vx], [7, .5]); assert.deepEqual([m.x, m.y, m.vx], [7, 0, .5], 'a mine starts at the middle of the ship');
  fly(m, 300); assert.ok(Math.abs(m.vx) < 1e-3 && m.x < 7 + 15);
});
test('rockets and missiles turn to a target ahead, not to one behind or too far away; a torpedo flies straight on', () => {
  for (const type of ['rocket', 'missile']) assert.ok(fly(W.make(type, ship()), 300, [foe(35, 15)]), type);
  assert.equal(fly(W.make('torpedo', ship()), 700, [foe(35, 15)]), null); const w = W.make('rocket', ship());
  assert.equal(W.target(w, [foe(-20, 0)]), null); assert.equal(W.target(w, [foe(60, 0)]), null); const near = foe(20, 0), far = foe(30, 5); assert.equal(W.target(w, [far, near]), near);
});
test('nothing goes off before it is armed, and then at the first touch', () => {
  for (const type of W.KINDS) { const w = W.make(type, ship()), on = () => [foe(w.x, w.y)], h = fly(w, 400, on); assert.equal(h.t, Math.max(1, W.TYPES[type].delay * C.TICK), type); }
});
test('a rocket goes off at an asteroid, a mine lies in it unharmed', () => {
  const at = (i, j) => (i === 2 && j === 0 ? { x: 25, y: 2, r: 4 } : null), h = fly(W.make('rocket', ship()), 200, [], at); assert.ok(h.rock && h.x > 20 && h.x < 23);
  assert.equal(fly(W.make('mine', ship({ x: 25 })), 200, [], at), null);
});
test('the damage falls from all of it at the middle to nothing at the edge', () => {
  for (const type of W.KINDS) { const t = W.TYPES[type]; assert.equal(W.harm(t, 0), t.damage); assert.equal(W.harm(t, t.area), 0); assert.equal(W.harm(t, 99), 0); assert.ok(W.harm(t, 5) > W.harm(t, 10)); }
  assert.ok(Math.abs(W.gap({ x: 10, y: 0 }, foe(0, 0, 3)) - 7) < 1e-9); assert.equal(W.gap({ x: 1, y: 0 }, foe(0, 0, 3)), 0); assert.ok(W.push(50, 60) > W.push(50, 400)); assert.equal(W.push(500, 60), .9);
});
test('the fireball is as wide as 0.3 of the blast', () => { for (const type of W.KINDS) { const t = W.TYPES[type], r = W.fire(t); assert.ok(Math.abs(r * (.4 + .2 * r) - .3 * t.area) < 1e-9); } });
test('shots can bring a weapon down, and it goes off by itself after its time', () => {
  const w = W.make('missile', ship()), h = A.struck([5, 0], [-5, 0], [W.body(w)]); assert.equal(h.body.arm, w); assert.ok(!W.spent(w)); w.shield -= 80; assert.ok(W.spent(w));
  const m = W.make('mine', ship()); m.age = 300 * C.TICK - 1; assert.ok(!W.spent(m)); m.age++; assert.ok(W.spent(m));
});
test('a mine lies there without a highlight, armed or not', () => {
  assert.equal(W.light, undefined); const lines = require('fs').readFileSync('flight.js', 'utf8').split('\n').filter(l => l.includes('W.rock(w)')); assert.equal(lines.length, 1); assert.ok(!/\blit\b/.test(lines[0]));
});
test('the models: found in the text of a page, and plain shapes of our own', () => {
  const part = n => `${n}={name:"x",bodies:{main:{a:1}}}`, spikes = (n, v) => `,i=0;i<=1;i++)${n}.bodies["${v}"+i]={angle:i}`;
  const page = `x=1,${part('ROCKET_MODEL')},${part('MISSILE_MODEL')},${part('TORPEDO_MODEL')},${part('MINE_MODEL')}${spikes('MINE_MODEL', 'peak')};for(${part('MINE2_MODEL')}${spikes('MINE2_MODEL', 'vert')};function a(){}`;
  const o = new Function(W.find(page))(); assert.deepEqual(Object.keys(o).sort(), [...W.KINDS].sort()); assert.deepEqual(Object.keys(o.mine.bodies), ['main', 'peak0', 'peak1']); assert.equal(o.heavy.bodies.vert1.angle, 1);
  assert.throws(() => W.find('nothing')); 
  const part2 = new Function(W.find(page.replace('MINE2_MODEL.bodies', 'x').replace('TORPEDO_MODEL', 'y')))(); assert.deepEqual(Object.keys(part2).sort(), ['missile', 'rocket']);       // what cannot be found leaves the others alone
  const broken = new Function(W.find(page.replace('ROCKET_MODEL={name:"x"', 'ROCKET_MODEL={name:nobody.there')))(); assert.ok(!broken.rocket && broken.missile && broken.mine);
  for (const type of W.KINDS) { const m = M.build(W.plain[type]), e = C.extent(m); assert.ok(m.faces.length > 150 && e.length > 2 && e.length < 7, type + ' ' + e.length); }
});
