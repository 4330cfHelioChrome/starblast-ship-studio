const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../gif');

test('the GIF writer makes a well-formed looping file', () => {
  const w = 16, h = 8, frames = [0, 1, 2].map(n => { const a = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < a.length; i += 4) { a[i] = n * 90; a[i + 1] = 40; a[i + 2] = 200 - n * 60; a[i + 3] = 255; } return a; });
  const g = G.encode(frames, w, h, 5);
  assert.equal(String.fromCharCode(...g.slice(0, 6)), 'GIF89a'); assert.equal(g[6] | (g[7] << 8), w); assert.equal(g[8] | (g[9] << 8), h);
  assert.equal(g[g.length - 1], 0x3b, 'trailer'); assert.ok(String.fromCharCode(...g).includes('NETSCAPE2.0'), 'loops');
  assert.equal([...g].filter((b, i) => b === 0x21 && g[i + 1] === 0xf9).length >= 3, true, 'a delay block for each frame');
});
