// The fields beside the texture: livery, color, glow, zone (one value, or one per segment)
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../model.js'), E = require('../ship-edit.js'), Ed = require('../editor.js'), Code = require('../mcp/code.js'), BuildCore = require('../aibuild.js');
const ship = more => ({ name: 'L', level: 2, model: 1, size: 1, specs: {}, bodies: { main: { section_segments: 8, offset: { x: 0, y: 0, z: 0 }, position: { x: [0, 0, 0, 0], y: [-30, -10, 10, 30], z: [0, 0, 0, 0] }, width: [0, 10, 10, 0], height: [0, 8, 8, 0], texture: [4, 10, 17], ...more } },
  wings: { w: { length: [40, 20], width: [60, 30, 10], angle: [0, 0], position: [0, 20, 30], doubleside: true, offset: { x: 20, y: 0, z: 0 }, bump: { position: 0, size: 10 }, texture: [1, 11], ...more } },
  tori: { t: { segments: 4, section_segments: 8, radius: 30, width: [6], height: [6], position: { x: [0], y: [0] }, offset: { x: 0, y: 0, z: 0 }, texture: [4], ...more } } });
const looks = (s, id) => { const out = []; for (const f of M.build(s).faces) if (f.key === id) out[f.seg] = f.look; return out; };

test('colors are read as #rrggbb, #rgb and numbers', () => {
  assert.deepEqual(['#ff8800', '#F80', 0xff8800, 'red', null, -1, 1.5].map(M.rgb), [[255, 136, 0], [255, 136, 0], [255, 136, 0], null, null, null, null]);
});
test('bodies, wings and rings: one value is for all, a short list repeats its last, null sets nothing', () => {
  const s = ship({ color: ['#ff0000', null], zone: 'hull' });
  for (const id of ['bodies.main', 'wings.w', 'tori.t']) { const l = looks(s, id); assert.deepEqual(l[0].paint, [255, 0, 0]); assert.equal(l[1].paint, null); assert.equal(l.at(-1).paint, null); assert.ok(l.every(x => x.lines)); }
});
test('a ship without the fields is as before, and none of them changes shape or hitbox', () => {
  assert.ok(looks(ship(), 'bodies.main').every(x => x === undefined));
  const a = ship(), b = ship({ color: '#123456', glow: '#40e0ff', zone: 'trim', livery: 3 });
  assert.deepEqual(M.build(a).vertices, M.build(b).vertices); assert.deepEqual(E.typespec(a), E.typespec(b));
});
test('panel lines: only hull, trim and accent, and not where a livery is used', () => {
  const l = looks(ship({ zone: ['hull', 'metal', 'trim'], livery: [-1, -1, 5] }), 'bodies.main'); assert.equal(l[0].lines, true); assert.equal(l[1], undefined); assert.equal(l[2].lines, false); assert.equal(l[2].livery, 5);
});
test('setLook keeps one value where all are the same and drops an empty field', () => {
  const p = ship().bodies.main; E.setLook(p, 'color', [1], '#ff0000', 3); assert.deepEqual(p.color, [null, '#ff0000', null]);
  E.setLook(p, 'color', [0, 1, 2], '#00ff00', 3); assert.equal(p.color, '#00ff00'); E.setLook(p, 'color', [0, 1, 2], null, 3); assert.ok(!('color' in p));
  E.setLook(p, 'livery', [2], 7, 3); assert.deepEqual(p.livery, [-1, -1, 7]);
  const s = ship(); assert.deepEqual(['bodies.main', 'wings.w', 'tori.t'].map(i => E.segments(s, i)), [3, 2, 4]);
});
test('the fields follow their segments when sections are cut, removed, capped, joined or a wing becomes a body', () => {
  const c = ['#111111', '#222222', '#333333'], s = ship({ color: c.slice() });
  E.cutSegment(s, 'bodies.main', 1, 2); assert.deepEqual(s.bodies.main.color, [c[0], c[1], c[1], c[1], c[2]]);
  const r = ship({ color: c.slice() }); E.removeSection(r, 'bodies.main', 0); assert.deepEqual(r.bodies.main.color, c.slice(1));
  const j = ship({ color: c.slice(), zone: 'hull' }); j.bodies.two = E.clone(j.bodies.main); j.bodies.two.offset.y = 100; delete j.bodies.two.zone; j.bodies.two.color = '#444444';
  assert.ok(E.joinBodies(j, ['bodies.main', 'bodies.two']).id); assert.deepEqual(j.bodies.main.color, [...c, c[2], '#444444', '#444444', '#444444']); assert.deepEqual(j.bodies.main.zone, ['hull', 'hull', 'hull', 'hull', null, null, null]);
  const w = ship({ zone: ['hull', 'accent'] }), ids = E.wingToBody(w, 'wings.w'); assert.deepEqual(E.partOf(w, ids[0]).zone, ['hull', 'accent']);
});
test('every export keeps the fields', () => {
  const more = { color: ['#c9962e', null], glow: '#ff7a1a', zone: ['metal', 'hull'], livery: [50, -1] }, s = ship(more), has = p => { for (const k of Object.keys(more)) assert.deepEqual(p[k], more[k]); };
  has(E.gameShip(s).bodies.main); has(Code.read(Code.write(s)).wings.w);
  const js = E.modCode(s); has(JSON.parse(JSON.parse(/var ship_code = (".*");/.exec(js)[1])).tori.t);
  const m = M.build(s), obj = E.toOBJ(m, s, { mtl: 'a.mtl' }); assert.match(obj, /usemtl paint_c9962e/); assert.match(obj, /usemtl ship_texture/); assert.match(E.toMTL(m, 'a.png'), /newmtl paint_c9962e\n.*\nKd 0\.7882 0\.5882 0\.1804/);
});
test('Check tells wrong values and a glow without lights', () => {
  const msgs = more => E.validate(ship(more)).filter(x => x.id === 'bodies.main').map(x => x.msg).join('|');
  assert.match(msgs({ color: 'red' }), /is not a color/); assert.match(msgs({ zone: 'wood' }), /does not exist/); assert.match(msgs({ livery: -2 }), /livery -2/); assert.match(msgs({ livery: [3, 24] }), /livery 24 does not exist/);
  assert.match(msgs({ glow: ['#fff', null] }), /no lights/); assert.equal(msgs({ glow: '#fff', zone: 'hull', color: [null, '#abc', null], livery: -1 }), '');
});
test('the code editor offers the fields and the names of the zones; the AI build view does not blend colors', () => {
  const code = 'return model =\n  bodies:\n    main:\n      '; assert.ok(['livery', 'color', 'glow', 'zone'].every(k => Ed.suggest(code, code.length, true).items.some(i => i.label === k)));
  const z = code + "zone: ['hull', 'no"; assert.deepEqual(Ed.suggest(z, z.length).items, [{ label: 'nozzle', insert: 'nozzle' }]);
  const a = ship({ color: 0x000000 }), b = ship({ color: 0xffffff }), st = BuildCore.plan(a, b); assert.equal(st[0].frame(.5).bodies.main.color, 0xffffff);
});
