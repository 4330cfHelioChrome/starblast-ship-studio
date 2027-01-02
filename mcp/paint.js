// The looks of a ship for the MCP server: texture, livery, colour, glow and zone of whole parts or single segments, chosen by part, zone or texture.
const Edit = require('../ship-edit.js'), Model = require('../model.js'), Livery = require('../livery.js'), Tex = require('../textures.js');
const TEXTURES = [...Array.from({ length: 19 }, (_, i) => i), 62, 63, 111], LIVERIES = Livery.NUMBERS, ACCENT = [3, 4, 18, 19, 23];
const seg = (p, k, i) => (k === 'texture' ? Math.floor(Number(Model.texAt(p.texture, i)) || 0) : Edit.lookOf(p, k, i));
const set = (p, k, L, v, n) => {
  if (k !== 'texture') return Edit.setLook(p, k, L, v, n);
  const a = Array.from({ length: n }, (_, i) => (L.includes(i) ? v : seg(p, 'texture', i))); p.texture = a.every(x => x === a[0]) ? a[0] : a;
};
const long = p => { const y = [].concat(p.position && p.position.y || 0).map(Number).filter(Number.isFinite); return y.length ? Math.max(...y) - Math.min(...y) : 0; };
// what a segment most likely is, from its part and its texture
function guess(ship, q, p, i, n) {
  const t = seg(p, 'texture', i), lv = seg(p, 'livery', i);
  if (t === 9 || lv === 15) return 'glass'; if (t === 17 || lv === 12 || p.propeller && i === n - 1) return 'nozzle'; if (p.laser && long(p) < .75 * Math.max(...Object.values(ship.bodies || {}).map(long))) return 'gun';
  if (t === 63 || ACCENT.includes(lv)) return 'accent'; if (q.group === 'tori' || [3, 4, 15].includes(t)) return 'metal'; return q.group === 'wings' && i === 0 && n > 1 ? 'trim' : 'hull';
}
function zones(ship) {
  let made = 0; for (const q of Edit.parts(ship)) { const p = Edit.partOf(ship, q.id), n = Edit.segments(ship, q.id); for (let i = 0; i < n; i++) if (!Model.ZONES.includes(seg(p, 'zone', i))) { Edit.setLook(p, 'zone', [i], guess(ship, q, p, i, n), n); made++; } } return made;
}
const LOOKS = ['texture', 'livery', 'color', 'glow', 'zone'];
function valid(k, v) {
  if (v === null) { if (k === 'texture') throw new Error('texture needs a number.'); return; }
  if (k === 'texture' && !TEXTURES.includes(v)) throw new Error(`There is no texture ${v}. Textures: 0 to 18, 62, 63, 111.`);
  if (k === 'livery' && v !== -1 && !LIVERIES.includes(v)) throw new Error(`There is no livery ${v}. Liveries: 0 to 23 and 36 to 57 (null takes it away).`);
  if ((k === 'color' || k === 'glow') && !Model.rgb(v)) throw new Error(`${k} "${v}" is not a color: write it like "#ff8800".`);
}
// strokes: [{ parts, segments, on_zone, on_texture, texture, livery, color, glow, zone }], one after the other on a copy; all or none. -> { ship, painted: segments per stroke, zones }
function paint(ship, strokes, guessZones) {
  const out = JSON.parse(JSON.stringify(ship)), zoned = guessZones ? zones(out) : 0, ids = Edit.parts(out).map(p => p.id), painted = [];
  strokes.forEach((c, j) => {
    try {
      const looks = LOOKS.filter(k => c[k] !== undefined); if (!looks.length) throw new Error(`Nothing to paint: give ${LOOKS.join(', ')}.`); for (const k of looks) valid(k, c[k]);
      const want = c.parts && c.parts.length ? [...new Set(c.parts.flatMap(w => { const L = ids.filter(id => id === w || id.split('.')[0] === w || id.split('.')[1] === w); if (!L.length) throw new Error(`There is no part "${w}". Parts: ${ids.join(', ')}`); return L; }))] : ids; let hits = 0;
      for (const id of want) {
        const p = Edit.partOf(out, id), n = Edit.segments(out, id), L = [];
        for (let i = 0; i < n; i++) if ((!c.segments || c.segments.some(s => (s < 0 ? n + s : s) === i)) && (!c.on_zone || seg(p, 'zone', i) === c.on_zone) && (!c.on_texture || c.on_texture.includes(seg(p, 'texture', i)))) L.push(i);
        if (L.length) { hits += L.length; for (const k of looks) set(p, k, L, c[k], n); }
      }
      if (!hits && !(c.on_zone && !c.parts && Edit.parts(out).some(q => Edit.partOf(out, q.id).zone !== undefined))) throw new Error(`No segment fits${c.on_zone ? ` (on_zone "${c.on_zone}": give the parts a zone first, or use guess_zones)` : ''}.`); painted.push(hits);
    } catch (e) { throw new Error(`Stroke ${j + 1}: ${e.message} Nothing was changed.`); }
  });
  return { ship: out, painted, zones: zoned };
}
// what of these looks a ship uses, in one line for the AI
function summary(ship) {
  const Q = Edit.parts(ship), n = Q.length, has = k => Q.filter(q => { const p = Edit.partOf(ship, q.id), m = Edit.segments(ship, q.id); for (let i = 0; i < m; i++) { const v = Edit.lookOf(p, k, i); if (v !== null && v !== undefined && v !== -1) return true; } return false; }).length, H = { zone: has('zone'), livery: has('livery'), color: has('color'), glow: has('glow') };
  const line = `of ${n} parts: ${Object.entries(H).map(([k, v]) => `${v} with ${k}`).join(', ')}`; return line + (n >= 4 && (!H.zone || !H.livery && !H.color) ? '. Plain so far: when the shape is right, use paint_ship (zones, liveries, colors, glow)' : '');
}
module.exports = { paint, zones, summary, LOOKS, TEXTURES, LIVERIES, ZONES: Model.ZONES };
