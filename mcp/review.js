// A critic for the MCP server: what a person would see at once and an AI does not (parts that float, parts inside others, blocked cannons and engines, a plain or odd shape), and how the ship
// stands beside the vanilla ships of its tier. Distances are in the units of the code.
const Edit = require('../ship-edit.js'), Model = require('../model.js'), Pic = require('./picture.js'), { pierce, biggest } = require('./build-parts.js');
const r1 = v => Math.round(v * 10) / 10, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// counted in the 34 vanilla ships (January 2027): lowest and highest length and width in the game, and number of parts, for every tier
const USUAL = { 1: [2.9, 2.9, 3.3, 3.3, 4, 4], 2: [4.3, 4.9, 5.2, 5.3, 5, 7], 3: [3, 6.8, 4, 5.1, 4, 7], 4: [4.5, 6.7, 4.2, 8.4, 5, 9], 5: [6, 7.9, 4.2, 8.2, 5, 10], 6: [6.2, 11.1, 4.1, 11, 5, 8], 7: [12.5, 15.2, 9.8, 14.3, 9, 11] };

/* ----- distance between parts ----- */
function near(p, [a, b, c]) {                                    // the distance of a point from a triangle (Ericson, Real-Time Collision Detection)
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap), to = q => Math.hypot(...sub(p, q)), on = (o, d, t) => to([o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t]); if (d1 <= 0 && d2 <= 0) return to(a);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return to(b); const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return on(a, ab, d1 / (d1 - d3 || 1));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return to(c); const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return on(a, ac, d2 / (d2 - d6 || 1));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return on(b, sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6 || 1));
  const k = 1 / (va + vb + vc || 1), v = vb * k, w = vc * k; return to([a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]);
}
const TOUCH = 3.5;                                              // a smaller gap cannot be seen (a few vanilla ships have one)
// the parts as triangles in code units; a part that is on both sides counts with its right half (the other is the same), and with both where it reaches the middle
function pieces(ship, m) {
  const k = 100 / (Number(ship.scale) || 1), by = new Map(); for (const f of m.faces) { const t = f.i.map(i => { const v = m.vertices[i]; return [v[1] * k, v[0] * k, v[2] * k]; }); if (!by.has(f.key)) by.set(f.key, []); by.get(f.key).push(t); }
  return [...by].map(([id, T]) => {
    const half = Math.min(...T.flat().map(p => p[0])) < -1e-6 && id.startsWith('wings.') || (Number((Edit.partOf(ship, id).offset || {}).x) || 0) !== 0 && id.startsWith('bodies.') ? T.filter(t => t[0][0] + t[1][0] + t[2][0] >= 0) : T, S = half.length ? half : T, pts = [];
    for (const t of S) for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3], n = Math.min(8, Math.ceil(Math.hypot(...sub(b, a)) / 5)); for (let i = 0; i < n; i++) pts.push([0, 1, 2].map(x => a[x] + (b[x] - a[x]) * i / n)); }
    const few = pts.length > 400 ? pts.filter((p, i) => i % Math.ceil(pts.length / 400) === 0) : pts, lo = [0, 1, 2].map(a => Math.min(...pts.map(p => p[a]))), hi = [0, 1, 2].map(a => Math.max(...pts.map(p => p[a]))); return { id, T, S, pts: few, lo, hi };
  });
}
const boxes = (a, b) => Math.hypot(...[0, 1, 2].map(i => Math.max(0, a.lo[i] - b.hi[i], b.lo[i] - a.hi[i])));
function gap(a, b) {
  let d = boxes(a, b); const both = [[a, b], [b, a]]; if (d > 40) return d; d = Infinity;
  for (const [p, q] of both) for (let i = 0; i < p.pts.length; i++) { const v = p.pts[i]; if (i % 9 === 0) { const h = pierce(q.T, 2, v[0], v[1]); if (h && v[2] > h[0] && v[2] < h[1]) return 0; } for (const t of q.S) { const e = near(v, t); if (e < d) { d = e; if (d < TOUCH) return d; } } } return d;
}
// the parts that hang together with the largest body; the others with their distance from it
function loose(P, main) {
  const left = new Set(P.filter(p => p.id !== main)), go = P.filter(p => p.id === main), out = [], D = new Map(); while (go.length) { const a = go.pop(); for (const b of [...left]) { const d = gap(a, b); if (d < TOUCH) { left.delete(b); go.push(b); } else if (!D.has(b) || D.get(b).d > d) D.set(b, { d, to: a.id }); } }
  for (const b of left) out.push({ id: b.id, ...D.get(b) }); return out;
}

/* ----- the quick part, told after every change ----- */
function faults(ship, m = Model.build(ship)) {
  const out = []; if (!m.bounds) return out; const main = biggest(ship), P = pieces(ship, m); if (P.length < 2 || P.length > 120) return out; const k = 100 / (Number(ship.scale) || 1);
  if (main) for (const q of loose(P, main)) out.push(`${q.id} floats: ${r1(q.d)} units from ${q.to}. Move it there or make it larger.`);
  const seen = new Map(), alone = new Map(); for (const v of Pic.VIEWS) { const s = Pic.sight(m, v, 120); for (const [id, n] of s.alone) { alone.set(id, (alone.get(id) || 0) + n); seen.set(id, (seen.get(id) || 0) + (s.seen.get(id) || 0)); } }
  for (const p of P) { const a = alone.get(p.id) || 0, share = a ? seen.get(p.id) / a : 1; if (a > 8 && share < .12) out.push(`${p.id} is ${share ? 'almost ' : ''}entirely inside other parts (${Math.round(100 * share)} % of it can be seen). Move it out, make it larger or remove it.`); }
  const ahead = (x, z, y, dir, id) => { const d = []; for (const p of P) if (p.id !== id) { const h = cross(p.T, x, z); for (const v of h) if (dir < 0 ? v < y - 1 : v > y + 1) d.push([Math.abs(v - y), p.id]); } return d.sort((a, b) => a[0] - b[0])[0]; };
  for (const g of m.guns) { if (!g.key || g.p[1] < -1e-6) continue; const straight = Math.abs(g.d[0]) > .99; if (!straight) continue; const h = ahead(g.p[1] * k, g.p[2] * k, g.p[0] * k, -1, g.key); if (h) out.push(`The cannon of ${g.key} shoots through ${h[1]}, ${r1(h[0])} units ahead of its muzzle. Move it forward or aside.`); }
  for (const [n, b] of Object.entries(ship.bodies || {})) if (b && b.propeller) { const p = P.find(q => q.id === 'bodies.' + n); if (!p) continue; const h = ahead((p.id === main ? p.lo[0] + p.hi[0] : p.S.flat().reduce((t, v) => t + v[0], 0) / p.S.length / 3 * 2) / 2, (p.lo[2] + p.hi[2]) / 2, p.hi[1], 1, p.id); if (h && h[0] < 25) out.push(`The flame of bodies.${n} blows into ${h[1]}, ${r1(h[0])} units behind it.`); }
  return [...new Set(out)];
}
// all places where a line along the ship through (x, z) meets these triangles
function cross(T, x, z) { const out = []; for (const t of T) { const [A, B, C] = t, d = (B[0] - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (B[2] - A[2]); if (Math.abs(d) < 1e-9) continue; const u = ((x - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (z - A[2])) / d, v = ((B[0] - A[0]) * (z - A[2]) - (x - A[0]) * (B[2] - A[2])) / d; if (u > 0 && v > 0 && u + v < 1) out.push(A[1] + u * (B[1] - A[1]) + v * (C[1] - A[1])); } return out; }

/* ----- the whole review ----- */
function review(ship) {
  const m = Model.build(ship); if (!m.bounds) throw new Error('The ship has nothing to look at yet (see check_ship).');
  const fix = faults(ship, m), improve = [], good = [], lists = v => [].concat(v === undefined || v === null ? 0 : v).map(Number), span = a => Math.max(...a) - Math.min(...a), level = Math.min(7, Math.max(1, Math.round(Number(ship.level)) || 1)), U = USUAL[level], parts = Edit.parts(ship), b = m.bounds, size = [0, 1, 2].map(i => (b.hi[i] - b.lo[i]) * m.unit), main = biggest(ship);
  if (!fix.length) good.push('Every part hangs on the ship and can be seen; cannons and engines are free.');
  const far = (v, lo, hi) => (v < lo * .75 ? 'smaller' : v > hi * 1.3 ? 'larger' : ''), L = far(size[0], U[0], U[1]), W = far(size[1], U[2], U[3]);
  if (L || W) { const want = (U[0] + U[1] + U[2] + U[3]) / 2 / (size[0] + size[1]); improve.push(`Size in the game: ${r1(size[0])} long, ${r1(size[1])} wide. Vanilla ships of tier ${level} are ${U[0]} to ${U[1]} long and ${U[2]} to ${U[3]} wide. "size": ${Math.round(100 * want * (Number(ship.size) || 1)) / 100} would fit.`); } else good.push('Its size fits the tier.');
  if (parts.length < U[4]) improve.push(`Only ${parts.length} parts; vanilla ships of tier ${level} have ${U[4]} to ${U[5]}, each of many sections. Missing could be: ${[['cockpit', !/cockpit|canopy/i.test(parts.map(p => p.key).join())], ['engines', !parts.some(p => p.propeller)], ['wings', !parts.some(p => p.group === 'wings')], ['fins, intakes or a spine (add_parts)', true]].filter(x => x[1]).map(x => x[0]).join(', ')}.`); else good.push(`${parts.length} parts: usual for the tier or more.`);
  if (main && !parts.some(p => p.propeller)) improve.push('No engine flame: give the engines "propeller": true.');
  const B = Object.entries(ship.bodies || {}).filter(([, p]) => p && p.position && Array.isArray(p.position.y)), plain = [], one = [];
  for (const [n, p] of B) { const w = lists(p.width), h = lists(p.height), long = span(lists(p.position.y)); if (long < .15 * size[0] / m.unit * 100) continue; if (p.position.y.length < 5) plain.push(n); if (new Set(lists(p.texture)).size < 2 && lists(p.livery).length < 2 && ![9, 15].includes(lists(p.texture)[0])) one.push(n); }
  if (plain.length) improve.push(`Few sections (under 5) in ${plain.join(', ')}: game ships have 5 to 10 per body. Add steps (two sections close together), a narrower middle or a hollow end.`);
  if (one.length) improve.push(`One texture all along in ${one.join(', ')}: give every strip its own, 3 to 5 different ones per body.`);
  if (main) { const p = Edit.partOf(ship, main), w = lists(p.width), h = lists(p.height), y = lists(p.position && p.position.y), z = lists(p.position && p.position.z); if (w.length > 2 && w.every((v, i) => Math.abs(v - (h.length > 1 ? h[i] : h[0])) < .05 * Math.max(...w)) && span(z) < 1) improve.push(`${main} is a round tube: make it wider than high (1.2 to 1.5 times is usual), and let the nose droop or the back rise (position.z).`); if (y.length > 2 && !y.some((v, i) => i && v <= y[i - 1])) improve.push(`${main} has no hollow end: let the last sections go back inside (y 60, 52, 52 with width 14, 11, 0 and texture 17) for a real exhaust. A third of the game's bodies do.`); }
  const T = Pic.sight(m, 'top', 200), tint = f => { const lk = f.look || {}; return !lk.paint && (lk.livery !== undefined && lk.livery !== null ? [3, 4, 18, 19, 23].includes(lk.livery) || lk.livery >= 40 && .35 : [63].includes(Math.floor(Number(f.tex))) || [10, 11, 17, 18].includes(Math.floor(Number(f.tex))) && .15); }, own = T.faces.reduce((t, f) => t + Number(tint(f) || 0), 0) / (T.all || 1);
  if (own < .08) improve.push(`Only ${Math.round(100 * own)} % of the top is in the ship color: players tell friend from foe by it. Put texture 63 or livery 3 on wing tips and a band of the hull (10 to 35 % is good).`); else if (own > .7) improve.push(`${Math.round(100 * own)} % of the top is in the ship color: that looks flat. Mix in hull plates and dark metal.`); else good.push(`About ${Math.round(100 * own)} % of the top is in the ship color.`);
  const dark = T.faces.filter(f => !(f.look && f.look.livery != null) && [4, 5, 15].includes(Math.floor(Number(f.tex)))).length / (T.all || 1); if (dark > .55) improve.push('Most of the top is nearly black: it cannot be told from the background. Use 1, 2, 3 or white plates for the main surfaces.');
  return { fix: fix.length ? fix : 'nothing', improve: improve.length ? improve : 'nothing that can be measured: trust the picture', good, size_in_game: { length: r1(size[0]), width: r1(size[1]), height: r1(size[2]) } };
}

/* ----- stats ----- */
// what a role wants: the place among the vanilla ships of the tier, 0 = lowest, 1 = highest
const ROLES = {
  fighter: { shield: .5, shieldRegen: .5, energy: .5, energyRegen: .5, mass: .4, speed: .6, turning: .65, acceleration: .6, dps: .5 }, speedster: { shield: .15, shieldRegen: .4, energy: .4, energyRegen: .45, mass: .1, speed: .95, turning: .6, acceleration: .9, dps: .4 },
  tank: { shield: .95, shieldRegen: .85, energy: .35, energyRegen: .4, mass: .9, speed: .2, turning: .35, acceleration: .4, dps: .3 }, gunship: { shield: .45, shieldRegen: .35, energy: .9, energyRegen: .9, mass: .65, speed: .25, turning: .25, acceleration: .35, dps: .9 },
  sniper: { shield: .2, shieldRegen: .3, energy: .85, energyRegen: .5, mass: .35, speed: .45, turning: .3, acceleration: .45, dps: .6 }, miner: { shield: .55, shieldRegen: .6, energy: .6, energyRegen: .85, mass: .6, speed: .4, turning: .6, acceleration: .5, dps: .65 },
};
const PATHS = { shield: 'shield.capacity', shieldRegen: 'shield.reload', energy: 'generator.capacity', energyRegen: 'generator.reload', speed: 'ship.speed', turning: 'ship.rotation', acceleration: 'ship.acceleration' };
// S: the ships of the tier from the Ship Index ({ stats: { shield: [75, 100], ... }, weapon: { dps: [20, 24] } }). -> { ship, stats, cannons }
function tune(ship, S, role, tier) {
  const R = ROLES[role], out = JSON.parse(JSON.stringify(ship)), at = (V, p) => { const a = V.filter(Number.isFinite).sort((x, y) => x - y), i = p * (a.length - 1), k = Math.floor(i); return a.length ? a[k] + (a[Math.min(k + 1, a.length - 1)] - a[k]) * (i - k) : null; }, nice = v => (v >= 50 ? 5 * Math.round(v / 5) : v >= 10 ? Math.round(v) : Math.round(2 * v) / 2);
  const pair = (get, p) => { const P = [0, 1].map(i => at(S.map(get).filter(Boolean).map(v => v[i]), p)); return P.includes(null) ? null : [nice(P[0]), nice(Math.max(P[0], P[1]))]; };
  out.level = tier; out.specs = out.specs || {}; const told = {}; for (const [k, path] of Object.entries(PATHS)) { const v = pair(s => s.stats && s.stats[k], R[k]); if (!v) continue; const [g, n] = path.split('.'); out.specs[g] = { ...out.specs[g], [n]: v }; told[path] = v; }
  const mass = pair(s => s.stats && s.stats.mass, R.mass); if (mass) { out.specs.ship = { ...out.specs.ship, mass: mass[0] }; told['ship.mass'] = mass[0]; }
  const want = pair(s => s.weapon && s.weapon.dps, R.dps), guns = Model.build(out).guns, now = [0, 1].map(i => guns.reduce((t, g) => t + (g.damage[i] === undefined ? g.damage[0] : g.damage[i]) * (g.number || 1) * g.rate, 0));
  if (want && guns.length && now[0] > 0 && now[1] > 0) { const L = [...Object.values(out.bodies || {}).filter(b => b && b.laser).map(b => b.laser), ...(Array.isArray(out.lasers) && !Object.values(out.bodies || {}).some(b => b && b.laser) ? out.lasers : [])]; for (const l of L) { const d = [].concat(l.damage), two = [d[0], d[1] === undefined ? d[0] : d[1]]; l.damage = two.map((v, i) => Math.max(1, Math.round(2 * v * want[i] / now[i]) / 2)); } told.cannons_damage_per_second = want; }
  return { ship: out, stats: told };
}
// The same damage per second is worth more in few heavy shots than in many light ones, and a small ship is hard to hit, so usual figures alone often make a ship much too strong. This looks for the factor
// of the damage with which it wins half of its duels against ships of its tier. won(ship): the share it wins (0 to 1). -> { ship, factor, won }
function level(ship, won) {
  const scaled = k => { const out = JSON.parse(JSON.stringify(ship)), L = [...Object.values(out.bodies || {}), ...Object.values(out.wings || {})].filter(b => b && b.laser).map(b => b.laser).concat(Array.isArray(out.lasers) ? out.lasers : []); for (const l of L) { const fit = v => (v * k >= 8 ? Math.round(v * k) : Math.max(.5, Math.round(5 * v * k) / 5)); l.damage = Array.isArray(l.damage) ? l.damage.map(fit) : fit(l.damage); } return out; };
  let best = { ship, factor: 1, won: won(ship) }, lo = .2, hi = 2.5; if (Math.abs(best.won - .5) <= .07) return best; if (best.won > .5) hi = 1; else lo = 1;
  for (let i = 0; i < 6; i++) { const k = Math.sqrt(lo * hi), s = scaled(k), w = won(s); if (Math.abs(w - .5) < Math.abs(best.won - .5)) best = { ship: s, factor: k, won: w }; if (Math.abs(w - .5) <= .05) break; if (w > .5) hi = k; else lo = k; } return best;
}
module.exports = { faults, review, tune, level, ROLES: Object.keys(ROLES), USUAL };
