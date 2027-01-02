const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../gamemode.js'), E = require('../ship-edit.js');

const ship = (name, level, model, next) => ({ name, level, model, size: 1, specs: {}, ...(next ? { next } : {}), bodies: { main: { section_segments: 8, offset: { x: 0, y: 0, z: 0 }, position: { x: [0, 0], y: [-50, 50], z: [0, 0] }, width: [10, 10], height: [10, 10], texture: [1] } } });
const run = code => { const o = {}; new Function(code).call(o); return o; }, mod = (mode, set, L) => run(E.modCode(L, 'My */ series\nx', G.writer(mode, set)));
const TREE = [ship('A', 1, 1, [201]), ship('B', 2, 1), ship('C', 2, 2), ship('D', 3, 1), ship('E', 3, 2), ship('E', 3, 3), ship('F', 3, 4)];

test('every mode gives a script that runs, with all ships and the values of the documentation', () => {
  const want = { survival: ['survival', 60, 100], team: ['team', 70, 80], invasion: ['invasion', 6, 30], deathmatch: ['deathmatch', 20, 20], battleroyale: ['battleroyale', 30, 80], free: ['', 40, 60] };
  for (const m of G.MODES) {
    const o = mod(m.id, {}, TREE), q = o.options; assert.deepEqual([q.root_mode, q.max_players, q.map_size], want[m.id], m.id); assert.equal(q.reset_tree, true); assert.deepEqual(q.ships.map(s => JSON.parse(s).typespec.code), [101, 201, 202, 301, 302, 303, 304]);
    assert.deepEqual(JSON.parse(q.ships[0]).typespec.next, [201]); assert.ok(!('starting_ship' in q)); o.tick({ step: 60 }); for (const name of ['ship_destroyed', 'ui_component_clicked', 'x']) o.event({ name }, {}); assert.equal('ship_groups' in q, m.id === 'deathmatch');
  }
});
test('a series that ends early: its last tier is the highest one and starts survival mode', () => {
  const q = mod('survival', {}, TREE).options; assert.equal(q.survival_level, 3); assert.equal(q.max_level, 3); assert.equal(mod('team', {}, TREE).options.friendly_colors, 3); assert.ok(!('survival_level' in mod('team', {}, TREE).options));
});
test('options: limits, other modes, standard values', () => {
  assert.deepEqual(G.clean('team', { max_players: 900, map_size: 51, station_size: 2, survival_time: 5, hues: '0, 400 x 200', evil: 1, map_name: ' a\nb ', speed_mod: '1,5', radar_zoom: 3, lives: 'x' }), { map_name: 'a b', max_players: 240, map_size: 52, hues: [0, 40, 200], speed_mod: 1.5 });
  const q = mod('free', { asteroids: false, mines_destroy_delay: 10, soundtrack: 'none', map_id: 0, map_name: 'x" }; alert(1); //' }, TREE).options; assert.equal(q.custom_map, ''); assert.equal(q.mines_destroy_delay, 600); assert.equal(q.soundtrack, ''); assert.equal(q.map_id, 0); assert.equal(q.map_name, 'x" }; alert(1); //');
  assert.deepEqual(G.game({ mode: 'nope', set: 3 }), { mode: 'survival', set: {} }); assert.ok(G.problems('team', { hues: '1 2' }, [{ code: 101, level: 1 }]).length);
});
test('the first ship: another one, or a choice of a tier', () => {
  assert.equal(mod('team', { start: '202' }, TREE).options.starting_ship, 202); const q = mod('survival', { start: 'tier:2' }, TREE).options; assert.deepEqual([q.choose_ship, q.starting_ship], [[201, 202], 201]); assert.ok(!('choose_ship' in mod('deathmatch', { start: 'tier:2' }, TREE).options));
});
test('without a ship 101 a placeholder is added, and the game starts with the first real ship', () => {
  const q = mod('survival', {}, TREE.slice(3)).options; assert.equal(q.starting_ship, 301); const L = q.ships.map(s => JSON.parse(s)); assert.deepEqual(L.map(s => s.typespec.code), [301, 302, 303, 304, 101]); assert.deepEqual(L[4].typespec.next, []); assert.ok(L[4].typespec.radius > 0);
  const k = mod('team', { reset_tree: false }, TREE.slice(3)).options; assert.equal(k.ships.length, 4); assert.equal(k.reset_tree, false);
  const one = run(E.modCode(ship('Solo', 6, 5), '', G.writer('deathmatch', {}))).options; assert.deepEqual(one.ship_groups, [['Solo']]); assert.equal(one.ships.length, 2);
});
test('deathmatch: ships of one tier in groups of two or three, by names that are not used twice', () => {
  const q = mod('deathmatch', {}, TREE).options; assert.deepEqual(q.ship_groups, [['D', 'E'], ['E 2', 'F']]); assert.deepEqual(q.ships.map(s => JSON.parse(s).typespec.name), ['A', 'B', 'C', 'D', 'E', 'E 2', 'F']);
  assert.deepEqual(mod('deathmatch', { tiers: [2, 7] }, TREE).options.ship_groups, [['B', 'C']]); assert.deepEqual(mod('deathmatch', {}, TREE.slice(0, 3)).options.ship_groups, [['A'], ['B', 'C']]);
});
