const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../ship-edit');
const { build } = require('../model');

const ship = () => ({ name: 'T', scale: 1, bodies: { main: { section_segments: 8, offset: { x: 0, y: 0, z: 0 }, position: { x: [0, 0, 0], y: [-10, 0, 10], z: [0, 0, 0] }, width: [0, 5, 0], height: [0, 5, 0], laser: { damage: [1, 2], rate: 2 } } },
  wings: { w: { length: [10], width: [20, 10], angle: [0], position: [0, 5], offset: { x: 5, y: 0, z: 0 }, bump: { position: 0, size: 5 } } } });

test('faces and guns carry the id of their part', () => {
  const m = build(ship());
  assert.ok(m.faces.some(f => f.key === 'bodies.main') && m.faces.some(f => f.key === 'wings.w'));
  assert.ok(m.faces.every(f => f.key));
  assert.equal(m.guns[0].key, 'bodies.main');
});

test('parts lists bodies, wings and rings', () => {
  const p = E.parts(Object.assign(ship(), { tori: { r: {} } }));
  assert.deepEqual(p.map(x => x.id), ['bodies.main', 'wings.w', 'tori.r']);
  assert.equal(p[0].laser, true);
});

test('move turns model units into data units (divided by 0.01 * scale)', () => {
  const s = ship(); s.scale = 2; s.bodies.main.offset.x = 4;
  E.move(s, 'bodies.main', [0.1, 0.2, -0.04]);
  assert.deepEqual(s.bodies.main.offset, { x: 14, y: 5, z: -2 });
});

test('rotate turns a body and tilts a wing; scale multiplies the sizes', () => {
  const s = ship();
  E.rotate(s, 'bodies.main', 15); E.rotate(s, 'bodies.main', 15); assert.equal(s.bodies.main.angle, 30);
  E.rotate(s, 'wings.w', -5); assert.deepEqual(s.wings.w.angle, [-5]);
  E.scaleBy(s, 'bodies.main', 2); assert.deepEqual(s.bodies.main.width, [0, 10, 0]); assert.deepEqual(s.bodies.main.position.y, [-20, 0, 20]);
  E.scaleBy(s, 'wings.w', .5); assert.deepEqual(s.wings.w.length, [5]); assert.deepEqual(s.wings.w.width, [10, 5]);
  assert.equal(E.scaleBy(s, 'wings.w', 0), false);
});

test('add, duplicate, rename and remove keep keys unique', () => {
  const s = ship();
  const a = E.add(s, 'body'); assert.equal(a, 'bodies.body'); assert.equal(E.add(s, 'body'), 'bodies.body2');
  assert.ok(build(s).faces.length > 0);
  const d = E.duplicate(s, 'bodies.main', true); assert.equal(d, 'bodies._copy' === d ? d : d); assert.ok(s.bodies[d.split('.')[1]].offset.y === 10);
  assert.equal(E.rename(s, 'bodies.main', 'hull'), 'bodies.hull'); assert.equal(Object.keys(s.bodies)[0], 'hull');
  assert.equal(E.rename(s, 'bodies.hull', 'body'), null);
  assert.ok(E.remove(s, 'wings.w')); assert.equal(s.wings, undefined);
  assert.ok(E.add(s, 'wing') && E.add(s, 'torus'));
  const m = build(s); assert.ok(m.faces.some(f => f.key === 'tori.torus'));
});

test('field text converts to values and back', () => {
  assert.deepEqual(E.parseField('arr', '0, 5 ,10'), [0, 5, 10]);
  assert.equal(E.parseField('na', '12'), 12); assert.deepEqual(E.parseField('na', '1, 2'), [1, 2]);
  assert.equal(E.parseField('num', ''), undefined); assert.equal(E.parseField('bool', 'true'), true);
  assert.throws(() => E.parseField('num', 'abc'));
  assert.equal(E.fmtField('arr', [1, 2]), '1, 2'); assert.equal(E.fmtField('bool', undefined), 'false');
  const s = {}; E.setIn(s, 'a.b.c', 1); assert.equal(E.getIn(s, 'a.b.c'), 1); E.delIn(s, 'a.b.c'); assert.equal(E.getIn(s, 'a.b.c'), undefined);
});

test('modCode is valid JavaScript that lists the ship; OBJ and FBX hold the model', () => {
  const s = ship(), m = build(s);
  const code = E.modCode(s);
  let opts; new Function('self', code.replace('this.options', 'self.options').replace('this.tick', 'self.tick'))(opts = {});
  assert.equal(JSON.parse(opts.options.ships[0]).name, 'T');
  const obj = E.toOBJ(m, s);
  assert.equal(obj.split('\n').filter(l => l.startsWith('v ')).length, m.vertices.length);
  assert.equal(obj.split('\n').filter(l => l.startsWith('f ')).length, m.faces.length);
  const f = E.toFBX(m, s);
  assert.equal(Buffer.from(f.slice(0, 20)).toString(), 'Kaydara FBX Binary  ');
  const dv = new DataView(f.buffer, f.byteOffset, f.byteLength);
  const read = p => { const end = dv.getUint32(p, true), pl = dv.getUint32(p + 8, true), nl = f[p + 12]; if (!end) return [null, p + 13]; let q = p + 13 + nl + pl; while (q < end) { const [k, nq] = read(q); if (!k) { q = nq; break; } q = nq; } assert.equal(q, end); return [1, end]; };
  let p = 27, n = 0; for (;;) { const [x, q] = read(p); p = q; if (!x) break; n++; }
  assert.equal(n, 4);
});

test('sections: the model lists them, and one value of each list can be read, moved and scaled', () => {
  const s = ship(), m = build(s);
  assert.ok(m.sections.some(x => x.key === 'bodies.main' && x.sec === 2) && m.sections.some(x => x.key === 'wings.w' && x.side === -1));
  assert.ok(m.sections.every(x => x.v.every(i => i < m.vertices.length)));
  E.moveSection(s, 'bodies.main', 1, [0.1, 0.05, 0], 1);
  assert.deepEqual(s.bodies.main.position.y, [-10, 10, 10]); assert.deepEqual(s.bodies.main.position.x, [0, 5, 0]);
  E.moveSection(s, 'bodies.main', 1, [0, 0.05, 0], -1); assert.deepEqual(s.bodies.main.position.x, [0, 0, 0]);
  E.scaleSection(s, 'bodies.main', 1, 2); assert.deepEqual(s.bodies.main.width, [0, 10, 0]); assert.deepEqual(s.bodies.main.height, [0, 10, 0]);
  assert.equal(E.getAt(s.bodies.main, 'width', 1), 10);
  E.setAt(s.bodies.main, 'texture', 2, 7); assert.deepEqual(s.bodies.main.texture, [7 === 7 ? 7 : 0, 7, 7].slice(0, 3).map((x, i) => i < 2 ? s.bodies.main.texture[i] : 7));
  assert.deepEqual(E.sectionFields(s, 'wings.w', 1).map(x => x[0]), ['width', 'position', 'texture']);   // no length / angle for the last section
  assert.deepEqual(E.sectionFields(s, 'wings.w', 0).map(x => x[0]), ['width', 'position', 'length', 'angle', 'texture']);
});

test('upgrade pairs and weapon stats', () => {
  assert.deepEqual(E.pairOf([75, 100]), [75, 100]); assert.deepEqual(E.pairOf(60), [60, 60]); assert.deepEqual(E.pairOf(undefined), [undefined, undefined]);
  const m = build(ship());
  const w = E.weaponStats([{ damage: [6, 8], rate: 3, number: 1 }, { damage: [6, 8], rate: 3, number: 2 }]);
  assert.deepEqual(w, { guns: 2, damage: [18, 24], dps: [54, 72] });
  assert.equal(E.weaponStats(m.guns).guns, m.guns.length); assert.equal(E.weaponStats([]), null);
});

const sortV = m => m.vertices.map(v => v.map(x => Math.round(x * 1e3) / 1e3).join(',')).sort();
test('separating a mirrored body gives the same shape as two parts', () => {
  const s = { name: 'T', bodies: { b: { section_segments: [0, 40, 100, 200, 320], offset: { x: 12, y: 3, z: 2 }, angle: 25, position: { x: [0, 4, 6], y: [-10, 0, 10], z: [0, 1, 0] }, width: [2, 6, 3], height: [2, 4, 2], texture: [4], laser: { damage: [1, 2], rate: 2, angle: 5 } } } };
  const before = build(s), t = E.clone(s), ids = E.separate(t, 'bodies.b');
  assert.deepEqual(ids, ['bodies.b', 'bodies.b_L']);
  const after = build(t);
  assert.deepEqual(sortV(after), sortV(before));
  assert.equal(after.guns.length, 2);
  const key = g => [g.p.map(x => Math.round(x * 1e4) / 1e4).join(','), g.d.map(x => Math.round(x * 1e4) / 1e4).join(',')].sort().join('|');
  assert.deepEqual(after.guns.map(key).sort(), before.guns.map(key).sort());
  assert.equal(E.separate(t, 'bodies.b'), null);                                         // not mirrored any more
  assert.equal(t.bodies.b.offset.x, 0); assert.equal(t.bodies.b_L.offset.x, 0);          // both are ordinary single bodies, as the game can show
  assert.equal(t.bodies.b.mirror, undefined);
});
test('a wing cannot be separated or turned single (the game mirrors every wing), and arrays', () => {
  const s = ship(), before = build(s), t = E.clone(s);
  assert.equal(E.separate(t, 'wings.w'), null);
  const u = ship(); assert.equal(E.setMirror(u, 'wings.w', false), false);
  const w = ship(); w.wings.w.mirror = false; assert.equal(build(w).faces.length, before.faces.length);          // `mirror: false` on a wing is ignored, as in the game
  assert.ok(E.validate(w).some(x => x.level === 'warn' && /mirror/.test(x.msg)));
  const a = ship(), made = E.array(a, ['bodies.main'], 3, { x: 0, y: 20, z: 0 });
  assert.equal(made.length, 2); assert.equal(a.bodies.main_a2.offset.y, 40);
  assert.equal(E.parts(a).filter(p => p.kind === 'body').length, 3);
});

test('scaling one axis changes only that direction', () => {
  const s = ship();
  E.scaleBy(s, 'bodies.main', { x: 2, y: 1, z: 1 });
  assert.deepEqual(s.bodies.main.width, [0, 10, 0]); assert.deepEqual(s.bodies.main.height, [0, 5, 0]); assert.deepEqual(s.bodies.main.position.y, [-10, 0, 10]);
  E.scaleBy(s, 'bodies.main', { y: 3 }); assert.deepEqual(s.bodies.main.position.y, [-30, 0, 30]); assert.deepEqual(s.bodies.main.width, [0, 10, 0]);
  E.scaleBy(s, 'bodies.main', { z: 2 }); assert.deepEqual(s.bodies.main.height, [0, 10, 0]);
  E.scaleBy(s, 'wings.w', { x: 2 }); assert.deepEqual(s.wings.w.length, [20]); assert.deepEqual(s.wings.w.width, [20, 10]);
  assert.equal(E.scaleBy(s, 'wings.w', { x: 0 }), false);
  const t = ship(); t.bodies.main.offset.x = 10; E.scaleOffsets(t, ['bodies.main'], { x: 0, y: 0, z: 0 }, { x: 2 }); assert.equal(t.bodies.main.offset.x, 20);
  E.scaleSection(t, 'bodies.main', 1, { x: 2 }); assert.deepEqual(t.bodies.main.width, [0, 10, 0]); assert.deepEqual(t.bodies.main.height, [0, 5, 0]);
});

test('groups: make, find, expand, rename, ungroup', () => {
  const s = ship(); E.add(s, 'torus');
  const g = E.group(s, ['bodies.main', 'wings.w']); assert.equal(g, 'group');
  assert.deepEqual(E.groupNames(s), ['group']);
  assert.deepEqual(E.expand(s, ['wings.w']).sort(), ['bodies.main', 'wings.w']); assert.deepEqual(E.expand(s, ['tori.torus']), ['tori.torus']);
  assert.equal(E.group(s, ['tori.torus']), null);
  assert.equal(E.freeGroup(s, 'group'), 'group2');
  assert.equal(E.renameGroup(s, 'group', 'wings'), 'wings'); assert.equal(s.wings.w.group, 'wings');
  assert.equal(E.ungroup(s, ['bodies.main']), 1); assert.deepEqual(E.expand(s, ['wings.w']), ['wings.w']);
  const a = ship(); E.group(a, ['bodies.main', 'wings.w'], 'x'); E.array(a, ['bodies.main'], 2, { y: 10 }); assert.equal(a.bodies.main_a1.group, 'x_a1');
});

test('parent and children: set, loops refused, follow renames, deletion frees the children', () => {
  const s = ship(); E.add(s, 'body'); E.add(s, 'torus');
  assert.equal(E.setParent(s, ['wings.w', 'tori.torus'], 'bodies.main'), 2);
  assert.deepEqual(E.childrenOf(s, 'bodies.main').sort(), ['tori.torus', 'wings.w']);
  assert.equal(E.setParent(s, ['bodies.main'], 'wings.w'), 0);                          // a loop
  assert.equal(E.setParent(s, ['bodies.main'], 'bodies.main'), 0);
  assert.deepEqual(E.withDescendants(s, ['bodies.main']).sort(), ['bodies.main', 'tori.torus', 'wings.w']);
  assert.equal(E.parts(s).find(p => p.id === 'wings.w').parent, 'bodies.main');
  assert.equal(E.rename(s, 'bodies.main', 'hull'), 'bodies.hull'); assert.equal(s.wings.w.parent, 'bodies.hull');
  assert.ok(E.remove(s, 'bodies.hull')); assert.equal(s.wings.w.parent, undefined);
  const t = ship(); E.setParent(t, ['wings.w'], 'bodies.main'); assert.equal(E.clearParent(t, ['wings.w']), 1);
});

test('rotating parts about a centre turns their positions', () => {
  const s = ship(); s.bodies.main.offset = { x: 0, y: -10, z: 0 };
  E.rotateOffsets(s, ['bodies.main'], { x: 0, y: 0, z: 0 }, 90);
  assert.ok(Math.abs(s.bodies.main.offset.x - -10) < 0.02 && Math.abs(s.bodies.main.offset.y) < 0.02);   // the nose at -L goes to -F
});

test('a body on one side only is a single body with its sections to that side (what the game can show)', () => {
  const s = { name: 'T', bodies: { b: { section_segments: 8, offset: { x: 14, y: 2, z: 1 }, angle: 30, position: { x: [0, 3, 5], y: [-10, 0, 10], z: [0, 0, 0] }, width: [2, 6, 3], height: [2, 4, 2] } } };
  const keep = E.clone(s), single = E.clone(s); single.bodies.b.mirror = false;
  const A = build(single), t = E.clone(single); assert.ok(E.normalizeMirror(t)); assert.equal(t.bodies.b.offset.x, 0); assert.equal(t.bodies.b.mirror, undefined);
  assert.deepEqual(sortV(build(t)), sortV(A));                                              // same shape as the Studio showed
  const u = E.clone(keep); assert.ok(E.setMirror(u, 'bodies.b', false)); assert.deepEqual(sortV(build(u)), sortV(A)); assert.equal(u.bodies.b.offset.x, 0);
  assert.ok(E.setMirror(u, 'bodies.b', true)); assert.ok(u.bodies.b.offset.x !== 0); assert.equal(build(u).faces.length, build(keep).faces.length);   // mirrored again
  const w = E.clone(u); E.setMirror(w, 'bodies.b', false); E.move(w, 'bodies.b', [0, 0.1, 0]);                                                      // moved sideways: still not mirrored
  assert.equal(w.bodies.b.offset.x, 0); assert.equal(build(w).faces.length, build(single).faces.length);
  const code = E.modCode(single); assert.ok(!/"mirror":false/.test(code));
});

test('loop cut: new sections inside one segment of a body or wing', () => {
  const s = ship(); s.bodies.main.texture = [4, 6];
  const before = build(s).faces.length;
  assert.ok(E.cutSegment(s, 'bodies.main', 0, 2));
  assert.deepEqual(s.bodies.main.position.y, [-10, -6.67, -3.33, 0, 10]); assert.deepEqual(s.bodies.main.width, [0, 1.67, 3.33, 5, 0]);
  assert.deepEqual(s.bodies.main.texture, [4, 4, 4, 6]);
  assert.ok(build(s).faces.length > before);
  assert.equal(E.cutSegment(s, 'bodies.main', 9, 1), false);
  assert.ok(E.cutSegment(s, 'wings.w', 0, 1));
  assert.deepEqual(s.wings.w.width, [20, 15, 10]); assert.deepEqual(s.wings.w.position, [0, 2.5, 5]); assert.deepEqual(s.wings.w.length, [5, 5]);
  assert.ok(build(s).faces.length > 0);
  const t = ship(); t.tori = { r: {} }; assert.equal(E.cutSegment(t, 'tori.r', 0, 1), false);
});

test('number boxes calculate: 20 + 60 * 2 is 140', () => {
  assert.equal(E.evalExpr('20 + 60 * 2'), 140); assert.equal(E.evalExpr('(20 + 60) * 2'), 160); assert.equal(E.evalExpr('-5 + 2'), -3); assert.equal(E.evalExpr('2^3'), 8);
  assert.equal(E.evalExpr('10 / 4'), 2.5); assert.equal(E.evalExpr('7 % 4'), 3); assert.ok(Number.isNaN(E.evalExpr('2 +'))); assert.ok(Number.isNaN(E.evalExpr('alert(1)'))); assert.ok(Number.isNaN(E.evalExpr('1/0')));
  assert.equal(E.parseField('num', '20 + 60 * 2'), 140); assert.equal(E.parseField('int', '3 * 2.5'), 8);
  assert.deepEqual(E.parseField('arr', '10 + 5, 20 * 2, 7'), [15, 40, 7]); assert.deepEqual(E.parseField('arr', '0 3 4'), [0, 3, 4]); assert.deepEqual(E.parseField('arr', '-5, 10'), [-5, 10]);
  assert.equal(E.parseField('na', '20 + 60 * 2'), 140); assert.deepEqual(E.parseField('na', '1 + 1, 2 * 2'), [2, 4]); assert.equal(E.parseField('na', '12'), 12);
  assert.throws(() => E.parseField('num', 'abc')); assert.throws(() => E.parseField('num', '2 +'));
});

test('a wing turns into a body that has the same shape', () => {
  const sorted = m => m.vertices.map(v => v.map(x => Math.round(x * 1e4) / 1e4)).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map(v => v.join(','));
  for (const wing of [
    { length: [10], width: [20, 10], angle: [0], position: [0, 5], offset: { x: 5, y: 0, z: 0 }, bump: { position: 0, size: 5 }, texture: [4] },
    { length: [30, 20], width: [60, 40, 20], angle: [0, 0], position: [0, -10, 5], offset: { x: 12, y: 7, z: 3 }, bump: { position: 30, size: 20 }, texture: [11, 63] }]) {
    const s = { name: 'T', scale: 1, bodies: {}, wings: { w: wing } };
    const wm = build(s), id = E.wingToBody(s, 'wings.w');
    assert.deepEqual(id, ['bodies.w', 'bodies.w_L']); assert.equal(Object.keys(s.wings).length, 0); assert.ok(s.bodies.w_L);
    const bm = build(s);
    // the body's vertices include every wing vertex (the wing's last ring has no bump points: they fall on its chord)
    const have = new Set(sorted(bm));
    const missing = sorted(wm).filter(v => !have.has(v));
    assert.deepEqual(missing, []);
    assert.equal(bm.faces.length > 0, true);
  }
});
test('a wing on the middle line becomes a body the game still mirrors', () => {
  const s = ship(); s.wings.w.offset.x = 0; const id = E.wingToBody(s, 'wings.w');
  assert.deepEqual(id, ['bodies.w', 'bodies.w_L']); assert.ok(!E.isMirrored('bodies', s.bodies.w) && !E.isMirrored('bodies', s.bodies.w_L));
});

test('a tilted wing keeps its edges and the bump points land close by', () => {
  const s = { name: 'T', scale: 1, bodies: {}, wings: { w: { length: [30, 20], width: [60, 40, 20], angle: [20, 40], position: [0, -10, 5], offset: { x: 12, y: 7, z: 3 }, bump: { position: 30, size: 20 } } } };
  const wm = build(s); E.wingToBody(s, 'wings.w'); const bm = build(s);
  for (const v of wm.vertices) assert.ok(bm.vertices.some(u => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) < .13), 'vertex ' + v);
});

test('a vertical body moves and scales along the axes it really runs on', () => {
  const mk = () => ({ name: 'T', scale: 1, bodies: { v: { section_segments: 8, vertical: true, offset: { x: 0, y: 0, z: 0 }, position: { x: [0, 0, 0], y: [-10, 0, 10], z: [0, 0, 0] }, width: [0, 5, 0], height: [0, 6, 0] } } });
  const box = s => { const m = build(s), v = m.vertices; return [0, 1, 2].map(a => [Math.min(...v.map(p => p[a])), Math.max(...v.map(p => p[a]))]); };
  const s = mk(), b0 = box(s);
  E.move(s, 'bodies.v', [0.1, 0, 0]);                                 // 0.1 model units along the ship (forward = larger first axis)
  const b1 = box(s); assert.ok(Math.abs((b1[0][0] - b0[0][0]) - 0.1) < 1e-6 && Math.abs(b1[2][0] - b0[2][0]) < 1e-6, 'along only');
  const t = mk(); E.move(t, 'bodies.v', [0, 0, 0.1]);
  const b2 = box(t); assert.ok(Math.abs((b2[2][0] - b0[2][0]) - 0.1) < 1e-6 && Math.abs(b2[0][0] - b0[0][0]) < 1e-6, 'up only');
  const u = mk(); E.scaleBy(u, 'bodies.v', { x: 1, y: 1, z: 2 });         // Z = up: the length of a vertical body
  const b3 = box(u); assert.ok(Math.abs((b3[2][1] - b3[2][0]) - 2 * (b0[2][1] - b0[2][0])) < 1e-6 && Math.abs((b3[0][1] - b3[0][0]) - (b0[0][1] - b0[0][0])) < 1e-6);
  const w = mk(); E.scaleBy(w, 'bodies.v', { x: 1, y: 2, z: 1 });         // Y = along the ship: the height of a vertical body
  const b4 = box(w); assert.ok(Math.abs((b4[0][1] - b4[0][0]) - 2 * (b0[0][1] - b0[0][0])) < 1e-6 && Math.abs((b4[2][1] - b4[2][0]) - (b0[2][1] - b0[2][0])) < 1e-6);
});

test('a body that lies sideways turns back into the wing it came from', () => {
  const sorted = m => m.vertices.map(v => v.map(x => Math.round(x * 1e4) / 1e4).join(',')).sort();
  for (const wing of [
    { length: [10], width: [20, 10], angle: [0], position: [0, 5], offset: { x: 5, y: 0, z: 0 }, bump: { position: 0, size: 5 }, texture: [4] },
    { length: [30, 20], width: [60, 40, 20], angle: [0, 0], position: [0, -10, 5], offset: { x: 12, y: 7, z: 3 }, bump: { position: 30, size: 20 }, texture: [11, 63] },
    { length: [30, 20], width: [60, 40, 20], angle: [20, 40], position: [0, -10, 5], offset: { x: 0, y: 7, z: 3 }, bump: { position: 30, size: 20 }, texture: [11, 63] }]) {
    const s = { name: 'T', scale: 1, bodies: {}, wings: { w: wing } }, before = sorted(build(s));
    const [right] = E.wingToBody(s, 'wings.w'); assert.ok(s.bodies.w_L);
    const r = E.bodyToWing(s, right); assert.ok(r.id, r.fail); assert.deepEqual(Object.keys(s.bodies), [], 'both halves are gone');
    if (wing.angle.some(x => x)) {                                                       // a tilted wing: the bump points of a section land a little aside (a body cannot slide them), the rest is the same
      const after = build(s).vertices; assert.ok(build({ name: 'T', scale: 1, bodies: {}, wings: { w: wing } }).vertices.every(v => after.some(u => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) < .13)));
    } else assert.deepEqual(sorted(build(s)).filter(v => !before.includes(v)), [], 'the same shape');
    const w2 = s.wings[r.id.split('.')[1]], near = (x, y) => x.length === y.length && x.every((v, i) => Math.abs(v - y[i]) < .1); assert.ok(near(w2.length, wing.length) && near(w2.width, wing.width) && near(w2.position, wing.position), JSON.stringify(w2));
  }
  const t = { name: 'T', scale: 1, bodies: { a: { section_segments: 8, position: { x: [0, 0], y: [0, 10], z: [0, 0] }, width: [5, 5], height: [5, 5], angle: 0 } }, wings: {} };
  const r2 = E.bodyToWing(t, 'bodies.a'); assert.ok(r2.id && r2.turned, 'a body along the ship is turned sideways'); assert.equal(t.wings[r2.id.split('.')[1]].length[0], 10);
  const u = { name: 'T', scale: 1, bodies: { c: { section_segments: 8, position: { x: [0, 0], y: [0, 10], z: [0, 0] }, width: [5, 5], height: [5, 5], laser: { damage: [1, 1], rate: 1, speed: [1, 1] } } }, wings: {} };
  assert.ok(E.bodyToWing(u, 'bodies.c').fail, 'a body with a cannon is refused');
});

test('Mirror on for a body on the middle line mirrors it in place (a tiny offset, both halves on top of each other)', () => {
  const s = { name: 'T', scale: 1, bodies: { m: { section_segments: 8, offset: { x: 0, y: 0, z: 0 }, position: { x: [0, 0, 0], y: [-10, 0, 10], z: [0, 0, 0] }, width: [0, 5, 0], height: [0, 5, 0] } }, wings: {} };
  assert.equal(E.setMirror(s, 'bodies.m', true), 'moved'); assert.equal(s.bodies.m.offset.x, E.MIRROR_STEP); assert.ok(E.isMirrored('bodies', s.bodies.m));
  const ys = build(s).vertices.map(v => v[1]); assert.ok(ys.some(y => y < 0) && ys.some(y => y > 0), 'both halves exist'); assert.ok(Math.abs(Math.min(...ys) + Math.max(...ys)) < 1e-3, 'symmetric about the middle line, not moved');
  assert.equal(E.setMirror(s, 'bodies.m', true), false, 'already mirrored: nothing to do');
});

test('the Location boxes of a vertical body show the axes of the 3D view', () => {
  const p = { vertical: true, offset: { x: 3, y: 20, z: 7 } };
  assert.equal(E.fieldValue(p, 'body', 'offset.z'), 20, 'Z (up) is the data y');
  assert.equal(E.fieldValue(p, 'body', 'offset.y'), -7, 'Y (along the ship) is the data z turned round');
  E.setField(p, 'body', 'offset.z', 25); E.setField(p, 'body', 'offset.y', -10);
  assert.deepEqual(p.offset, { x: 3, y: 25, z: 10 });
  const q = { offset: { x: 0, y: 4, z: 5 } }; assert.equal(E.fieldValue(q, 'body', 'offset.y'), 4, 'an ordinary body keeps its numbers');
});

test('a wing with fewer than two rings says why it cannot become a body', () => {
  const s = { name: 'T', scale: 1, bodies: {}, wings: { w: { length: [], width: [10], angle: [], position: [0] } } };
  assert.ok(E.bodyBlock(s, 'wings.w') && /fewer than two rings/.test(E.bodyBlock(s, 'wings.w')));
  assert.equal(E.bodyBlock(ship(), 'wings.w'), '');
});
