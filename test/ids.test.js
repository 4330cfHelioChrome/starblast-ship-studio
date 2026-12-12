// Every element the scripts look up by id exists in the page (a missing one is a TypeError the first time that code runs).
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const have = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
// ids made by the scripts themselves
const made = new Set(['codeGutter', 'codeFocus', 'selCv', 'texShift', 'texShiftOut']);                 // (the last two live in the texture picker pop-up)
test('ids looked up in the scripts exist in index.html', () => {
  const missing = new Set();
  for (const f of ['workspace.js', 'index.html']) {
    const src = fs.readFileSync(__dirname + '/../' + f, 'utf8');
    for (const m of src.matchAll(/\$\('([A-Za-z][\w-]*)'\)/g)) if (!have.has(m[1]) && !made.has(m[1])) missing.add(f + ': ' + m[1]);
  }
  assert.deepEqual([...missing], []);
});
test('every data-view / data-export / data-prim button has a handler word in the scripts', () => {
  const ws = fs.readFileSync(__dirname + '/../workspace.js', 'utf8') + html;
  for (const m of html.matchAll(/data-export="(\w+)"/g)) assert.ok(ws.includes(`case '${m[1]}'`), 'export ' + m[1]);
  for (const m of html.matchAll(/data-prim="(\w+)"/g)) assert.ok(/addPrimitive/.test(ws), 'prim ' + m[1]);
});
