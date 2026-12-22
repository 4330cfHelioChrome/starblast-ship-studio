const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { table } = require('../build.js');

const keys = table('lang/keys.txt');
const places = s => [...new Set(s.match(/\{\d+\}/g) || [])];
const tags = s => (s.match(/<[^>]+>/g) || []).sort().join('');

test('every translation belongs to a key and keeps its tags, and uses only its placeholders', () => {
  for (const f of fs.readdirSync('lang').filter(f => /^[a-z]{2}\.txt$/.test(f))) {
    const d = table('lang/' + f);
    for (const [id, out] of d) {
      assert.ok(keys.has(id), `${f}: ${id} is not a key`);
      assert.strictEqual(tags(out).replace(/guide(-[a-z]{2})?\.html/, 'guide.html'), tags(keys.get(id)), `${f}: ${id} tags`);
      for (const p of places(out)) assert.ok(places(keys.get(id)).includes(p), `${f}: ${id} has ${p}`);
    }
    const missing = [...keys.keys()].filter(id => !d.has(id));
    assert.deepStrictEqual(missing, [], `${f}: untranslated ids`);
  }
});
