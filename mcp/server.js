#!/usr/bin/env node
// Starblast Ship Studio as an MCP server: tools with which an AI writes a ship, looks at it, edits it and test flies it. It speaks JSON-RPC over stdin and stdout (one message per line),
// needs Node.js 20 or newer and nothing to install. Everything runs on this computer; only the ships and alien models of the game are read from the internet.
//   node mcp/server.js            settings: SHIP_STUDIO_DIR (the folder of the ships, "Starblast Ships" in the home folder), SHIP_STUDIO_URL (the Studio that open_in_studio opens when the Studio program is not running)
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { spawn } = require('child_process');
const Code = require('./code.js'), Pic = require('./picture.js'), Fly = require('./flight.js'), Ships = require('./ships.js'), Desktop = require('./desktop.js'), Current = require('./current.js');
const Edit = require('../ship-edit.js'), Model = require('../model.js'), A = require('../aliens.js'), C = require('../flight.js'), { TEMPLATES } = require('../templates.js');
const site = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'site.json'), 'utf8')); } catch (e) { return {}; } })();       // written by build.js into the packed server
const VERSION = site.version || '1.0.0', STUDIO = process.env.SHIP_STUDIO_URL || site.url || 'https://4330cfheliochrome.github.io/starblast-ship-studio/';
const shelf = new Ships.Shelf(process.env.SHIP_STUDIO_DIR);

/* ----- answers ----- */
const text = v => ({ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v) });
const image = data => ({ type: 'image', data: data.toString('base64'), mimeType: 'image/png' });
function check(ship) {
  const m = Model.build(ship), e = C.extent(m), W = Edit.validate(ship);
  return { problems: W.length ? W.map(w => `${w.level === 'error' ? 'ERROR' : 'warning'}: ${w.msg}`) : 'none', parts: Edit.parts(ship).map(p => p.id).join(', '), faces: m.faces.length, cannons: m.guns.length, size_in_game: e ? { length: +e.length.toFixed(2), width: +e.width.toFixed(2) } : null };
}
// The Studio program, if it runs, shows every change as it is made; without it nothing is opened (open_in_studio does that)
async function live(name) { const r = await Desktop.show(shelf.file(name), false); return r ? { studio_program: r.shown ? 'The ship is on the screen in the running Studio program: do not open a browser.' : 'Not shown. ' + r.why } : {}; }
const saved = async (name, ship) => ({ saved: shelf.save(name, ship), ...check(ship), ...await live(name) });
const VIEW = ['angle', 'top', 'side', 'front'];
const show = (ship, views = VIEW, hue) => image(Pic.picture(ship, views, hue).data);
// another ship: one of the user's, "previous" (this ship before its last change) or a ship of the game
async function other(who, name) {
  if (who === 'previous') { const s = shelf.before(name); if (!s) throw new Error('There is no earlier version of this ship (changes are remembered while the server runs).'); return { ship: s, from: 'the ship before its last change' }; }
  if (shelf.has(who)) return { ship: shelf.load(who), from: `your ship "${who}"` }; return Ships.fetchShip(who);
}
// the outline of an alien: from the model of the game, read live; without a connection a plain shape stands in, as in the Studio
const hulls = new Map();
async function alienHull(type) { if (!hulls.has(type)) { try { hulls.set(type, C.outline(A.parse(await (await Ships.get(A.HOME + type + '/model.obj')).text()))); } catch (e) { return C.outline(A.plain(A.WIDE[type] || 6)); } } return hulls.get(type); }
const ALIENS = Object.fromEntries(Object.entries(A.TYPES).map(([k, t]) => [t.name.toLowerCase(), Number(k)]));

// A page in the ship's folder that opens the Studio with the ship in the part of the address after #, which is never sent to the site
function studioPage(name, ship) {
  const url = STUDIO + '#ship=' + zlib.deflateRawSync(JSON.stringify(ship), { level: 9 }).toString('base64url'), f = shelf.file(name).replace(/\.txt$/, '.html'), safe = String(name).replace(/[&<>"]/g, '');
  fs.mkdirSync(shelf.dir, { recursive: true }); fs.writeFileSync(f, `<!DOCTYPE html><meta charset="utf-8"><title>${safe}</title><p><a id="go" href="${url}">Open ${safe} in Starblast Ship Studio</a></p><script>location.replace(document.getElementById('go').href)</script>\n`); return f;
}
function open(f) {
  const [cmd, args] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', f]] : process.platform === 'darwin' ? ['open', [f]] : ['xdg-open', [f]];
  return new Promise(ok => { const p = spawn(cmd, args, { stdio: 'ignore', detached: true }); p.on('error', () => ok(false)); p.on('exit', c => ok(c === 0)); setTimeout(() => ok(true), 1500).unref(); p.unref(); });
}

/* ----- the tools ----- */
const S = (description, more) => ({ type: 'string', description, ...more }), N = (description, more) => ({ type: 'number', description, ...more }), B = description => ({ type: 'boolean', description });
const NAME = S('Name of a saved ship (list_ships)');
const FLIGHT = { upgrades: S('"full" (default) or "none"', { enum: ['full', 'none'] }), mode: S('Game mode, for its speed: team and survival are 1.2 times as fast as the others. Default team', { enum: ['team', 'survival', 'other'] }) };
const up = a => (a.upgrades === 'none' ? 0 : 1);
const ESTIMATE = 'Asteroid health, gems, recoil, ramming and alien tactics are estimates: the game decides them on its server.';
const TOOLS = [
  { name: 'how_to_build', title: 'How to build a ship', read: true, web: true, description: 'Explains how Starblast ship code works (axes, bodies, wings, cannons, textures, stats) and how to work with these tools. Read it once before writing a first ship. With a tier it also gives the usual stats of the vanilla ships there.',
    input: { tier: N('1 to 7', { minimum: 1, maximum: 7 }) },
    run: async a => { const out = [text(fs.readFileSync(path.join(__dirname, 'how-to.md'), 'utf8'))]; if (a.tier) { try { const u = await Ships.usual(a.tier); if (u) out.push(text(`Vanilla ships of tier ${a.tier}, lowest-highest without upgrades / with all: ` + JSON.stringify(u))); } catch (e) { out.push(text('The usual stats could not be read: ' + e.message)); } } return out; } },
  { name: 'list_ships', title: 'List my ships', read: true, description: 'Lists the ships saved by these tools and the folder they are in.', input: {}, run: () => ({ folder: shelf.dir, ships: shelf.names().filter(s => s.name) }) },
  { name: 'find_ships', title: 'Search the ships of the game', read: true, web: true, description: 'Searches the Starblast Ship Index (vanilla and mod ships) by name, set or tier and gives their stats, as models for a new ship or opponents for duel. Stats are [without upgrades, with all].',
    input: { query: S('Words of the name or the set, such as "fly" or "vanilla"'), tier: N('Tier'), limit: N('Most results (default 12, at most 40)', { minimum: 1, maximum: 40 }) },
    run: async a => { const R = await Ships.search(a.query, a.tier), n = a.limit || 12; return { found: R.length, ships: R.slice(0, n).map(x => ({ name: x.name, set: x.setName, tier: x.tier, ...x.stats, ...(x.weapon ? { damage_per_second: x.weapon.dps } : {}) })) }; } },
  { name: 'start_ship', title: 'Start a ship from a template or a ship of the game', web: true, description: 'Makes a new saved ship from a template or from a copy of a ship of the game, and shows it. Ships of the game belong to their authors: fine to learn from, but say so if the user wants to publish a copy.',
    input: { name: S('Name of the new ship'), template: S(TEMPLATES.map(t => `${t.id}: ${t.desc}`).join(' '), { enum: TEMPLATES.map(t => t.id) }), copy_of: S('Instead of a template: a ship of the Ship Index ("Trident", or "Name (Set)") or one of the saved ships') }, need: ['name'],
    run: async a => {
      if (!a.template === !a.copy_of) throw new Error('Give either template or copy_of.'); if (shelf.has(a.name)) throw new Error(`There is already a ship "${a.name}". Choose another name, or change it with write_ship or edit_ship.`);
      const { ship, from } = a.template ? { ship: Code.read(TEMPLATES.find(t => t.id === a.template).code), from: 'the template ' + a.template } : await other(a.copy_of, a.name); ship.name = a.name; return [text({ from, ...await saved(a.name, ship) }), show(ship)];
    } },
  { name: 'write_ship', title: 'Write a whole ship', risky: true, description: 'Saves a whole ship from code: JSON (best), ship editor code (CoffeeScript) or a modding script with a ship in it. The code is read as plain data and never run. Replaces a ship of the same name (undo_ship brings it back). Returns problems and a picture. For a new ship send only the hull and the specs, then add the other parts with edit_ship: the user can watch it grow in the Studio program.',
    input: { name: S('Name to save it under'), code: { type: ['string', 'object'], description: 'The ship: a JSON object or a string of code (see how_to_build)' } }, need: ['name', 'code'],
    run: async a => { const ship = Code.read(a.code); if (!ship.name) ship.name = a.name; return [text(await saved(a.name, ship)), show(ship)]; } },
  { name: 'edit_ship', title: 'Edit parts of a ship', risky: true, description: 'Changes a saved ship. Changes are applied in order, all or none. Paths: "specs.ship.speed", "bodies.main", "bodies.main.width", "bodies.main.width.2" (third entry). set also adds whole new parts. Returns problems and a picture.',
    input: { name: NAME, changes: { type: 'array', minItems: 1, maxItems: 200, description: 'set: path, value | remove: path | move: path of a part, by {x,y,z} in code units (y negative = towards the nose) | rotate: path, by degrees | scale: path, by a number or {x,y,z} | duplicate: path, name of the copy | rename: path, name', items: { type: 'object', properties: { do: { type: 'string', enum: Code.DO }, path: { type: 'string' }, value: { description: 'Any JSON value' }, by: { type: ['number', 'object'] }, name: { type: 'string' } }, required: ['do', 'path'] } }, picture: B('false: no picture (default true)') }, need: ['name', 'changes'],
    run: async a => { const ship = Code.edit(shelf.load(a.name), a.changes), out = [text(await saved(a.name, ship))]; if (a.picture !== false) out.push(show(ship)); return out; } },
  { name: 'undo_ship', title: 'Undo the last change', risky: true, description: 'Takes back the last change of a saved ship (up to 50, while the server runs).', input: { name: NAME }, need: ['name'], run: async a => { const ship = shelf.undo(a.name); return [text({ ...check(ship), ...await live(a.name) }), show(ship)]; } },
  { name: 'read_ship', title: 'Read the code of a ship', read: true, description: 'Gives the code of a saved ship or of one part of it: JSON, ship editor code, or the modding code for a mod.',
    input: { name: NAME, part: S('Only this path, such as "bodies.main" or "specs"'), format: S('Default json', { enum: ['json', 'editor', 'modding'] }) }, need: ['name'],
    run: a => { const ship = shelf.load(a.name); if (a.part) { const v = Edit.getIn(ship, a.part); if (v === undefined) throw new Error(`There is nothing at ${a.part}. Parts: ${Edit.parts(ship).map(p => p.id).join(', ')}`); return [text(v)]; } return [text(a.format === 'editor' ? Code.write(ship) : a.format === 'modding' ? Edit.modCode(ship) : ship)]; } },
  { name: 'view_ship', title: 'Look at a ship', read: true, description: 'Draws a saved ship. Several views come in rows of two, in the order given; one view alone is larger. In the top view the nose is up and yellow lines show the cannons. In the side view the nose is right.',
    input: { name: NAME, views: { type: 'array', minItems: 1, maxItems: 6, items: { type: 'string', enum: Pic.VIEWS }, description: 'Default: angle, top, side, front' }, hue: N('Ship colour as a hue, 0 to 360 (default 190)', { minimum: 0, maximum: 360 }) }, need: ['name'], run: a => [show(shelf.load(a.name), a.views, a.hue)] },
  { name: 'check_ship', title: 'Check a ship for problems', read: true, description: 'Lists likely problems of a saved ship (incomplete parts, lists of different lengths, no cannon, wrong textures, a dash without enough energy) with its parts and size.', input: { name: NAME }, need: ['name'], run: a => check(shelf.load(a.name)) },
  { name: 'test_flight', title: 'Measure a ship in flight', read: true, description: 'Measures a saved ship with the flight rules of the Studio: top speed, acceleration, turning, shield, energy, every cannon, the damage per second it can keep up, and the time to break asteroids of three sizes. ' + ESTIMATE, input: { name: NAME, ...FLIGHT }, need: ['name'], run: a => Fly.measure(shelf.load(a.name), up(a), a.mode) },
  { name: 'fly_ship', title: 'Fly a ship through asteroids', read: true, description: 'Flies a saved ship through the asteroid field, step by step, and returns a log, figures and a map of the path (start: white, end: green, broken asteroids: orange rings, brighter path: faster; north is up). do "mine" lets a pilot look for asteroids, break them and collect the gems. Headings are degrees as on a compass: 0 up (ahead at the start), 90 right. The first asteroids are about 30 units away. ' + ESTIMATE,
    input: { name: NAME, steps: { type: 'array', minItems: 1, maxItems: 60, description: `At most ${Fly.LONGEST} seconds in all`, items: { type: 'object', properties: { seconds: N('How long', { minimum: .05 }), do: { type: 'string', enum: ['mine'] }, heading: N('Turn to this heading'), go_to: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2, description: 'Fly to [x, y], round asteroids' }, thrust: B('Engine on'), back: B('Reverse'), fire: B('Fire, or dash with a ramming ship'), rcs: B('false: glide without braking') }, required: ['seconds'] } }, full_gems: B('Start with a full cargo of gems, which take damage when the shield is gone'), ...FLIGHT }, need: ['name', 'steps'],
    run: a => {
      const r = Fly.fly(shelf.load(a.name), a.steps, { up: up(a), mode: a.mode, gems: a.full_gems }), w = r.world, end = r.track[r.track.length - 1], map = Pic.map(r.track, r.rocks, [[0, 0, [255, 255, 255]], [end[0], end[1], w.dead ? [230, 60, 60] : [90, 220, 120]]]);
      return [text({ seconds: +(w.tick / C.TICK).toFixed(1), distance: r.distance, destroyed: w.dead, asteroids_broken: w.sum.rocks, gems_collected: w.sum.gems, cargo: `${w.gems} / ${w.cargo}`, damage_taken: Math.round(w.sum.taken), shots_that_hit: w.sum.fired ? Math.round(100 * w.sum.hit / w.sum.fired) + ' %' : null, map_width: Math.round(map.span), log: w.log.slice(0, 40).map(l => `${l.t} s: ${l.what}`), samples: r.rows }), image(map.data)];
    } },
  { name: 'fight_aliens', title: 'Fight aliens', read: true, web: true, description: 'Lets the computer fly a saved ship against aliens several times and gives rounds won, time, damage and hits. Aliens and their levels: ' + Object.entries(A.TYPES).map(([k, t]) => `${t.name} 1-${A.levels(k)}`).join(', ') + '. ' + ESTIMATE,
    input: { name: NAME, alien: S('Which alien', { enum: Object.values(A.TYPES).map(t => t.name) }), level: N('Default 1', { minimum: 1 }), count: N('How many (default 1, at most 30)', { minimum: 1, maximum: 30 }), rounds: N('Default 5, at most 20', { minimum: 1, maximum: 20 }), pilot: S('How well the ship is flown. Default normal', { enum: ['easy', 'normal', 'hard'] }), asteroids: B('Fight in the asteroid field (default false)'), full_gems: B('Start with a full cargo of gems'), ...FLIGHT }, need: ['name', 'alien'],
    run: async a => {
      const type = ALIENS[a.alien.toLowerCase()], level = Math.round(a.level || 1); if (level > A.levels(type)) throw new Error(`${a.alien} has ${A.levels(type)} levels.`); const t = A.stats(type, level), hull = await alienHull(type), brood = t.brood ? await alienHull(t.brood.type) : null;
      return { alien: { name: t.name, level, shield: t.shield, damage: t.damage, shots_per_second: t.rate, speed: t.speed }, count: a.count || 1, ...Fly.battle(shelf.load(a.name), { type, level, count: Math.round(a.count || 1), up: up(a), mode: a.mode, gems: a.full_gems, rounds: Math.round(a.rounds || 5), pilot: a.pilot || 'normal', rocks: a.asteroids, hull, brood }) };
    } },
  { name: 'duel', title: 'Duel two ships', read: true, web: true, description: 'Lets the computer fly a saved ship against another one, both equally well, for many rounds without asteroids: what an edit is worth. 50 % of the rounds means balanced. Opponent "previous" is the same ship before its last change.',
    input: { name: NAME, opponent: S('A ship of the game ("Trident", "Name (Set)"), a saved ship, or "previous"'), level: S('How well both are flown. Default normal', { enum: ['easy', 'normal', 'hard'] }), rounds: N('Default 200, at most 400', { minimum: 2, maximum: 400 }), ...FLIGHT }, need: ['name', 'opponent'],
    run: async a => { const ship = shelf.load(a.name), b = await other(a.opponent, a.name), r = Fly.duel(ship, b.ship, { up: up(a), mode: a.mode, level: a.level, rounds: Math.round(a.rounds || 200) }); return { against: b.from, ...(Number(ship.level) !== Number(b.ship.level) ? { note: `The tiers differ: ${ship.level} and ${b.ship.level}.` } : {}), ...r }; } },
  { name: 'open_in_studio', title: 'Open a ship in the Studio', web: true, description: 'Brings a saved ship to the front in Starblast Ship Studio, where the user can edit it and fly it themselves (Test flight, key V). It uses the Studio program if that is running, else the website in the browser of the user. Use it when the ship is finished or the user asks to see it, not to start building.',
    input: { name: NAME, open: B('false: open nothing, only write a page with a link to the ship in the Studio, beside the ship (default true)') }, need: ['name'], run: async a => {
      const ship = shelf.load(a.name), r = a.open === false ? null : await Desktop.show(shelf.file(a.name), true); if (r) return { opened: r.shown, in: 'the Studio program', ...(r.why ? { note: r.why } : {}) };
      const f = studioPage(a.name, ship), done = a.open !== false && await open(f); return { page: f, opened: done, note: done ? 'The Studio program is not running, so the Studio opens in the browser.' : 'Open this page in a browser: it leads to the ship in the Studio.' };
    } },
];

/* ----- the protocol ----- */
// Checks the arguments against the schema of the tool: the model gets a sentence it can act on instead of a crash
function wrong(v, s, at) {
  const kind = Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v, want = s.type && [].concat(s.type); if (want && !want.includes(kind)) return `${at} must be ${want.join(' or ')}, not ${kind}`;
  if (s.enum && !s.enum.includes(v)) return `${at} must be one of: ${s.enum.join(', ')}`;
  if (kind === 'number' && (!Number.isFinite(v) || s.minimum !== undefined && v < s.minimum || s.maximum !== undefined && v > s.maximum)) return `${at} must be ${s.minimum !== undefined ? 'at least ' + s.minimum : ''}${s.minimum !== undefined && s.maximum !== undefined ? ' and ' : ''}${s.maximum !== undefined ? 'at most ' + s.maximum : ''}`;
  if (kind === 'array') { if (v.length < (s.minItems || 0) || v.length > (s.maxItems || Infinity)) return `${at} must have ${s.minItems || 0} to ${s.maxItems || 'any number of'} entries`; if (s.items) for (let i = 0; i < v.length; i++) { const w = wrong(v[i], s.items, `${at}[${i}]`); if (w) return w; } }
  if (kind === 'object' && s.properties) { for (const k of s.required || []) if (v[k] === undefined) return `${at} needs "${k}"`; for (const k of Object.keys(v)) { if (!Object.prototype.hasOwnProperty.call(s.properties, k)) return `${at} has no "${k}" (it takes ${Object.keys(s.properties).join(', ') || 'nothing'})`; const w = v[k] === undefined ? '' : wrong(v[k], s.properties[k], at === 'The input' ? `"${k}"` : `${at}.${k}`); if (w) return w; } }
  return '';
}
const schema = t => ({ type: 'object', properties: t.input, ...(t.need ? { required: t.need } : {}), additionalProperties: false });
const listed = TOOLS.map(t => ({ name: t.name, title: t.title, description: t.description, inputSchema: schema(t), annotations: { title: t.title, readOnlyHint: !!t.read, ...(t.read ? {} : { destructiveHint: !!t.risky, idempotentHint: false }), openWorldHint: !!t.web } }));
async function call(name, args = {}) {
  const t = TOOLS.find(t => t.name === name); if (!t) throw Object.assign(new Error(`There is no tool "${name}".`), { code: -32602 });
  try { const w = wrong(args, schema(t), 'The input'); if (w) throw new Error(w + '.'); const r = await t.run(args); return { content: Array.isArray(r) ? r : [text(r)] }; }
  catch (e) { return { content: [text(e instanceof Error ? e.message : String(e))], isError: true }; }
}
const KNOWN = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const HELLO = 'Build Starblast.io ships and test fly them. Read how_to_build before writing a first ship. Usual order: start_ship or write_ship, look (view_ship), edit_ship, then test_flight, fly_ship, fight_aliens and duel, edit again, and open_in_studio at the end so that the user can fly it. Build with these tools alone: never open or operate the Studio website in a browser to make a ship. If the Studio program is running on this computer, the user watches there how the ship is built, part by part: so do not send the whole ship at the end, but write_ship with the hull alone first, then add cockpit, engines, cannons, wings and details in several edit_ship calls. Look at the picture after each larger change: parts that float or stick out are common. Unofficial tool.';
async function answer(m) {
  switch (m.method) {
    case 'initialize': { const v = m.params && m.params.protocolVersion; return { protocolVersion: KNOWN.includes(v) ? v : KNOWN[0], capabilities: { tools: { listChanged: true } }, serverInfo: { name: 'starblast-ship-studio', title: 'Starblast Ship Studio', version: VERSION }, instructions: HELLO }; }
    case 'ping': return {};
    case 'tools/list': return { tools: listed };
    case 'tools/call': return call(m.params && m.params.name, (m.params && m.params.arguments) || {});
    default: throw Object.assign(new Error('Unknown method: ' + m.method), { code: -32601 });
  }
}
function serve(input = process.stdin, output = process.stdout) {
  const send = m => output.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n'); let rest = '', queue = Promise.resolve(), now = { answer, listed, version: VERSION, shelf, file: __filename };
  // an update of the Studio program brings a newer server: from the next request on that one answers, without a restart of Claude
  const fresh = () => { const n = Current.other(now); if (!n) return; const same = JSON.stringify(n.listed) === JSON.stringify(now.listed); if (n.shelf) n.shelf.past = now.shelf.past; now = n; if (met && !same) send({ method: 'notifications/tools/list_changed' }); }; let met = false; fresh(); setInterval(() => { queue = queue.then(fresh); }, 30000).unref();
  const take = line => {
    let m; try { m = JSON.parse(line); } catch (e) { return send({ id: null, error: { code: -32700, message: 'Not JSON' } }); }
    if (!m || typeof m !== 'object' || typeof m.method !== 'string') { if (m && m.id !== undefined && !('result' in m) && !('error' in m)) send({ id: m.id, error: { code: -32600, message: 'Not a request' } }); return; }
    if (m.id === undefined) return;                             // a notification
    queue = queue.then(() => { fresh(); if (m.method === 'initialize') met = true; return now.answer(m); }).then(result => send({ id: m.id, result }), e => send({ id: m.id, error: { code: e.code || -32603, message: e.message } }));      // one after the other: two edits of a ship must not cross
  };
  input.setEncoding('utf8'); input.on('data', d => { rest += d; let i; while ((i = rest.indexOf('\n')) >= 0) { const line = rest.slice(0, i).trim(); rest = rest.slice(i + 1); if (line) take(line); } });
  input.on('end', () => queue.then(() => { process.exitCode = 0; }));
}
if (require.main === module) serve();
module.exports = { TOOLS, call, listed, studioPage, shelf, serve, answer, VERSION };
