// The new textures of the game (livery.js): drawn tiles, their place in the model, the pictures and the exports
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../livery.js'), M = require('../model.js'), E = require('../ship-edit.js'), T = require('../textures.js'), P = require('../mcp/picture.js');
const ship = more => ({ name: 'L', level: 2, model: 1, size: 1, specs: {}, bodies: { main: { section_segments: 8, offset: { x: 0, y: 0, z: 0 }, position: { x: [0, 0, 0], y: [-30, 0, 30], z: [0, 0, 0] }, width: [5, 10, 5], height: [5, 10, 5], texture: [4, 1], ...more } } });
const at = (n, x, y) => { const i = 4 * (Math.floor(y * L.S) * L.S + Math.floor(x * L.S)); return [...L.pixels(n).slice(i, i + 3)]; }, red = c => c[0] > 2.5 * c[1] && c[0] > 2.5 * c[2];

test('0 to 23 and 36 to 57 exist, each with a picture of its own', () => {
  assert.equal(L.NUMBERS.length, 46);
  for (const n of [-1, 24, 35, 58, 1.5, null, undefined, '3']) { assert.equal(L.has(n), false); assert.equal(L.tile(n), null); }
  const seen = new Set(L.NUMBERS.map(n => Buffer.from(L.pixels(n)).toString('base64'))); assert.equal(seen.size, 46);
  assert.ok(L.NUMBERS.every(n => L.pixels(n).length === 4 * L.S * L.S));
});
test('the marks are where the game has them, in red for the ship color', () => {
  for (const [n, x, y] of [[40, .5, .9], [41, .5, .2], [44, .1, .5], [52, .5, .9], [53, .9, .1], [54, .9, .1], [54, .1, .9], [55, .9, .4], [57, .1, .9]]) assert.ok(red(at(n, x, y)), `livery ${n} at ${x}, ${y}`);
  for (const [n, x, y] of [[40, .2, .9], [41, .5, .8], [52, .5, .5], [54, .2, .5], [55, .9, .87]]) assert.ok(!red(at(n, x, y)), `livery ${n} at ${x}, ${y}`);
});
test('a model face knows its livery; an exact color hides it', () => {
  const f = M.build(ship({ livery: [-1, 42] })).faces; assert.ok(f.filter(x => x.seg === 0).every(x => !x.look)); assert.ok(f.filter(x => x.seg === 1).every(x => x.look.livery === 42));
  assert.equal(M.build(ship({ livery: 42, color: '#fff' })).faces[0].look.livery, null);
});
test('the OBJ points into the sheet of the liveries and its MTL names the picture', () => {
  const opts = { tile: T.tile, livery: L.tile, mtl: 'a.mtl' }, s = ship({ livery: [-1, 42] }), m = M.build(s), o = E.toOBJ(m, s, opts);
  assert.match(o, /usemtl ship_livery/); assert.match(o, /usemtl ship_texture/);
  const t = L.tile(42), uv = E.faceUV(m.faces.find(x => x.look && x.look.livery === 42), T.tile, L.tile);
  assert.ok(uv.every(q => 1 - q[1] >= t.row / 8 - 1e-9 && 1 - q[1] <= (t.row + 1) / 8 + 1e-9));
  assert.match(E.toMTL(m, 'a.png', 'b.png'), /newmtl ship_livery\n(.*\n)*map_Kd b\.png/); assert.doesNotMatch(E.toMTL(m, 'a.png', ''), /livery/);
  const none = ship({ livery: 24 }); assert.doesNotMatch(E.toOBJ(M.build(none), none, opts), /ship_livery/);
});
test('the pictures of the MCP server show the liveries; a number that does not exist leaves the texture', () => {
  const pic = more => P.picture(ship(more), ['side'], 0, 60).data;
  assert.notDeepEqual(pic(), pic({ livery: 41 })); assert.deepEqual(pic(), pic({ livery: 24 }));
});
test('the top of a texture is the front of a body: 17 is dark there and glows at the other end', () => {
  const fills = [], g = { save() {}, restore() {}, translate(x, y) { this.at = [x, y]; }, beginPath() {}, rect() {}, clip() {}, fill() {}, ellipse() {}, createLinearGradient: (x0, y0, x1, y1) => ({ y0, y1, addColorStop() {} }), fillRect() { fills.push([this.at, this.fillStyle]); } };
  T.atlas({ getContext: () => g });
  const t = T.tile(17), f = fills.find(([o, s]) => o[0] === t.col * T.TW && o[1] === t.row * T.TH && typeof s === 'object')[1];
  assert.equal(f.y0, T.TH); assert.equal(f.y1, 0);
});
