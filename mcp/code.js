// Ship code in and out of the MCP server. The code of a ship may come from anywhere, so it is never run: CoffeeScript and JavaScript are parsed, and only plain data
// (values, lists, objects, variables, arithmetic, Math and arrayMult) is worked out by the small reader below. Anything else is refused with a message.
const path = require('path');
const root = path.join(__dirname, '..');
const Parse = require('../parse.js'), Edit = require('../ship-edit.js');
let tools = null;                                              // the CoffeeScript tools are large: loaded when they are first needed
const kit = () => tools || (tools = { coffee: require(path.join(root, 'vendor/coffeescript.js')).CoffeeScript, js: require(path.join(root, 'vendor/js2coffee.js')), JSON5: require(path.join(root, 'vendor/json5.min.js')) });

const BAD = new Set(['__proto__', 'prototype', 'constructor']);
const MATH = new Set(['PI', 'E', 'SQRT2', 'SQRT1_2', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'abs', 'sqrt', 'pow', 'min', 'max', 'round', 'floor', 'ceil', 'hypot', 'exp', 'log', 'sign']);
const OPS = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b };
const no = (n, what) => { throw new Error(`${what}${n && n.loc ? ` (near line ${n.loc.start.line} of the code as JavaScript)` : ''} is not plain data. The ship code is read, not run: use values, lists, objects, variables, arithmetic, Math and arrayMult, or send the ship as JSON.`); };

// Reads the program js and returns the ship it gives: what it returns, else its variable `model`
function evaluate(js) {
  const vars = Object.create(null), fn = kit().js.parseJS('(function () {\n' + js + '\n})').body[0].expression;
  let given;
  const own = (o, k, n) => { if (BAD.has(String(k)) || o === null || typeof o !== 'object' || !Object.prototype.hasOwnProperty.call(o, k)) no(n, `"${k}"`); return o[k]; };
  const key = m => (m.computed ? value(m.property) : m.property.name);
  const math = n => n.type === 'MemberExpression' && !n.computed && n.object.type === 'Identifier' && n.object.name === 'Math' && !('Math' in vars) && MATH.has(n.property.name) ? Math[n.property.name] : undefined;
  function put(to, v) {
    if (to.type === 'Identifier') vars[to.name] = v;
    else if (to.type === 'MemberExpression') { const o = value(to.object), k = key(to); if (!o || typeof o !== 'object' || BAD.has(String(k)) || Array.isArray(o) && !(Number.isInteger(k) && k >= 0 && k < 1e4)) no(to, 'This assignment'); o[k] = v; }
    else no(to, 'This assignment');
    return v;
  }
  function value(n) {
    switch (n.type) {
      case 'Literal': if (n.regex || n.value instanceof RegExp) no(n, 'A regular expression'); return n.value;
      case 'ArrayExpression': return n.elements.map(e => (e ? value(e) : null));
      case 'ObjectExpression': { const o = {}; for (const p of n.properties) { const k = p.key.type === 'Identifier' ? p.key.name : p.key.value; if (p.kind !== 'init' || BAD.has(String(k))) no(p, `"${k}"`); o[k] = value(p.value); } return o; }
      case 'Identifier': if (n.name === 'undefined') return undefined; if (n.name in vars) return vars[n.name]; return no(n, `"${n.name}"`);
      case 'UnaryExpression': { const v = value(n.argument); return n.operator === '-' ? -v : n.operator === '+' ? +v : n.operator === '!' ? !v : n.operator === 'void' ? undefined : no(n, n.operator); }
      case 'BinaryExpression': { const f = OPS[n.operator] || no(n, n.operator), a = value(n.left), b = value(n.right); if (![a, b].every(x => typeof x === 'number' || typeof x === 'string' && x.length < 1e4)) no(n, `"${n.operator}" with this`); return f(a, b); }
      case 'AssignmentExpression': return put(n.left, n.operator === '=' ? value(n.right) : (OPS[n.operator.slice(0, -1)] || (() => no(n, n.operator)))(value(n.left), value(n.right)));
      case 'SequenceExpression': return n.expressions.map(value).pop();
      case 'MemberExpression': { const m = math(n); if (typeof m === 'number') return m; return own(value(n.object), key(n), n); }
      case 'CallExpression': {
        const m = math(n.callee), a = n.arguments.map(value); if (typeof m === 'function') return m(...a.map(Number));
        if (n.callee.type === 'Identifier' && n.callee.name === 'arrayMult' && Array.isArray(a[0])) return a[0].map(x => x * a[1]);
        return no(n, 'This function call');
      }
      default: return no(n, n.type.replace(/([a-z])([A-Z])/g, '$1 $2'));
    }
  }
  for (const s of fn.body.body) {
    if (s.type === 'VariableDeclaration') { for (const d of s.declarations) vars[d.id.name] = d.init ? value(d.init) : undefined; }
    else if (s.type === 'ExpressionStatement') value(s.expression);
    else if (s.type === 'ReturnStatement') { given = s.argument ? value(s.argument) : undefined; break; }
    else if (s.type !== 'EmptyStatement') no(s, s.type.replace(/([a-z])([A-Z])/g, '$1 $2'));
  }
  return given === undefined ? vars.model : given;
}

// A ship must stay small enough to be worked with: lists of a sane length, no absurd number of sides. Returns the ship as clean JSON data without the compiled form.
const PARTS = 400, SIDES = 200, LONG = 400;
function tidy(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('The code gives no ship: a ship is an object with name, size, specs, bodies and wings.');
  const guns = Parse.viewLasers(o), ship = JSON.parse(JSON.stringify(o)); delete ship.typespec; if (guns) ship.lasers = guns;
  let n = 0;
  for (const g of ['bodies', 'wings', 'tori']) {
    if (ship[g] === undefined || ship[g] === null) { delete ship[g]; continue; }
    if (typeof ship[g] !== 'object' || Array.isArray(ship[g])) throw new Error(`"${g}" must be an object: { name: { ... } }.`);
    for (const [k, p] of Object.entries(ship[g])) {
      if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error(`${g}.${k} must be an object.`);
      if (/[.\s]/.test(k)) throw new Error(`The name of a part must not hold a dot or a space: "${k}".`);
      if (++n > PARTS) throw new Error(`More than ${PARTS} parts.`);
      for (const s of ['section_segments', 'segments']) { const v = p[s]; if ((Array.isArray(v) ? v.length : Number(v) || 0) > SIDES) throw new Error(`${g}.${k}: ${s} is more than ${SIDES}.`); if (typeof v === 'number' && !Number.isInteger(v)) throw new Error(`${g}.${k}: ${s} must be a whole number.`); }
      for (const v of [p.width, p.height, p.length, p.position, ...Object.values(p.position && !Array.isArray(p.position) ? p.position : {})]) if (Array.isArray(v) && v.length > LONG) throw new Error(`${g}.${k}: a list is longer than ${LONG}.`);
    }
  }
  if (!n) throw new Error('The ship has no bodies and no wings.');
  return ship;
}

// Text -> ship: a JSON object, ship editor code (CoffeeScript or JavaScript) or a modding script with ships in it (pick: the name of one)
const LARGEST = 2e6;
function read(text, pick) {
  if (text && typeof text === 'object') return tidy(text);
  text = String(text == null ? '' : text); if (text.length > LARGEST) throw new Error('The code is too long.');
  const d = Parse.detectCode(text);
  if (d.kind === 'empty') throw new Error('The code is empty.');
  if (d.kind === 'json' || d.kind === 'mod') {
    const s = pick ? d.ships.find(x => x.name.toLowerCase() === String(pick).toLowerCase()) : d.ships[0];
    if (!s) throw new Error('This script holds: ' + d.ships.map(x => x.name).join(', ')); return tidy(s.ship);
  }
  if (d.kind === 'mod-noships') throw new Error('This looks like a modding script, but no ship codes were found in it.');
  if (text.trim()[0] === '{') { try { JSON.parse(text); } catch (e) { throw new Error('This is not valid JSON: ' + e.message); } }
  if (d.kind !== 'editor') throw new Error('This is neither a ship as JSON nor ship editor code (it must set or return `model`).');
  let js, bad; try { js = kit().coffee.compile(text, { bare: true }); } catch (e) { js = text; bad = e; }
  let ship; try { ship = evaluate(js); } catch (e) { if (bad) throw new Error('The code cannot be read: ' + bad.message); throw e; }
  return tidy(ship);
}
// ship -> ship editor code, as the Studio writes it
const write = ship => Parse.compactCoffee('return ' + kit().js.build('model=' + kit().JSON5.stringify(ship)).code);

/* ----- edits ----- */
const partId = (ship, id) => { if (!Edit.partOf(ship, id) || BAD.has(Edit.split(id)[1])) throw new Error(`There is no part "${id}". Parts: ${Edit.parts(ship).map(p => p.id).join(', ')}`); return id; };
const steps = p => { const k = String(p).split('.'); if (!p || k.some(x => !x || BAD.has(x))) throw new Error(`"${p}" is not a path.`); return k; };
function set(ship, p, v) {
  const k = steps(p), last = k.pop(); let o = ship;
  for (const x of k) { if (Array.isArray(o) && !/^\d+$/.test(x)) throw new Error(`${p}: "${x}" is not a place in a list.`); if (!Object.prototype.hasOwnProperty.call(o, x) || o[x] === null || typeof o[x] !== 'object') { if (Array.isArray(o)) throw new Error(`${p}: there is nothing at ${x}.`); o[x] = {}; } o = o[x]; }
  if (Array.isArray(o) && !(/^\d+$/.test(last) && +last <= o.length)) throw new Error(`${p}: the list has ${o.length} entries (0 to ${o.length - 1}; ${o.length} adds one).`);
  o[last] = v;
}
function cut(ship, p) {
  if (Edit.partOf(ship, p)) return Edit.remove(ship, p);
  const k = steps(p), last = k.pop(); let o = ship; for (const x of k) o = o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, x) ? o[x] : undefined;
  if (!o || typeof o !== 'object' || !Object.prototype.hasOwnProperty.call(o, last)) throw new Error(`There is nothing at ${p}.`);
  if (Array.isArray(o)) o.splice(+last, 1); else delete o[last];
}
const three = (v, d) => ({ x: d, y: d, z: d, ...(typeof v === 'number' ? { x: v, y: v, z: v } : v) });
const DO = {
  set: (s, c) => { if (c.value === undefined) throw new Error('"set" needs a value.'); set(s, c.path, c.value); },
  remove: (s, c) => cut(s, c.path),
  move: (s, c) => { const v = three(c.by, 0), k = .01 * (Number(s.scale) || 1); if (typeof c.by !== 'object') throw new Error('"move" needs by: { x, y, z }.'); if (!Edit.move(s, partId(s, c.path), [v.y * k, v.x * k, v.z * k])) throw new Error('This part cannot be moved.'); },
  rotate: (s, c) => { if (!Number.isFinite(c.by) || !Edit.rotate(s, partId(s, c.path), c.by)) throw new Error('"rotate" needs by: degrees, and a body or a wing.'); },
  scale: (s, c) => { if (!Edit.scaleBy(s, partId(s, c.path), three(c.by, 1))) throw new Error('"scale" needs by: a number or { x, y, z }, all above 0.'); },
  duplicate: (s, c) => { const id = Edit.duplicate(s, partId(s, c.path)); if (c.name && !Edit.rename(s, id, c.name)) throw new Error(`The name "${c.name}" is taken.`); },
  rename: (s, c) => { if (!Edit.rename(s, partId(s, c.path), c.name || '')) throw new Error(`"rename" needs a new name that is free.`); },
};
// Applies the changes in order to a copy: either all of them count or none
function edit(ship, changes) {
  const out = JSON.parse(JSON.stringify(ship));
  changes.forEach((c, i) => { try { if (!DO[c.do]) throw new Error(`"do" must be one of ${Object.keys(DO).join(', ')}.`); DO[c.do](out, c); } catch (e) { throw new Error(`Change ${i + 1}: ${e.message} Nothing was changed.`); } });
  return tidy(out);
}
module.exports = { read, write, edit, tidy, DO: Object.keys(DO) };
