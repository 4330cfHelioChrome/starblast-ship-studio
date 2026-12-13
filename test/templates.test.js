const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const E = require('../ship-edit'), { build } = require('../model'), { TEMPLATES } = require('../templates');

const sandbox = { window: {}, self: {} }; sandbox.global = sandbox; vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'vendor', 'coffeescript.js'), 'utf8'), sandbox);
const CS = sandbox.CoffeeScript || sandbox.window.CoffeeScript || sandbox.self.CoffeeScript;

test('every starting ship compiles, builds a 3D model and passes the Check', () => {
  assert.ok(CS && TEMPLATES.length >= 4);
  for (const t of TEMPLATES) {
    const ship = vm.runInNewContext('(function(){' + CS.compile(t.code, { bare: true }) + '})()');
    assert.ok(ship && (ship.bodies || ship.wings), t.id);
    const m = build(ship); assert.ok(m.faces.length > 20, t.id + ' has a shape');
    const bad = E.validate(ship).filter(x => x.level === 'error'); assert.deepEqual(bad, [], t.id + ' has no errors');
    assert.ok(E.parts(ship).length >= 1);
  }
  assert.equal(new Set(TEMPLATES.map(t => t.id)).size, TEMPLATES.length, 'unique ids');
});
