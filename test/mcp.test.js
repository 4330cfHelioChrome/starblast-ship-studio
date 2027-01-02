const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), { spawn } = require('child_process');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ships-')); process.env.SHIP_STUDIO_DIR = dir; process.env.SHIP_STUDIO_HOME = path.join(dir, '.home'); process.env.SHIP_STUDIO_LINK = process.platform === 'win32' ? '\\\\.\\pipe\\ship-studio-mcp-' + process.pid : path.join(dir, 'studio.sock'); test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const Code = require('../mcp/code'), Fly = require('../mcp/flight'), Pic = require('../mcp/picture'), Ships = require('../mcp/ships'), Server = require('../mcp/server');
const { TEMPLATES } = require('../templates'), A = require('../aliens'), C = require('../flight'), D = require('../duel');
const ship = id => Code.read(TEMPLATES.find(t => t.id === id).code), run = async (name, args) => { const r = await Server.call(name, args); assert.ok(!r.isError, name + ': ' + r.content[0].text); return JSON.parse(r.content[0].text); };
const fails = async (name, args, why) => { const r = await Server.call(name, args); assert.ok(r.isError, name + ' must fail'); assert.match(r.content[0].text, why); };

test('ship code is read without running it, and written code reads back as the same ship', () => {
  for (const t of TEMPLATES) { const s = Code.read(t.code); assert.deepEqual(Code.read(Code.write(s)), s, t.id); assert.deepEqual(Code.read(JSON.stringify(s)), s); }
  const s = Code.read("a = 3\nreturn model =\n  name: 'x'\n  size: a * 2 - 1\n  bodies:\n    b:\n      width: arrayMult([1, 2], a)\n      height: [Math.sqrt(9), -1]"); assert.equal(s.size, 5); assert.deepEqual(s.bodies.b, { width: [3, 6], height: [3, -1] });
  assert.equal(Code.read('var model = { name: "js", bodies: { b: {} } };').name, 'js');
  for (const bad of ['return model = {name: process.exit()}', 'model = {a: (-> 3)()}', 'model = [].constructor', 'model = {"__proto__": {x: 1}}', 'model = require("fs")', 'while true\n  model = 1', 'model = {name: "x"}', '{bad', '', 'hello']) assert.throws(() => Code.read(bad), Error, bad);
  assert.throws(() => Code.read({ bodies: { a: { section_segments: 1e9 } } }), /section_segments/);
});
test('edits: all of them or none, and no way out of the ship', () => {
  const s = ship('fighter'), before = JSON.stringify(s), e = Code.edit(s, [{ do: 'set', path: 'specs.ship.speed', value: [100, 120] }, { do: 'set', path: 'bodies.main.width.3', value: 30 }, { do: 'move', path: 'bodies.engine', by: { x: 5, y: -10 } }, { do: 'duplicate', path: 'wings.canard', name: 'tail' }, { do: 'remove', path: 'bodies.cockpit' }]);
  assert.deepEqual([e.specs.ship.speed, e.bodies.main.width[3], e.bodies.engine.offset.x - s.bodies.engine.offset.x, e.bodies.engine.offset.y - s.bodies.engine.offset.y, !!e.wings.tail, e.bodies.cockpit], [[100, 120], 30, 5, -10, true, undefined]); assert.equal(JSON.stringify(s), before);
  for (const c of [{ do: 'set', path: '__proto__.x', value: 1 }, { do: 'set', path: 'bodies.constructor.x', value: 1 }, { do: 'set', path: 'bodies.main.width.99', value: 1 }, { do: 'move', path: 'bodies.no', by: { x: 1 } }, { do: 'scale', path: 'bodies.main', by: 0 }, { do: 'remove', path: 'specs.no' }, { do: 'set', path: 'size' }]) assert.throws(() => Code.edit(s, [{ do: 'set', path: 'size', value: 9 }, c]), /Change 2.*Nothing was changed/s, JSON.stringify(c));
  assert.equal({}.x, undefined);
});
test('the picture is a PNG that shows the ship: the same on both sides, in its colour', () => {
  const { data } = Pic.picture(ship('fighter'), ['top'], 0, 200); assert.deepEqual([...data.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const w = data.readUInt32BE(16), h = data.readUInt32BE(20), raw = zlib.inflateSync(data.subarray(41, 41 + data.readUInt32BE(33))), at = (x, y) => [...raw.subarray(y * (3 * w + 1) + 1 + 3 * x, y * (3 * w + 1) + 4 + 3 * x)]; let n = 0, same = 0, red = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w / 2; x++) { const p = at(x, y), q = at(w - 1 - x, y), off = c => Math.abs(c[0] - 16) + Math.abs(c[1] - 18) + Math.abs(c[2] - 23) < 4, on = !off(p), on2 = !off(q); if (on || on2) { n++; if (on === on2) same++; if (p[0] > 120 && p[1] < 40) red++; } }
  assert.ok(n > .05 * w * h && same > .97 * n && red > 50, `${n} ${same} ${red}`);
});
test('the figures of a flight are those of the Studio', () => {
  const s = ship('fighter'), m = Fly.measure(s), f = C.figures(C.params(s, 1, 1.2));
  assert.ok(Math.abs(m.speed.top - f.top) < .06 && Math.abs(m.speed.seconds_for_half_turn - f.half) < .01); assert.equal(m.guns.length, 2); assert.equal(m.fire.burst_damage_per_second, 48);
  assert.ok(Math.abs(m.fire.sustained_damage_per_second - 15) < 1, 'energy in = damage out'); assert.ok(m.asteroids[0].seconds_to_break < m.asteroids[1].seconds_to_break && m.asteroids[1].seconds_to_break < m.asteroids[2].seconds_to_break);
  assert.ok(Fly.measure(s, 0).speed.top < m.speed.top && Fly.measure(s, 1, 'other').speed.top < m.speed.top);
});
test('a flight follows its steps, digs for gems and is the same every time', () => {
  const s = ship('gunship'), a = Fly.fly(s, [{ seconds: 1.8, heading: 90, thrust: true }]), last = a.rows[a.rows.length - 1]; assert.equal(last.heading, 90); assert.ok(last.x > 30 && Math.abs(last.y) < 8, JSON.stringify(last));
  const go = Fly.fly(s, [{ seconds: 6, go_to: [-15, 12] }]).world.s; assert.ok(Math.hypot(go.x + 15, go.y - 12) < 6, `${go.x} ${go.y}`);
  const m = () => Fly.fly(s, [{ seconds: 60, do: 'mine' }]), x = m(), y = m(); assert.ok(x.world.sum.rocks > 3 && x.world.gems > 3); assert.deepEqual(x.rows, y.rows);
  assert.throws(() => Fly.fly(s, [{ seconds: 1000 }]), /at most/);
});
test('aliens and duels: more aliens are harder, equal ships are equal, a better ship wins', () => {
  const s = ship('fighter'), hull = C.outline(A.plain(6)), few = Fly.battle(s, { type: 10, level: 1, count: 1, hull }), many = Fly.battle(s, { type: 10, level: 3, count: 20, hull }); assert.equal(few.won, few.rounds); assert.ok(many.won < few.won && many.damage_taken_per_round > few.damage_taken_per_round);
  const even = Fly.duel(s, s, { rounds: 60 }); assert.equal(even.ship.rounds_won, even.opponent.rounds_won);
  const strong = Code.edit(s, [{ do: 'set', path: 'specs.shield.capacity', value: [200, 300] }]); assert.ok(parseInt(Fly.duel(strong, s, { rounds: 60 }).ship.rounds_won) > 80);
  assert.ok(Fly.measure(ship('ram')).asteroids[0].seconds_to_break, 'the ramming ship can dash');
});
test('the tools: start, edit, undo, look, open; mistakes come back as sentences', async () => {
  await run('start_ship', { name: 'Raptor', template: 'fighter' }); await fails('start_ship', { name: 'Raptor', template: 'ram' }, /already/);
  await run('edit_ship', { name: 'Raptor', changes: [{ do: 'set', path: 'size', value: 2 }] }); assert.equal(Server.shelf.load('Raptor').size, 2); await run('undo_ship', { name: 'Raptor' }); assert.equal(Server.shelf.load('Raptor').size, 1.2);
  await fails('edit_ship', { name: 'Raptor', changes: [{ do: 'paint', path: 'size' }] }, /one of/); await fails('view_ship', { nme: 'Raptor' }, /needs "name"/); await fails('view_ship', { name: 'Nobody' }, /no ship/); await fails('fight_aliens', { name: 'Raptor', alien: 'Chicken', level: 9 }, /levels/);
  for (const bad of ['../../etc/passwd', 'a/../../b', '.hidden', 'a/.b', '/', ' ']) assert.throws(() => Server.shelf.file(bad), /name/, bad); assert.equal(Server.shelf.file('C:\\x/y'), path.join(dir, 'C_', 'x', 'y.txt')); assert.throws(() => Server.shelf.file('..'), /name/);
  const page = fs.readFileSync((await run('open_in_studio', { name: 'Raptor', open: false })).page, 'utf8'), packed = /#ship=([\w-]+)"/.exec(page)[1]; assert.deepEqual(JSON.parse(zlib.inflateRawSync(Buffer.from(packed, 'base64url'))), Server.shelf.load('Raptor'));
  assert.ok(fs.readFileSync('index.html', 'utf8').includes('/^#ship=([\\w-]+)$/'), 'the Studio reads such links');
});
test('a running Studio program shows every change, and nothing opens in the browser', async () => {
  const net = require('net'), Desktop = require('../mcp/desktop'), link = process.env.SHIP_STUDIO_LINK, got = []; let answer = { shown: true };
  assert.equal((await run('edit_ship', { name: 'Raptor', changes: [{ do: 'set', path: 'size', value: 1.3 }] })).studio_program, undefined, 'not running');
  const app = net.createServer(c => c.on('data', d => { got.push(JSON.parse(d)); c.end(answer ? JSON.stringify(answer) + '\n' : ''); })); await new Promise(ok => app.listen(link, ok));
  const file = Server.shelf.file('Raptor'); assert.match((await run('edit_ship', { name: 'Raptor', changes: [{ do: 'set', path: 'size', value: 1.4 }] })).studio_program, /on the screen/); await run('undo_ship', { name: 'Raptor' });
  fs.rmSync(file.replace('.txt', '.html'), { force: true }); const r = await run('open_in_studio', { name: 'Raptor' }); assert.equal(r.opened, true); assert.equal(r.page, undefined); assert.ok(!fs.existsSync(file.replace('.txt', '.html')));
  assert.deepEqual(got, [{ show: file, front: false }, { show: file, front: false }, { show: file, front: true }]);
  answer = { shown: false, why: 'The user has unsaved changes.' }; assert.match((await run('edit_ship', { name: 'Raptor', changes: [{ do: 'set', path: 'size', value: 1.2 }] })).studio_program, /unsaved/); answer = null; assert.equal((await run('open_in_studio', { name: 'Raptor' })).opened, false);
  await new Promise(ok => app.close(ok)); delete process.env.SHIP_STUDIO_LINK;
  assert.equal(Desktop.address('C:\\Users\\Ann', 'win32'), '\\\\.\\pipe\\starblast-ship-studio-a3bcdca9e45b'); assert.equal(Desktop.address('/home/ann', 'linux').replace(/\\/g, '/'), '/home/ann/.starblast-ship-studio.sock'); process.env.SHIP_STUDIO_LINK = link;
});
test('folders: in the library of the program when it is known, never outside, nothing replaced', async () => {
  await run('make_folder', { name: 'Loose' }); assert.ok(fs.statSync(path.join(dir, 'Loose')).isDirectory(), 'no library: beside the ships');
  const lib = path.join(dir, '.library'), home = path.join(dir, '.home'); fs.mkdirSync(path.join(lib, 'My [old] ships'), { recursive: true }); fs.mkdirSync(home, { recursive: true }); fs.writeFileSync(path.join(home, 'library.json'), JSON.stringify({ dir: lib }));
  await run('make_folder', { name: 'Clan ships', color: '#40A0FF', icon: 'rocket' }); assert.deepEqual(JSON.parse(fs.readFileSync(path.join(lib, 'Clan ships', '.shipfolder.json'), 'utf8')), { color: '#40a0ff', icon: 'rocket' }); await fails('make_folder', { name: 'Clan ships' }, /already/); await fails('make_folder', { name: 'X', color: 'red' }, /color/);
  await run('start_ship', { name: 'Clan ships/Arrow', template: 'fighter' }); const f = path.join(lib, 'Clan ships', 'Arrow.txt'); assert.equal(Code.read(fs.readFileSync(f, 'utf8')).name, 'Arrow'); await fails('view_ship', { name: 'Arrow' }, /Clan ships\/Arrow/);
  await run('move_ship', { name: 'Clan ships/Arrow', to: 'Loose/Dart' }); assert.ok(!fs.existsSync(f)); assert.equal(Server.shelf.load('Loose/Dart').name, 'Dart'); await run('start_ship', { name: 'Dart', template: 'ram' }); await fails('move_ship', { name: 'Dart', to: 'Loose/Dart' }, /already/); assert.ok(Server.shelf.has('Dart'));
  const own = path.join(lib, 'My [old] ships', 'Hand+.txt'), text = "# my notes\nreturn model =\n  name: 'Hand'\n  level: 2\n  bodies:\n    main: {section_segments: 8, position: {x: [0, 0], y: [-20, 20], z: [0, 0]}, width: [5, 5], height: [5, 5], texture: 1}"; fs.writeFileSync(own, text);
  const r = await run('edit_ship', { name: 'My [old] ships/Hand+', changes: [{ do: 'set', path: 'size', value: 2 }], picture: false }); assert.equal(r.saved, own); assert.equal(fs.readFileSync(r.your_code_before, 'utf8'), text, 'hand-written code is kept'); assert.equal((await run('edit_ship', { name: 'My [old] ships/Hand+', changes: [{ do: 'set', path: 'size', value: 3 }], picture: false })).your_code_before, undefined);
  const L = await run('list_ships'); assert.equal(L.library, lib); assert.ok(L.ships.some(s => s.name === 'My [old] ships/Hand+') && !L.ships.some(s => s.name.includes('.before'))); assert.equal(L.folders.find(x => x.name === 'Clan ships').ships, 0);
});
test('a series: folders, numbers, order, upgrades and the mod, in the format of the program', async () => {
  const r = await run('make_series', { name: 'Birds', ships: [{ ship: 'Loose/Dart', tier: 1 }, { ship: 'Raptor', tier: 2 }, { ship: 'Dart', tier: 2, name: 'Ram' }] }), d = r.folder, plan = () => JSON.parse(fs.readFileSync(path.join(d, '.shipseries.json'), 'utf8')), codes = r => r.ships.map(s => s.code + ' ' + s.name + ' > ' + s.upgrades_to).join(', ');
  assert.equal(codes(r), '101 Dart > 201,202, 201 Raptor > , 202 Ram > '); assert.equal(Server.shelf.load('Birds/Tier 2/Raptor').level, 2); await fails('make_series', { name: 'Birds' }, /already/); await fails('make_series', { name: 'Birds/Inner' }, /inside/);
  await run('start_ship', { name: 'Birds/Tier 3/Hawk', template: 'gunship' }); assert.equal(Server.shelf.load('Birds/Tier 3/Hawk').level, 3);
  const e = await run('edit_series', { name: 'Birds', changes: [{ do: 'place', ship: 'Ram', position: 1 }, { do: 'upgrades', ship: '101', to: ['Raptor'] }, { do: 'upgrades', ship: 'Dart', to: ['Ram', 'Raptor'] }, { do: 'write_numbers' }] }); assert.equal(codes(e), '101 Dart > 201,202, 201 Ram > 301, 202 Raptor > 301, 301 Hawk > '); assert.equal(e.problems, 'none'); assert.deepEqual(Server.shelf.load('Birds/Tier 1/Dart').next, [201, 202]); assert.equal(e.numbers, undefined);
  await run('move_ship', { name: 'Birds/Tier 2/Ram', to: 'Birds/Tier 2/Rammer' }); assert.deepEqual(plan().next, { 'Tier 1/Dart.txt': ['Tier 2/Rammer.txt', 'Tier 2/Raptor.txt'] }); assert.equal(plan().order.indexOf('Tier 2/Rammer.txt') < plan().order.indexOf('Tier 2/Raptor.txt'), true);
  const out = await run('edit_series', { name: 'Birds', changes: [{ do: 'take_out', ship: 'Raptor' }] }); assert.equal(codes(out), '101 Dart > 201, 201 Rammer > 301, 301 Hawk > '); assert.ok(fs.existsSync(path.join(path.dirname(d), 'Raptor.txt')));
  await fails('edit_series', { name: 'Birds', changes: [{ do: 'move', ship: 'Hawk', tier: 4 }, { do: 'move', ship: 'Nobody', tier: 1 }] }, /Change 2.*no ship.*The 1 before/s); await fails('read_series', { name: 'Loose' }, /no series/);
  const R = await Server.call('read_series', { name: 'Birds', figures: true }), info = JSON.parse(R.content[0].text); assert.equal(R.content[1].type, 'image'); assert.match(info.problems.join(), /Tier 3 has no ship/); assert.ok(info.figures.every(f => f.top_speed > 0), JSON.stringify(info.figures));
  const x = await run('export_series', { name: 'Birds' }), mod = {}; new Function(fs.readFileSync(x.file, 'utf8')).call(mod); assert.deepEqual(mod.options.ships.map(s => { const o = JSON.parse(s); return [o.typespec.code, o.next]; }), [[101, [201]], [201, undefined], [401, undefined]]); assert.notEqual((await run('export_series', { name: 'Birds' })).file, x.file);
  const dm = await run('export_series', { name: 'Birds', mode: 'team', options: { friendly_colors: 2, max_players: 999, wings: 1 } }), o2 = {}; new Function(fs.readFileSync(dm.file, 'utf8')).call(o2); assert.deepEqual([o2.options.root_mode, o2.options.friendly_colors, o2.options.max_players, dm.ignored], ['team', 2, 240, ['wings']]); assert.ok(dm.problems.length);
  assert.equal((await run('export_series', { name: 'Birds' })).mode, 'team', 'the mode is kept with the series'); assert.equal(plan().game.set.friendly_colors, 2);
});
test('paint: by part, place, zone and texture, all strokes or none', async () => {
  const Paint = require('../mcp/paint'), s = ship('fighter'), before = JSON.stringify(s), p = Paint.paint(s, [{ on_zone: 'hull', livery: 0 }, { on_zone: 'glass', livery: 15 }, { parts: ['wings'], segments: [-1], color: '#f80' }, { parts: ['engine'], segments: [-1], glow: '#40e0ff' }, { on_texture: [63], texture: 3 }], true).ship; assert.equal(JSON.stringify(s), before);
  assert.deepEqual(p.bodies.main.livery, [-1, -1, 0, 0, 0, -1]); assert.deepEqual(p.bodies.cockpit.livery, [15, 15, 15, -1]); assert.deepEqual(p.wings.main.color, [null, '#f80']); assert.ok(!JSON.stringify(p).includes('63')); assert.ok(Object.values({ ...p.bodies, ...p.wings }).every(q => q.zone)); assert.equal(require('../ship-edit').validate(p).filter(w => /livery|zone|color/.test(w.msg)).length, 0);
  const none = Paint.paint(p, [{ livery: null, color: null, glow: null, zone: null }]).ship; assert.ok(!/livery|color|glow|zone/.test(JSON.stringify(none)));
  for (const [c, why] of [[{ livery: 30 }, /livery 30/], [{ color: 'red' }, /not a color/], [{ texture: 50 }, /texture 50/], [{ parts: ['tail'], livery: 1 }, /no part "tail"/], [{ on_zone: 'gun', livery: 1 }, /guess_zones/], [{}, /Nothing to paint/]]) assert.throws(() => Paint.paint(s, [{ livery: 2 }, c]), e => why.test(e.message) && /Stroke 2.*Nothing was changed/s.test(e.message), JSON.stringify(c));
  assert.match((await run('paint_ship', { name: 'Raptor', strokes: [{ livery: 3 }] })).looks, /6 with livery/); await fails('paint_ship', { name: 'Raptor' }, /strokes/); for (const kind of ['livery', 'texture']) assert.equal((await Server.call('looks_chart', { kind })).content[1].type, 'image');
});
test('ready parts stand on the surface of their host, in every shape and place; the critic finds nothing to fix', async () => {
  const Make = require('../mcp/build-parts'), R = require('../mcp/review'), blank = { name: 'x', level: 3, model: 1, size: 1.3, specs: ship('fighter').specs, bodies: {}, wings: {} };
  for (const shape of Make.HULLS) {
    const { ship: s, made } = Make.build(blank, [{ kind: 'hull', shape }, { kind: 'cockpit' }, { kind: 'wing' }, { kind: 'winglet', on: 'wing' }, { kind: 'engine', side: 'side', along: .8 }, { kind: 'cannon', on: 'wing' }, { kind: 'intake' }, { kind: 'spine' }, { kind: 'fin', x: 300 }, { kind: 'antenna', side: 'front', x: 50 }]); assert.equal(made.length, 10); assert.deepEqual(R.faults(s).filter(t => /floats/.test(t)), [], shape);
    assert.deepEqual(require('../ship-edit').validate(s).filter(w => w.level === 'error'), [], shape); for (const b of Object.values(s.bodies)) assert.ok([b.width, b.height, b.position.x, b.position.z].every(l => l.length === b.position.y.length) && b.texture.length === b.width.length - 1); assert.equal(Code.read(Code.write(s)).bodies.cannon.laser.rate, 3);
  }
  const two = Make.build(blank, [{ kind: 'hull' }, { kind: 'pod' }, { kind: 'pod', on: 'pod', side: 'top' }]); assert.deepEqual(two.made, ['bodies.main', 'bodies.pod', 'bodies.pod2']); assert.ok(two.ship.bodies.pod2.offset.z > two.ship.bodies.pod.offset.z && two.ship.bodies.pod2.offset.x === two.ship.bodies.pod.offset.x);
  assert.throws(() => Make.build(blank, [{ kind: 'wing' }]), /begin with a hull/); assert.throws(() => Make.build(ship('fighter'), [{ kind: 'fin' }, { kind: 'fin', on: 'tail' }]), /Part 2.*no part "tail".*Nothing was changed/s);
  const r = await run('add_parts', { name: 'Kit', parts: [{ kind: 'hull', length: 180 }, { kind: 'cannon', side: 'side' }] }); assert.match(r.note, /new ship/); assert.equal(r.cannons, 2); await fails('add_parts', { name: 'Kit', parts: [{ kind: 'door' }] }, /one of/);
});
test('the critic: floating, hidden and blocked parts, size and plain shapes', async () => {
  const R = require('../mcp/review'), s = ship('fighter'), has = (changes, why) => { const f = R.faults(Code.edit(s, changes)).join('\n'); assert.match(f, why); }; for (const id of ['fighter', 'gunship', 'interceptor', 'ram']) assert.deepEqual(R.faults(ship(id)).filter(t => /floats|shoots/.test(t)), [], id);
  has([{ do: 'move', path: 'bodies.cockpit', by: { z: 40 } }], /cockpit floats: [\d.]+ units from bodies\.main/); has([{ do: 'scale', path: 'bodies.cockpit', by: .5 }, { do: 'set', path: 'bodies.cockpit.offset', value: { x: 0, y: 0, z: 0 } }], /cockpit is .*inside/); has([{ do: 'set', path: 'bodies.cannon.offset', value: { x: 8, y: 40, z: 0 } }], /cannon shoots through/);
  assert.match(R.review(Code.edit(s, [{ do: 'set', path: 'size', value: 5 }])).improve.join(), /"size": /); assert.match((await run('review_ship', { name: 'Kit' })).improve.join(), /Only 2 parts.*cockpit/); assert.ok((await run('edit_ship', { name: 'Kit', changes: [{ do: 'move', path: 'bodies.cannon', by: { x: 60 } }] })).fix_first.join().includes('floats'));
});
test('stats for a role lie within those of the tier, and the cannons are scaled to them', () => {
  const R = require('../mcp/review'), S = [[100, 200, 20, 30], [150, 260, 30, 50], [300, 400, 60, 90]].map(([a, b, c, d]) => ({ stats: { shield: [a, b], mass: [a, a], speed: [400 - a, 420 - a] }, weapon: { dps: [c, d] } })), t = r => R.tune(ship('fighter'), S, r, 4).ship, dps = s => require('../model').build(s).guns.reduce((n, g) => n + g.damage[1] * g.number * g.rate, 0);
  const tank = t('tank'), fast = t('speedster'); assert.equal(tank.level, 4); assert.ok(tank.specs.shield.capacity[0] > fast.specs.shield.capacity[0] && tank.specs.ship.speed[0] < fast.specs.ship.speed[0] && tank.specs.ship.mass > fast.specs.ship.mass); assert.ok(dps(t('gunship')) > dps(tank)); assert.ok(Math.abs(dps(t('fighter')) - 50) <= 3, String(dps(t('fighter')))); for (const r of R.ROLES) assert.ok(t(r).specs.shield.capacity[0] >= 100);
  // the damage is moved until the ship wins half of its duels; here it wins more the more damage it has
  const even = R.level(t('gunship'), s => Math.min(1, dps(s) / 80)); assert.ok(Math.abs(even.won - .5) <= .08 && even.factor < 1 && Math.abs(dps(even.ship) - 40) < 7, JSON.stringify([even.won, even.factor])); assert.equal(R.level(t('tank'), () => .5).factor, 1);
});
test('it speaks the protocol over stdin and stdout', async () => {
  const p = spawn(process.execPath, ['mcp/server.js'], { env: { ...process.env, SHIP_STUDIO_DIR: dir } }), ask = [{ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } }, { method: 'notifications/initialized' }, { id: 2, method: 'tools/list' }, { id: 3, method: 'tools/call', params: { name: 'list_ships' } }, { id: 4, method: 'nope' }];
  let out = ''; p.stdout.on('data', d => { out += d; }); p.stdin.end(ask.map(m => JSON.stringify({ jsonrpc: '2.0', ...m })).join('\n') + '\nnot json\n'); assert.equal(await new Promise(ok => p.on('close', ok)), 0);
  const R = out.trim().split('\n').map(l => JSON.parse(l)), by = id => R.find(r => r.id === id); assert.equal(R.length, 5); assert.equal(by(1).result.protocolVersion, '2025-06-18'); assert.equal(by(2).result.tools.length, Server.TOOLS.length); assert.ok(by(3).result.content[0].text.includes('folder')); assert.equal(by(4).error.code, -32601); assert.equal(by(null).error.code, -32700);
  for (const t of by(2).result.tools) assert.ok(/^[a-z_]{1,64}$/.test(t.name) && t.description && t.inputSchema.type === 'object' && t.annotations, t.name);
});
test('the packed server holds every file it needs, and its manifest lists the tools', () => {
  const { bundle } = require('../build'), zip = bundle(), names = []; let at = 0; while (zip.readUInt32LE(at) === 0x04034b50) { const n = zip.readUInt16LE(at + 26); names.push(zip.toString('utf8', at + 30, at + 30 + n)); at += 30 + n + zip.readUInt32LE(at + 18); }
  const seen = new Set(), walk = f => { if (seen.has(f)) return; seen.add(f); assert.ok(names.includes(f), f); if (!f.startsWith('vendor/')) for (const m of fs.readFileSync(f, 'utf8').matchAll(/require\('(\.[^']+)'\)/g)) walk(path.posix.join(path.posix.dirname(f), m[1].replace(/(\.js)?$/, '.js'))); }; walk('mcp/server.js');
  for (const f of ['vendor/coffeescript.js', 'vendor/js2coffee.js', 'vendor/json5.min.js', 'mcp/how-to.md', 'mcp/site.json', 'manifest.json']) assert.ok(names.includes(f), f);
  assert.deepEqual(JSON.parse(fs.readFileSync('mcp/manifest.json', 'utf8')).tools.map(t => t.name), Server.TOOLS.map(t => t.name));
});
test('the ships of the game are read from the same places as in the Studio', () => {
  const html = fs.readFileSync('index.html', 'utf8'); for (const u of [Ships.INDEX_URL, Ships.PMGL_URL, Ships.ARCHIVE_URL, ...Object.entries(Ships.PMGL_FILE).map(([k, f]) => `${k}: '${f}'`)]) assert.ok(html.includes(u), u);
});
test('an update of the Studio program brings its server: a running one hands over, an older or damaged copy is not used', async () => {
  const at = path.join(dir, 'program'), put = (name, version, text) => { fs.mkdirSync(path.join(at, name, 'mcp'), { recursive: true }); fs.writeFileSync(path.join(at, name, 'mcp', 'server.js'), text); fs.writeFileSync(path.join(at, 'current.json'), JSON.stringify({ dir: name, version, program: '9.9.9' })); };
  const fake = v => `module.exports = { VERSION: '${v}', listed: [{ name: 'new_tool' }], answer: async m => ({ from: '${v}', method: m.method }) };`, p = spawn(process.execPath, ['mcp/server.js'], { env: { ...process.env, SHIP_STUDIO_HOME: at } }), got = []; let rest = '';
  p.stdout.on('data', d => { rest += d; const L = rest.split('\n'); rest = L.pop(); got.push(...L.map(l => JSON.parse(l))); });
  const ask = async (id, method, params) => { p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); for (let t = 0; t < 200 && !got.some(m => m.id === id); t++) await new Promise(ok => setTimeout(ok, 25)); return got.find(m => m.id === id).result; };
  try {
    assert.equal((await ask(1, 'initialize', {})).capabilities.tools.listChanged, true); put('old', '0.1.0', fake('0.1.0')); assert.ok((await ask(2, 'tools/list')).tools.length > 10, 'older'); put('bad', '9.0.0', 'nonsense('); assert.ok((await ask(3, 'tools/list')).tools.length > 10, 'damaged'); put('..', '9.0.0', fake('x')); assert.ok((await ask(4, 'tools/list')).tools.length > 10, 'outside');
    put('new', '9.0.0', fake('9.0.0')); assert.equal((await ask(5, 'tools/list')).from, '9.0.0'); assert.ok(got.some(m => m.method === 'notifications/tools/list_changed')); put('newer', '9.0.1', fake('9.0.1')); assert.equal((await ask(6, 'ping')).from, '9.0.1');
  } finally { p.kill(); }
});
