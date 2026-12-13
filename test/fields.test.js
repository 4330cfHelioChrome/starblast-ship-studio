// What Properties shows must follow what the 3D view does: every move / scale / turn that changes a part's shape must change a value in its
// Properties (or Section) fields, and every number field of the shape must change the shape when edited.
const test = require('node:test');
const assert = require('node:assert');
const E = require('../ship-edit.js'), M = require('../model.js');

const base = () => ({ name: 't', scale: 1,
  bodies: {
    single: { section_segments: 8, offset: { x: 0, y: 0, z: 0 }, position: { x: [0, 0, 0], y: [-20, 0, 20], z: [0, 0, 0] }, width: [10, 20, 10], height: [8, 16, 8], texture: [4] },
    mir: { section_segments: 8, offset: { x: 30, y: 0, z: 0 }, position: { x: [0, 0, 0], y: [-20, 0, 20], z: [0, 0, 0] }, width: [10, 20, 10], height: [8, 16, 8], texture: [4] },
    ang: { section_segments: 8, angle: 30, offset: { x: 0, y: 5, z: 0 }, position: { x: [0, 5, 0], y: [-20, 0, 20], z: [0, 0, 0] }, width: [10, 20, 10], height: [8, 16, 8], texture: [4] },
  },
  wings: { w: { length: [40], width: [60, 30], angle: [-10], position: [0, 20], doubleside: true, offset: { x: 20, y: 0, z: 0 }, bump: { position: 0, size: 10 }, texture: [63] } },
  tori: { t: { segments: 16, section_segments: 8, radius: 30, width: [6], height: [6], position: { x: [0], y: [0] }, offset: { x: 10, y: 0, z: 0 }, texture: [4] } } });
const ids = ['bodies.single', 'bodies.mir', 'bodies.ang', 'wings.w', 'tori.t'];
const kindOf = id => ({ bodies: 'body', wings: 'wing', tori: 'torus' }[id.split('.')[0]]);
const fields = (s, id) => { const p = E.partOf(s, id), k = kindOf(id), o = {}; for (const sec of E.FIELDS[k]) for (const f of (sec.f || [])) o[f.k] = JSON.stringify(E.fieldValue(p, k, f.k)); return JSON.stringify(o); };
const shape = (s, id) => { const m = M.build(s), v = new Set(); for (const f of m.faces) if (f.key === id) f.i.forEach(i => v.add(i)); return [...v].map(i => m.vertices[i].map(x => x.toFixed(3)).join(',')).join(';'); };

test('a move, turn or scale that changes the shape also changes a Properties field', () => {
  const ops = {
    'move L': (s, id) => E.move(s, id, [0.1, 0, 0]), 'move F (sideways)': (s, id) => E.move(s, id, [0, 0.1, 0]), 'move A': (s, id) => E.move(s, id, [0, 0, 0.1]),
    'turn': (s, id) => E.rotate(s, id, 15),
    'scale x': (s, id) => E.scaleBy(s, id, { x: 1.3 }), 'scale y': (s, id) => E.scaleBy(s, id, { y: 1.3 }), 'scale z': (s, id) => E.scaleBy(s, id, { z: 1.3 }),
  };
  for (const id of ids) for (const [name, op] of Object.entries(ops)) {
    const s = base(), g0 = shape(s, id), f0 = fields(s, id); op(s, id);
    if (shape(s, id) !== g0) assert.notEqual(fields(s, id), f0, `${id}: "${name}" changed the shape but no Properties field`);
  }
});
test('a move or scale of one section that changes the shape also changes a Section field', () => {
  const sec = (s, id) => { const p = E.partOf(s, id); return JSON.stringify(E.sectionFields(s, id, 1).map(([k]) => E.getAt(p, k, 1))); };
  const ops = { 'move L': (s, id) => E.moveSection(s, id, 1, [0.1, 0, 0], 1), 'move F': (s, id) => E.moveSection(s, id, 1, [0, 0.1, 0], 1), 'move A': (s, id) => E.moveSection(s, id, 1, [0, 0, 0.1], 1),
    'scale x': (s, id) => E.scaleSection(s, id, 1, { x: 1.3 }), 'scale y': (s, id) => E.scaleSection(s, id, 1, { y: 1.3 }), 'scale z': (s, id) => E.scaleSection(s, id, 1, { z: 1.3 }) };
  for (const id of ids) for (const [name, op] of Object.entries(ops)) {
    const s = base(), g0 = shape(s, id), v0 = sec(s, id); op(s, id);
    if (shape(s, id) !== g0) assert.notEqual(sec(s, id), v0, `${id}: section "${name}" changed the shape but no Section field`);
  }
});
test('editing a number field of a part changes its shape (cannon fields only change the shots)', () => {
  const quiet = new Set(['bump.position']);                                        // (the bump of a wing keeps the outline; the others are about the shots)
  for (const id of ids) {
    const k = kindOf(id);
    for (const sec of E.FIELDS[k]) for (const f of (sec.f || [])) {
      if (f.t !== 'num' || f.k.startsWith('laser.') || quiet.has(f.k)) continue;
      const s = base(), p = E.partOf(s, id), g0 = shape(s, id), cur = E.fieldValue(p, k, f.k);
      if (typeof cur !== 'number' && cur !== undefined) continue;
      E.setField(p, k, f.k, (Number(cur) || 0) + 7);
      assert.notEqual(shape(s, id), g0, `${id}: field ${f.k} (${f.l}) has no effect on the shape`);
    }
  }
});
