// Pictures of a ship without a browser: a small software renderer (triangles with depth, light and the Studio's own drawn textures) and a PNG writer.
const zlib = require('zlib');
const Model = require('../model.js'), Tex = require('../textures.js'), Livery = require('../livery.js');

/* ----- PNG ----- */
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(w, h, rgb) {
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length); b.write(type, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  const raw = Buffer.alloc(h * (1 + 3 * w)); for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, rgb.byteOffset + 3 * w * y, 3 * w).copy(raw, y * (1 + 3 * w) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/* ----- the texture sheet, as textures.js paints it ----- */
function hue(h, s, l) { const f = n => { const k = (n + h / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return [f(0), f(8), f(4)]; }
let sheet = null; const atlas = () => sheet || (sheet = Tex.flatSheet());

/* ----- the ship ----- */
// The views: where the eye is and which way is up, as [right, ahead, above] of the ship
const VIEWS = { angle: [[.75, .9, .95], [0, 0, 1]], top: [[0, 0, 1], [0, 1, 0]], bottom: [[0, 0, -1], [0, 1, 0]], side: [[1, 0, 0], [0, 0, 1]], front: [[0, 1, 0], [0, 0, 1]], rear: [[0, -1, 0], [0, 0, 1]] };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
const world = v => [v[1], -v[0], v[2]];                        // model point [along, sideways, up] (the nose at negative "along") -> [right, ahead, above]
const BACK = [16, 18, 23];

// Draws one view into the picture P at (ox, oy), size x size. scale: pixels per model unit
function draw(P, m, name, ox, oy, size, scale, ship) {
  const eye = unit(VIEWS[name][0]), right = unit(cross(VIEWS[name][1], eye)), up = cross(eye, right), T = atlas(), light = unit([.35, .45, .85]);
  const b = m.bounds, mid = world([0, 1, 2].map(k => (b.lo[k] + b.hi[k]) / 2)), depth = new Float32Array(size * size).fill(-Infinity);
  const V = m.vertices.map(v => { const w = world(v), d = [w[0] - mid[0], w[1] - mid[1], w[2] - mid[2]]; return [size / 2 + dot(d, right) * scale, size / 2 - dot(d, up) * scale, dot(d, eye)]; });
  const W = m.vertices.map(world), dir = unit(right.map((r, k) => r * light[0] + up[k] * light[1] + eye[k] * light[2]));
  for (const f of m.faces) {
    const [A, B, C] = f.i.map(i => V[i]), [p, q, r] = f.i.map(i => W[i]), n = unit(cross(q.map((x, k) => x - p[k]), r.map((x, k) => x - p[k]))), lit = .35 + .65 * Math.abs(dot(n, dir));
    const area = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (!(Math.abs(area) > 1e-6)) continue;
    const lk = f.look || {}, paint = lk.paint, lv = paint ? null : Livery.tile(lk.livery), t = lv || Tex.tile(Number(f.tex) || 0), own = lk.glow && t.lit ? lk.glow.map(k => k / 255) : ship, LP = lv && Livery.pixels(lk.livery), LS = Livery.S, [ua, ub, uc] = f.uv;
    const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(size - 1, Math.ceil(Math.max(A[0], B[0], C[0]))), y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(size - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const X = x + .5, Y = y + .5, w1 = ((X - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (Y - A[1])) / area, w2 = ((B[0] - A[0]) * (Y - A[1]) - (X - A[0]) * (B[1] - A[1])) / area, w0 = 1 - w1 - w2; if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const z = w0 * A[2] + w1 * B[2] + w2 * C[2], at = y * size + x; if (z <= depth[at]) continue; depth[at] = z;
      const u = w0 * ua[0] + w1 * ub[0] + w2 * uc[0], v = w0 * ua[1] + w1 * ub[1] + w2 * uc[1], su = Math.floor(((t.col + t.frac + Math.min(.996, u - Math.floor(u))) % Tex.COLS) * Tex.TW), sv = Math.floor((t.row + Math.max(.01, Math.min(.98, v))) * Tex.TH), s = 4 * (sv * T.w + su);
      let c; if (lv) { const i = 4 * (Math.min(LS - 1, Math.floor(Math.max(0, (v - .1) / .8) * LS)) * LS + Math.floor((u - Math.floor(u)) * .9999 * LS)); c = [LP[i], LP[i + 1], LP[i + 2]]; } else c = [T.data[s], T.data[s + 1], T.data[s + 2]]; if (t.tint) { const base = Math.min(c[1], c[2]), glow = Math.max(0, c[0] - base); c = own.map(k => base + k * glow); } if (paint) c = paint;
      const o = 3 * ((oy + y) * P.w + ox + x); for (let k = 0; k < 3; k++) P.rgb[o + k] = Math.min(255, c[k] * lit);
    }
  }
  if (name === 'top') for (const g of m.guns) {                 // where the cannons are and which way they shoot
    const w = world(g.p), d = [w[0] - mid[0], w[1] - mid[1], w[2] - mid[2]], x = size / 2 + dot(d, right) * scale, y = size / 2 - dot(d, up) * scale, h = world(g.d), dx = dot(h, right), dy = -dot(h, up);
    for (let i = 0; i < size * .05; i += .5) for (let k = -1; k <= 1; k++) { const X = Math.round(x + dx * i - dy * k), Y = Math.round(y + dy * i + dx * k); if (X >= 0 && Y >= 0 && X < size && Y < size) P.rgb.set([255, 214, 64], 3 * ((oy + Y) * P.w + ox + X)); }
  }
}
// the scale at which the angled view just fits: measured on the corners as the eye sees them
function fit(m, S) {
  const eye = unit(VIEWS.angle[0]), right = unit(cross(VIEWS.angle[1], eye)), up = cross(eye, right), b = m.bounds, mid = world([0, 1, 2].map(k => (b.lo[k] + b.hi[k]) / 2)); let far = 1e-6;
  for (const v of m.vertices) { const w = world(v), d = w.map((x, k) => x - mid[k]); far = Math.max(far, Math.abs(dot(d, right)), Math.abs(dot(d, up))); }
  return .46 * S / far;
}
// ship -> { data: PNG, m: the model }. views: names of VIEWS, laid out in rows of two (one alone fills the picture); shipHue: the ship colour, 0 to 360
function picture(ship, views = ['angle', 'top', 'side', 'front'], shipHue = 190, size = 420) {
  const m = Model.build(ship); if (!m.bounds) throw new Error('The ship has nothing to draw: every part is incomplete (see check_ship).');
  if (views.length === 1) size = Math.round(size * 1.6);
  const cols = Math.min(2, views.length), rows = Math.ceil(views.length / cols), S = 2 * size, P = { w: cols * S, h: rows * S, rgb: null }; P.rgb = new Uint8ClampedArray(3 * P.w * P.h);
  for (let i = 0; i < P.rgb.length; i += 3) P.rgb.set(BACK, i);
  const b = m.bounds, span = [0, 1, 2].map(k => b.hi[k] - b.lo[k]), scale = .92 * S / Math.max(...span, 1e-6), ink = hue(shipHue, 1, .5).map(v => v / 255);
  views.forEach((v, i) => draw(P, m, v, (i % cols) * S, Math.floor(i / cols) * S, S, v === 'angle' ? fit(m, S) : scale, ink));
  const w = cols * size, h = rows * size, out = new Uint8Array(3 * w * h);        // drawn at twice the size and halved: smooth edges
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) { const a = 3 * (2 * y * P.w + 2 * x) + k, d = 3 * P.w; let v = (P.rgb[a] + P.rgb[a + 3] + P.rgb[a + d] + P.rgb[a + d + 3]) / 4; if (cols > 1 && x === size || rows > 1 && y % size === 0 && y) v = 60; out[3 * (y * w + x) + k] = v; }
  return { data: png(w, h, out), m };
}

/* ----- the map of a flight ----- */
// track: [x, y, share of the top speed] of every few ticks; rocks: [x, y, r, broken]; marks: [x, y, colour]
function map(track, rocks, marks, size = 640) {
  const X = track.map(p => p[0]), Y = track.map(p => p[1]), lo = [Math.min(...X), Math.min(...Y)], hi = [Math.max(...X), Math.max(...Y)], span = Math.max(40, hi[0] - lo[0], hi[1] - lo[1]) + 24, k = size / span, cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2;
  const rgb = new Uint8Array(3 * size * size); for (let i = 0; i < rgb.length; i += 3) rgb.set(BACK, i);
  const at = (x, y) => [size / 2 + (x - cx) * k, size / 2 - (y - cy) * k];
  const disc = (x, y, r, c, ring) => { const [a, b] = at(x, y); for (let j = Math.floor(b - r); j <= b + r; j++) for (let i = Math.floor(a - r); i <= a + r; i++) { const d = Math.hypot(i + .5 - a, j + .5 - b); if (i >= 0 && j >= 0 && i < size && j < size && d <= r && (!ring || d > r - 1.5)) rgb.set(c, 3 * (j * size + i)); } };
  const step = span > 400 ? 100 : 10; for (let g = Math.ceil((cx - span / 2) / step) * step; g < cx + span / 2; g += step) { const x = Math.floor(at(g, 0)[0]); if (x >= 0 && x < size) for (let j = 0; j < size; j++) rgb.set([26, 29, 36], 3 * (j * size + x)); }
  for (let g = Math.ceil((cy - span / 2) / step) * step; g < cy + span / 2; g += step) { const y = Math.floor(at(0, g)[1]); if (y >= 0 && y < size) for (let i = 0; i < size; i++) rgb.set([26, 29, 36], 3 * (y * size + i)); }
  for (const [x, y, r, broken] of rocks) disc(x, y, Math.max(1.5, r * k), broken ? [150, 84, 50] : [104, 96, 92], broken);
  track.forEach((p, i) => { const q = track[Math.min(i + 1, track.length - 1)], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) * k)), s = Math.max(0, Math.min(1, p[2])); for (let j = 0; j < n; j++) disc(p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n, 1.6, [60 + 60 * s, 90 + 130 * s, 160 + 95 * s]); });
  for (const [x, y, c] of marks) disc(x, y, 5, c);
  return { data: png(size, size, rgb), span };
}
/* ----- charts ----- */
// small digits, 3 x 5 dots each, for the numbers on a chart
const FONT = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
function number(P, n, x, y, k, c = [255, 255, 255]) {
  const T = String(n).split('').map(d => FONT[+d]).filter(Boolean), w = (4 * T.length + 1) * k; for (let j = 0; j < 7 * k; j++) for (let i = 0; i < w; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= P.w || Y >= P.h) continue; const a = Math.floor(i / k) - 1, b = Math.floor(j / k) - 1, on = a >= 0 && b >= 0 && b < 5 && a % 4 < 3 && T[a >> 2] && T[a >> 2][3 * b + a % 4] === '1'; P.rgb.set(on ? c : [0, 0, 0], 3 * (Y * P.w + X)); }
}
const blank = (w, h) => { const P = { w, h, rgb: new Uint8ClampedArray(3 * w * h) }; for (let i = 0; i < P.rgb.length; i += 3) P.rgb.set(BACK, i); return P; };
// all textures or liveries with their numbers. The top of a tile points to the front of a body; on a wing its left edge touches the ship and its bottom is the front.
function chart(kind, numbers, shipHue = 190, size = 104) {
  const COLS = 8, gap = 6, P = blank(COLS * (size + gap) + gap, Math.ceil(numbers.length / COLS) * (size + gap) + gap), own = hue(shipHue, 1, .5).map(v => v / 255), T = atlas();
  numbers.forEach((n, j) => {
    const ox = gap + (j % COLS) * (size + gap), oy = gap + Math.floor(j / COLS) * (size + gap), t = kind === 'livery' ? Livery.tile(n) : Tex.tile(n), L = kind === 'livery' && Livery.pixels(n);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = (x + .5) / size, v = (y + .5) / size; let c; if (L) { const i = 4 * (Math.floor(v * Livery.S) * Livery.S + Math.floor(u * Livery.S)); c = [L[i], L[i + 1], L[i + 2]]; } else { const i = 4 * (Math.floor((t.row + Math.max(.01, Math.min(.98, v))) * Tex.TH) * T.w + Math.floor(((t.col + t.frac + Math.min(.996, u)) % Tex.COLS) * Tex.TW)); c = [T.data[i], T.data[i + 1], T.data[i + 2]]; }
      if (t.tint) { const base = Math.min(c[1], c[2]), glow = Math.max(0, c[0] - base); c = own.map(k => base + k * glow); } P.rgb.set(c, 3 * ((oy + y) * P.w + ox + x));
    }
    number(P, n, ox, oy, 3);
  });
  return png(P.w, P.h, P.rgb);
}
// many ships in one picture, a row (or more) for every tier, each with its number. ships: [{ ship, code, level }]; all at the scale they have beside each other in the game
function family(ships, shipHue = 190, size = 150, COLS = 6) {
  const rows = []; for (const s of ships) { let r = rows[rows.length - 1]; if (!r || r[0].level !== s.level || r.length >= COLS) rows.push(r = []); r.push(s); }
  const M = new Map(ships.map(s => { const m = Model.build(s.ship); return [s, m.bounds ? m : null]; })), far = s => { const m = M.get(s); return m ? Math.max(...[0, 1].map(k => m.bounds.hi[k] - m.bounds.lo[k])) * m.unit : 0; }, most = Math.max(...ships.map(far), 1e-6), S = 2 * size, ink = hue(shipHue, 1, .5).map(v => v / 255), cols = Math.max(...rows.map(r => r.length));
  const P = blank(cols * S, rows.length * S); rows.forEach((r, j) => r.forEach((s, i) => { const m = M.get(s); if (m) draw(P, m, 'top', i * S, j * S, S, .94 * S * m.unit / most, ink); }));
  const Q = blank(cols * size, rows.length * size); for (let y = 0; y < Q.h; y++) for (let x = 0; x < Q.w; x++) for (let k = 0; k < 3; k++) { const a = 3 * (2 * y * P.w + 2 * x) + k, d = 3 * P.w; Q.rgb[3 * (y * Q.w + x) + k] = (P.rgb[a] + P.rgb[a + 3] + P.rgb[a + d] + P.rgb[a + d + 3]) / 4; }
  rows.forEach((r, j) => r.forEach((s, i) => number(Q, s.code, i * size + 4, j * size + 4, 3))); return png(Q.w, Q.h, Q.rgb);
}
/* ----- what can be seen ----- */
// which part is in front at every pixel of a view, and how many pixels every part would fill alone -> { seen: Map(part -> pixels), alone: Map(part -> pixels), all }
function sight(m, name, size = 150) {
  const eye = unit(VIEWS[name][0]), right = unit(cross(VIEWS[name][1], eye)), up = cross(eye, right), b = m.bounds, mid = world([0, 1, 2].map(k => (b.lo[k] + b.hi[k]) / 2)), scale = .6 * size / Math.max(...[0, 1, 2].map(k => b.hi[k] - b.lo[k]), 1e-6);
  const V = m.vertices.map(v => { const d = world(v).map((x, k) => x - mid[k]); return [size / 2 + dot(d, right) * scale, size / 2 - dot(d, up) * scale, dot(d, eye)]; }), depth = new Float32Array(size * size).fill(-Infinity), who = new Array(size * size), cover = new Map();
  for (const f of m.faces) {
    const [A, B, C] = f.i.map(i => V[i]), area = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (!(Math.abs(area) > 1e-6)) continue; let own = cover.get(f.key); if (!own) cover.set(f.key, own = new Set());
    for (let y = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))); y <= Math.min(size - 1, Math.ceil(Math.max(A[1], B[1], C[1]))); y++) for (let x = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))); x <= Math.min(size - 1, Math.ceil(Math.max(A[0], B[0], C[0]))); x++) {
      const X = x + .5, Y = y + .5, w1 = ((X - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (Y - A[1])) / area, w2 = ((B[0] - A[0]) * (Y - A[1]) - (X - A[0]) * (B[1] - A[1])) / area, w0 = 1 - w1 - w2; if (w0 < 0 || w1 < 0 || w2 < 0) continue; const at = y * size + x, z = w0 * A[2] + w1 * B[2] + w2 * C[2]; own.add(at); if (z > depth[at]) { depth[at] = z; who[at] = f; }
    }
  }
  const seen = new Map(), faces = []; let all = 0; for (const f of who) if (f) { all++; seen.set(f.key, (seen.get(f.key) || 0) + 1); faces.push(f); } return { seen, alone: new Map([...cover].map(([k, s]) => [k, s.size])), all, faces };
}
module.exports = { picture, sight, chart, family, map, png, VIEWS: Object.keys(VIEWS), atlas };
