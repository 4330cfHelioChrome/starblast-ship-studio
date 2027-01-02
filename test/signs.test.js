const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const S = require('../signs.js');
const SAME = { invasion: 'solo', battleroyale: 'deathmatch' }, MODES = ['team', 'survival', 'solo', 'rumble', 'ctf', 'dtm', 'src', 'sdc', 'deathmatch'];       // SAME: modes that share the words of another one

test('every mode has its own words, and C stays free because it opens the field', () => {
  assert.deepEqual(Object.keys(S.TALK).sort(), [...MODES, ...Object.keys(SAME)].sort()); for (const m in SAME) assert.equal(S.TALK[m], S.TALK[SAME[m]]);
  const all = MODES.map(m => JSON.stringify(Object.entries(S.TALK[m]).sort())); assert.equal(new Set(all).size, MODES.length);
  for (const m of MODES) {
    const keys = Object.keys(S.TALK[m]), words = Object.values(S.TALK[m]);
    assert.ok(keys.every(k => /^[ABD-Z]$/.test(k)), m); assert.equal(new Set(words).size, words.length, m);
    for (const w of ['Yes', 'No', 'Good game']) assert.ok(words.includes(w), m + ' ' + w);
  }
  assert.equal(S.TALK.ctf.I, 'Flag'); assert.equal(S.TALK.dtm.H, 'Mothership'); assert.equal(S.TALK.src.O, 'Overtake!'); assert.equal(S.TALK.survival.T, 'Team up');
});
test('a word is found by its key', () => {
  assert.equal(S.keyOf(S.TALK.team, 'Attack'), 'A'); assert.equal(S.keyOf(S.TALK.src, 'Attack'), '');
});
test('every word has a picture that exists', () => {
  const text = fs.readFileSync(path.join(__dirname, '../signs.js'), 'utf8'), from = text.indexOf('const SIGNS = '), signs = new Function(text.slice(from, text.indexOf('};', from) + 2) + ' return SIGNS;')();
  const art = text.slice(text.indexOf('const ART = '), text.indexOf('const STATS')); for (const m of MODES) for (const w of Object.values(S.TALK[m])) { assert.ok(signs[w], w); assert.match(art, new RegExp('\\b' + signs[w] + ':'), w); }
});
