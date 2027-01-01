const test = require('node:test');
const assert = require('node:assert/strict');
const { tile, canon, COLS, ROWS, TINTED } = require('../textures');

test('texture numbers follow the editor: 15 shows as 13, 15.1 as 15, 31 is the same as 63', () => {
  assert.equal(canon(15), 13);
  assert.equal(canon(15.1), 15);
  assert.equal(canon(31), 63);
  assert.equal(canon(63), 63);
  assert.equal(canon(undefined), 0);
  assert.equal(canon(-3), 0);
  assert.equal(canon(200), 0);
});

test('every texture has its own place on the 8 x 8 sheet', () => {
  const seen = new Set();
  for (let n = 0; n < COLS * ROWS; n++) {
    const t = tile(n);
    assert.ok(t.col >= 0 && t.col < COLS && t.row >= 0 && t.row < ROWS);
    if (n !== 15 && n !== 31) seen.add(t.col + ',' + t.row);
  }
  assert.equal(seen.size, COLS * ROWS - 2);
});

test('the ship-color textures are flagged for tinting, the others are not', () => {
  for (const n of [10, 11, 16, 17, 18, 42, 43, 48, 49, 50, 63, 31]) assert.equal(tile(n).tint, 1, 'texture ' + n);
  for (const n of [0, 5, 6, 7, 8, 9, 12, 13, 14, 15, 39, 62]) assert.equal(tile(n).tint, 0, 'texture ' + n);
  assert.ok(TINTED.has(63));
});

test('the sheet holds every texture: the surface in the colours, the lights apart from it', () => {
  const T = require('../textures'), S = T.sheet(), F = T.flatSheet();
  assert.equal(S.w, T.COLS * T.TW); assert.equal(S.h, T.ROWS * T.TH); assert.equal(S.data.length, 4 * S.w * S.h); assert.equal(F.data.length, S.data.length);
  const px = (sh, n, u, v) => { const o = 4 * ((Math.floor(n / T.COLS) * T.TH + Math.floor(v * T.TH)) * sh.w + n % T.COLS * T.TW + Math.floor(u * T.TW)); return [...sh.data.subarray(o, o + 4)]; };
  assert.deepEqual(px(S, 63, .5, .5), [255, 0, 0, 0]);                              // pure red stands for the ship colour
  assert.deepEqual(px(S, 1, .5, .5).slice(0, 3), [204, 204, 204]); assert.deepEqual(px(S, 4, .5, .5).slice(0, 3), [51, 51, 51]);
  assert.equal(px(S, 17, .5, .99)[3], 255); assert.equal(px(S, 17, .01, .01)[3], 0);  // all light at the back, dark at the front
  for (let n = 0; n < 64; n++) { let lit = false; const t = T.paint(n); for (let i = 3; i < t.length; i += 4) if (t[i]) { lit = true; break; } if (T.LIT.has(n)) assert.ok(lit, 'lights of texture ' + n); if (n < 8 || n === 63) assert.ok(!lit, 'no lights on texture ' + n); }
  for (let i = 3; i < F.data.length; i += 4096) assert.equal(F.data[i], 255);       // the flat picture is opaque
});

test('a decimal part slides the window over the sheet', () => {
  const { tile } = require('../textures');
  assert.equal(tile(3).frac, 0); assert.equal(tile(3.9).t, 3); assert.ok(Math.abs(tile(3.9).frac - .9) < 1e-9); assert.ok(Math.abs(tile(10.24).frac - .24) < 1e-9);
  assert.equal(tile(15.1).t, 15); assert.equal(tile(15).t, 13);                    // exactly 15 is shown as 13; 15.1 is the real 15
  assert.equal(tile(3.9).tint, tile(4).tint); assert.equal(tile(10.1).tint, tile(10).tint);
});
