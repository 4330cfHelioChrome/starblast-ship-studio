const test = require('node:test'), assert = require('node:assert'), C = require('../freecam.js');
const half = z => 70 * Math.tan(Math.PI / 8 * z), close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' / ' + b);

test('zooming changes the height of the view by the factor and keeps the point under the pointer', () => {
  const c = { x: 5, y: -3, zoom: 1 }, h0 = half(1), at = (c, px, py, h) => [c.x + px * 2 * h / 600, c.y - py * 2 * h / 600], was = at(c, 120, -80, h0);
  C.zoom(c, 1.5, h0, 600, 120, -80); close(half(c.zoom), 1.5 * h0); const now = at(c, 120, -80, half(c.zoom)); close(now[0], was[0]); close(now[1], was[1]);
});

test('the map moves with the finger', () => { const c = { x: 0, y: 0, zoom: 1 }; C.pan(c, 300, 300, 30, 600); close(c.x, -30); close(c.y, 30); });

test('the zoom stays within its limits, also on a small map', () => {
  close(C.hold(30, 100) * 30, C.MOST); close(C.hold(30, .001) * 30, C.LEAST); close(C.hold(30, 100, 50) * 30, 50); close(C.hold(6, .5) * 6, 6);
});
