// Ready parts for the MCP server: an AI says what it wants ("an engine at the rear of the hull, one on each side") and gets ordinary bodies and wings with enough sections, steps, hollow
// exhausts and muzzles, and a fitting texture per strip, put exactly onto the surface of the part they belong to. What is usual was counted in the 34 vanilla ships (December 2026 / January 2027):
// 5 to 10 sections, 3 to 5 textures per body, a third of the bodies with a hollow end. The shapes are our own.
const Edit = require('../ship-edit.js'), Model = require('../model.js');
const r1 = v => Math.round(v * 10) / 10, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ----- the surface of a part, in the units of the code: x sideways, y along (nose negative), z up ----- */
function surface(ship, id) {
  const m = Model.build(ship), k = 100 / (Number(ship.scale) || 1), T = m.faces.filter(f => f.key === id).map(f => f.i.map(i => { const v = m.vertices[i]; return [v[1] * k, v[0] * k, v[2] * k]; }));
  if (!T.length) throw new Error(`"${id}" has no shape yet.`); const P = T.flat(), lo = [0, 1, 2].map(a => Math.min(...P.map(p => p[a]))), hi = [0, 1, 2].map(a => Math.max(...P.map(p => p[a]))); return { T, P, lo, hi };
}
// where a line along `axis` through (a, b) of the other two axes meets the part: the lowest and highest value, or null
function pierce(T, axis, a, b) {
  const [i, j] = [0, 1, 2].filter(x => x !== axis), out = [];
  for (const [A, B, C] of T) {
    const d = (B[i] - A[i]) * (C[j] - A[j]) - (C[i] - A[i]) * (B[j] - A[j]); if (Math.abs(d) < 1e-9) continue;
    const u = ((a - A[i]) * (C[j] - A[j]) - (C[i] - A[i]) * (b - A[j])) / d, v = ((B[i] - A[i]) * (b - A[j]) - (a - A[i]) * (B[j] - A[j])) / d; if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) out.push(A[axis] + u * (B[axis] - A[axis]) + v * (C[axis] - A[axis]));
  }
  return out.length ? [Math.min(...out), Math.max(...out)] : null;
}

// the same, but a line that misses the part moves towards the middle of it until it meets it -> { at: where the line went, hit } or null
function meet(T, axis, a, b, move, mid) { const from = move ? b : a; for (let i = 0; i <= 20; i++) { const v = from + (mid - from) * i / 20, hit = move ? pierce(T, axis, a, v) : pierce(T, axis, v, b); if (hit) return { at: i ? from + (mid - from) * Math.min(1, (i + 1) / 20) : v, hit }; } return null; }

/* ----- shapes: rows of [place 0..1 from front to back, width, height (share of the half size), z (share of the half height), texture of the strip that begins here, its zone] ----- */
const H = 'hull', T = 'trim', A = 'accent', M = 'metal', G = 'glass', N = 'nozzle', U = 'gun';
const HULLS = {
  needle: [[.03, 0, 0, -.1, 4, M], [0, .1, .12, -.1, 63, A], [.1, .26, .3, -.1, 3, M], [.13, .32, .36, -.08, 2, H], [.38, .62, .7, 0, 10, H], [.62, 1, 1, .05, 2, H], [.84, .9, .88, .05, 63, A], [.88, .8, .8, .05, 4, M], [1, .56, .6, .05, 17, N], [.93, .44, .48, .05, 17, N], [.93, 0, 0, .05]],
  wedge: [[.02, 0, 0, -.25, 4, M], [0, .34, .16, -.25, 3, M], [.07, .46, .3, -.2, 63, A], [.3, .74, .62, -.08, 2, H], [.55, 1, .94, 0, 10, H], [.78, .96, 1, 0, 3, M], [.82, .88, .94, 0, 2, H], [1, .7, .62, .05, 17, N], [.94, .58, .48, .05, 17, N], [.94, 0, 0, .05]],
  barrel: [[.05, 0, 0, 0, 5, M], [0, .44, .46, 0, 4, M], [.05, .62, .64, 0, 63, A], [.18, .88, .88, 0, 2, H], [.4, 1, 1, 0, 11, H], [.66, 1, 1, 0, 3, M], [.7, .92, .92, 0, 2, H], [.9, .8, .78, 0, 4, M], [1, .68, .66, 0, 17, N], [.94, .56, .54, 0, 17, N], [.94, 0, 0, 0]],
  arrow: [[.02, 0, 0, -.3, 4, M], [0, .08, .12, -.3, 4, M], [.14, .24, .4, -.2, 2, H], [.34, .42, .74, -.05, 63, A], [.38, .5, .8, 0, 10, H], [.66, .9, 1, .05, 2, H], [.86, 1, .8, .05, 3, M], [1, .8, .56, .05, 17, N], [.95, .66, .44, .05, 17, N], [.95, 0, 0, .05]],
  saucer: [[0, 0, 0, 0, 4, M], [.03, .3, .3, 0, 63, A], [.16, .68, .62, 0, 2, H], [.36, .95, .92, .05, 10, H], [.56, 1, 1, .05, 2, H], [.76, .86, .84, .05, 3, M], [.9, .56, .6, .05, 4, M], [1, .36, .44, .05, 17, N], [.95, .28, .34, .05, 17, N], [.95, 0, 0, .05]],
};
const SHAPES = {
  cockpit: [[0, 0, 0, -.35, 4, M], [.03, .34, .24, -.3, 9, G], [.26, .78, .78, 0, 9, G], [.52, 1, 1, .1, 9, G], [.72, .92, .9, .05, 4, M], [.76, .84, .8, 0, 2, H], [1, .4, .3, -.3, 4, M], [1, 0, 0, -.3]],
  engine: [[.07, 0, 0, 0, 4, N], [.07, .5, .5, 0, 4, M], [0, .66, .66, 0, 3, M], [.05, .8, .8, 0, 63, A], [.16, .94, .94, 0, 2, H], [.5, 1, 1, 0, 12, M], [.62, .96, .96, 0, 3, M], [.8, .88, .88, 0, 4, M], [1, .72, .72, 0, 17, N], [.9, .58, .58, 0, 17, N], [.88, 0, 0, 0]],
  cannon: [[.05, 0, 0, 0, 5, U], [.05, .34, .34, 0, 5, U], [0, .44, .44, 0, 4, U], [.08, .48, .48, 0, 12, U], [.4, .48, .48, 0, 4, U], [.43, .78, .78, 0, 63, A], [.5, .9, .9, 0, 3, U], [.72, 1, 1, 0, 2, H], [.9, .8, .8, 0, 4, M], [1, .5, .5, 0, 4, M], [1, 0, 0, 0]],
  pod: [[0, 0, 0, 0, 4, M], [.03, .36, .36, 0, 63, A], [.16, .72, .72, 0, 2, H], [.42, 1, 1, 0, 10, H], [.7, .96, .96, 0, 3, M], [.74, .86, .86, 0, 2, H], [.95, .5, .5, 0, 4, M], [1, .3, .3, 0, 4, M], [1, 0, 0, 0]],
  intake: [[.25, 0, 0, 0, 5, M], [.25, .8, .74, 0, 5, M], [0, .92, .9, 0, 4, M], [.06, 1, 1, 0, 3, M], [.14, 1, 1, 0, 2, H], [.6, .9, .84, -.1, 63, A], [.68, .84, .74, -.15, 2, H], [1, .5, .24, -.5, 4, M], [1, 0, 0, -.5]],
  spine: [[0, 0, 0, -.5, 4, M], [.04, .5, .3, -.45, 3, M], [.2, .9, .8, -.05, 63, A], [.3, 1, 1, 0, 2, H], [.7, 1, 1, 0, 12, M], [.78, .9, .9, -.05, 3, M], [1, .5, .4, -.4, 4, M], [1, 0, 0, -.4]],
  antenna: [[0, 0, 0, 0, 6, M], [.02, .3, .3, 0, 6, M], [.6, .5, .5, 0, 4, M], [.63, 1, 1, 0, 3, M], [1, .9, .9, 0, 4, M], [1, 0, 0, 0]],
};
const BOX = [40, 140, 220, 320], SINK = { cockpit: .5, engine: .45, cannon: .45, pod: .45, intake: .55, spine: .6, antenna: .5 };
// usual sizes, as shares of the length of the host: [length, width, height] (full sizes)
const USUAL = { cockpit: [.3, .09, .09], engine: [.36, .12, .12], cannon: [.36, .06, .06], pod: [.45, .11, .11], intake: [.3, .09, .07], spine: [.45, .05, .05], antenna: [.2, .015, .015] };

function body(rows, L, W, Hh, c) {
  const list = f => rows.map(f), strips = f => rows.slice(0, -1).map(f);
  return { section_segments: c.box ? BOX : c.sides || 10, offset: { x: 0, y: 0, z: 0 }, position: { x: list(() => 0), y: list(r => r1((r[0] - .5) * L)), z: list(r => r1(r[3] * Hh / 2)) }, width: list(r => r1(r[1] * W / 2)), height: list(r => r1(r[2] * Hh / 2)), texture: strips(r => r[4]), zone: strips(r => r[5]) };
}
const KINDS = ['hull', ...Object.keys(SHAPES), 'wing', 'fin', 'winglet'];
const free = (ship, g, want) => { const base = String(want).replace(/[^\w$]/g, '_') || 'part'; let n = base; for (let i = 2; ship[g] && ship[g][n] !== undefined; i++) n = base + i; return n; };
const biggest = ship => { const B = Object.entries(ship.bodies || {}).map(([k, b]) => { const y = [].concat(b.position && b.position.y || 0).map(Number), w = [].concat(b.width || 0).map(Number); return [(Math.max(...y) - Math.min(...y)) * Math.max(...w), 'bodies.' + k]; }).sort((a, b) => b[0] - a[0]); return B.length ? B[0][1] : null; };
function host(ship, on) {
  if (on === undefined) { const b = biggest(ship); if (!b) throw new Error('The ship has no body yet: begin with a hull.'); return b; }
  const ids = Edit.parts(ship).map(p => p.id), id = ids.find(x => x === on) || ids.find(x => x.split('.')[1] === on); if (!id) throw new Error(`There is no part "${on}". Parts: ${ids.join(', ')}`); return id;
}

// One part onto a copy of the ship -> its id. c: { kind, name, on, side, along, x, z, length, width, height, sink, ... } (see add_parts in server.js)
function add(ship, c) {
  const num = (k, d) => (Number.isFinite(c[k]) ? c[k] : d);
  if (c.kind === 'hull') {
    const L = num('length', 180), b = body(HULLS[c.shape || 'needle'], L, num('width', L * .24), num('height', L * .17), c); b.offset = { x: r1(num('x', 0)), y: r1(num('y', 0)), z: r1(num('z', 0)) }; b.propeller = c.flame !== false; ship.bodies = ship.bodies || {}; const n = free(ship, 'bodies', c.name || 'main'); ship.bodies[n] = b; return 'bodies.' + n;
  }
  const on = host(ship, c.on), S = surface(ship, on), len = S.hi[1] - S.lo[1], wing = ['wing', 'fin', 'winglet'].includes(c.kind), onWing = on.startsWith('wings.');
  const all = (ship.bodies && biggest(ship)) ? surface(ship, biggest(ship)) : S, unit = all.hi[1] - all.lo[1];                       // usual sizes follow the largest body, not a small host
  const mid = onWing ? null : Number((Edit.partOf(ship, on).offset || {}).x) || 0;
  if (wing) {
    const tip = c.kind === 'winglet', up = c.kind === 'fin', span = num('length', unit * (tip ? .14 : up ? .16 : .42)), chord = num('width', unit * (tip ? .16 : up ? .2 : .34)), end = clamp(num('taper', up || tip ? .45 : .35), 0, 3), sweep = num('sweep', chord * (up || tip ? .6 : .55)), rise = num('angle', tip ? 60 : up ? 70 : 0), joints = Math.round(clamp(num('joints', up || tip ? 1 : 3), 1, 6));
    const thick = num('height', Math.max(4, chord * .16)), w = { doubleside: true, length: [], width: [r1(chord)], angle: [], position: [0], texture: [], zone: [], bump: { position: 30, size: r1(thick) } };
    // the parts of the span get shorter outwards; the last one bends a little, as many wings of the game do
    const share = joints === 1 ? [1] : joints === 2 ? [.68, .32] : Array.from({ length: joints }, (_, i) => (i === 0 ? .2 : i === joints - 1 ? .2 : .6 / (joints - 2))); let done = 0;
    share.forEach((s, i) => { done += s; w.length.push(r1(span * s)); w.width.push(r1(chord * (1 + (end - 1) * done))); w.position.push(r1(sweep * done)); w.angle.push(r1(rise + (i === joints - 1 && joints > 1 ? num('bend', 0) : 0))); w.texture.push(joints === 1 ? 63 : i === 0 ? 4 : i === joints - 1 ? 63 : 11); w.zone.push(joints === 1 || i === joints - 1 ? 'accent' : i === 0 ? 'trim' : 'hull'); });
    let x, y, z;
    if (tip) { const far = S.P.filter(p => p[0] > S.hi[0] - .5), mean = a => far.reduce((t, p) => t + p[a], 0) / far.length; x = S.hi[0] - Math.min(2, thick / 3); y = mean(1); z = mean(2); }
    else {
      y = S.lo[1] + len * clamp(num('along', up ? .82 : .62), 0, 1);
      if (up && !['side', 'bottom'].includes(c.side)) { [x, z] = spot(S, on, num('x', mid || 0), y, mid); z = z[1] - Math.max(2, span * .08); }
      else if (c.side === 'top' || c.side === 'bottom') { [x, z] = spot(S, on, num('x', mid || 0), y, mid); z = c.side === 'top' ? z[1] - 2 : z[0] + 2; if (c.side === 'bottom' && up && c.angle === undefined) w.angle = w.angle.map(a => -a); }
      else { const q0 = pierce(S.T, 2, mid || 0, y); z = Number.isFinite(c.z) ? c.z : q0 ? (q0[0] + q0[1]) / 2 : (S.lo[2] + S.hi[2]) / 2; const s = meet(S.T, 0, y, z, true, q0 ? (q0[0] + q0[1]) / 2 : z); if (!s) throw new Error(where(S, on, 'z', z)); const q = s.hit; z = s.at; x = Math.max(mid || 0, q[1] - Math.max(3, (q[1] - (mid || 0)) * .35)); }
    }
    // the root begins with its middle at y: `position` of a wing is measured from the middle of its width
    w.offset = { x: r1(x), y: r1(y), z: r1(z) }; ship.wings = ship.wings || {}; const n = free(ship, 'wings', c.name || c.kind); ship.wings[n] = w; return 'wings.' + n;
  }
  const u = USUAL[c.kind], L = num('length', unit * u[0]), W = num('width', c.length && !c.width ? L * u[1] / u[0] : unit * u[1]), Hh = num('height', Number.isFinite(c.width) ? W * u[2] / u[1] : c.length ? L * u[2] / u[0] : unit * u[2]), sink = clamp(num('sink', SINK[c.kind]), 0, 1), b = body(SHAPES[c.kind], L, W, Hh, { ...c, box: c.box === undefined ? c.kind === 'intake' : c.box });
  const side = c.side || (onWing ? c.kind === 'cannon' || c.kind === 'engine' || c.kind === 'pod' ? 'bottom' : 'top' : c.kind === 'engine' ? 'rear' : c.kind === 'cannon' || c.kind === 'pod' || c.kind === 'intake' ? 'side' : 'top'); let x, y, z;
  const along = { cockpit: .36, spine: .62, intake: .5, cannon: .4, engine: .8, pod: .6, antenna: .1 }[c.kind]; y = S.lo[1] + len * clamp(num('along', onWing ? .5 : along), 0, 1);
  if (side === 'rear' || side === 'front') { const back = side === 'rear'; y = back ? S.hi[1] + L * (.5 - .55) : S.lo[1] - L * (.5 - .4); const at = back ? S.hi[1] - Math.min(L * .4, len * .15) : S.lo[1] + Math.min(L * .3, len * .15); [x, z] = spot(S, on, num('x', mid || 0), at, mid); z = Number.isFinite(c.z) ? c.z : (z[0] + z[1]) / 2; }
  else if (side === 'tip') { const far = S.P.filter(p => p[0] > S.hi[0] - .5), mean = a => far.reduce((t, p) => t + p[a], 0) / far.length; x = S.hi[0] + W * (.5 - sink) * .6; y = mean(1); z = mean(2); }
  else if (side === 'side') { const q0 = pierce(S.T, 2, mid || 0, y); z = Number.isFinite(c.z) ? c.z : q0 ? (q0[0] + q0[1]) / 2 : (S.lo[2] + S.hi[2]) / 2; const s = meet(S.T, 0, y, z, true, q0 ? (q0[0] + q0[1]) / 2 : z); if (!s) throw new Error(where(S, on, 'z', z)); const q = s.hit; z = s.at; x = q[1] + W * (.5 - sink); }
  else {
    x = num('x', onWing ? S.lo[0] >= 0 ? (S.lo[0] + S.hi[0]) / 2 : S.hi[0] * .5 : mid || 0);
    if (onWing) { const R = S.P.filter(p => p[0] > 0), at = S.T.map(t => pierceY(t, x)).filter(Boolean).flat(); if (!at.length || !R.length) throw new Error(where(S, on, 'x', x)); const a = Math.min(...at), e = Math.max(...at); y = a + (e - a) * clamp(num('along', .5), .02, .98); }
    [x, z] = spot(S, on, x, y, onWing ? x : mid); z = side === 'bottom' ? z[0] - Hh * (.5 - sink) : z[1] + Hh * (.5 - sink);
  }
  if (Number.isFinite(c.y)) y = c.y; if (c.kind === 'cannon' && Number.isFinite(c.forward)) y -= c.forward; b.offset = { x: r1(Math.abs(x) < 1 ? 0 : x), y: r1(y), z: r1(z) };
  if (c.kind === 'engine') b.propeller = c.flame !== false; if (c.kind === 'cannon') b.laser = { damage: [5, 7], rate: 3, type: 1, speed: [140, 170], number: 1, recoil: 0, error: 0, ...(c.laser || {}) };
  ship.bodies = ship.bodies || {}; const n = free(ship, 'bodies', c.name || c.kind); ship.bodies[n] = b; return 'bodies.' + n;
}
const spot = (S, on, x, y, mid) => { const s = meet(S.T, 2, x, y, false, mid || 0); if (!s) throw new Error(where(S, on, 'x', x)); return [s.at, pierce(S.T, 2, s.at, y) || s.hit]; };
// where the edges of a triangle cross x: the places along the ship
function pierceY(t, x) { const out = []; for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) out.push(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); } return out.length ? out : null; }
const where = (S, on, k, v) => `${on} has no surface at ${k} ${r1(v)}: it reaches x ${r1(S.lo[0])} to ${r1(S.hi[0])}, y ${r1(S.lo[1])} to ${r1(S.hi[1])}, z ${r1(S.lo[2])} to ${r1(S.hi[2])}.`;

// all of them or none -> { ship, made: [ids] }
function build(ship, list) {
  const out = JSON.parse(JSON.stringify(ship)), made = []; list.forEach((c, i) => { try { made.push(add(out, c)); } catch (e) { throw new Error(`Part ${i + 1} (${c.kind}): ${e.message} Nothing was changed.`); } }); return { ship: out, made };
}
module.exports = { build, KINDS, HULLS: Object.keys(HULLS), SIDES: ['top', 'bottom', 'side', 'rear', 'front', 'tip'], surface, pierce, biggest };
