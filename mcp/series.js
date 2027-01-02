// Ship series for the MCP server: a folder with a folder for every tier, as the Series window of the Studio program has them. The order and the upgrades are kept in the folder itself
// (.shipseries.json: { "order": ["Tier 1/Fly.txt"], "next": { "Tier 1/Fly.txt": ["Tier 2/Delta.txt"] or "game" (as the game chooses) }, "game": { "mode", "set" } (the mode of its mod) }). The program does the same in its own series.js: change both together.
// The rules (numbers, upgrades, problems) are SeriesCore of the Studio.
const fs = require('fs'), path = require('path');
const C = require('../series.js'), G = require('../gamemode.js'), Code = require('./code.js'), { OPENABLE, clean, isDir, isFile } = require('./ships.js');
const FILE = '.shipseries.json', slash = p => p.split(path.sep).join('/'), stem = f => path.basename(f, path.extname(f)), low = s => String(s).toLowerCase();
const isSeries = d => isFile(path.join(d, FILE));
const entries = d => { try { return fs.readdirSync(d, { withFileTypes: true }).filter(x => !x.name.startsWith('.')); } catch (e) { return []; } };

function plan(dir) {
  let o = {}; try { o = JSON.parse(fs.readFileSync(path.join(dir, FILE), 'utf8')) || {}; } catch (e) {}
  const ids = a => (Array.isArray(a) ? a.filter(x => typeof x === 'string') : []), next = {}; if (o.next && typeof o.next === 'object') for (const k of Object.keys(o.next)) { if (Array.isArray(o.next[k])) next[k] = ids(o.next[k]); else if (o.next[k] === 'game') next[k] = 'game'; }
  const g = o.game; return { order: ids(o.order), next, ...(g && typeof g === 'object' && typeof g.mode === 'string' ? { game: G.game(g) } : {}) };
}
const write = (dir, p) => { const f = path.join(dir, FILE); fs.writeFileSync(f + '.new', JSON.stringify(p, null, 1)); fs.renameSync(f + '.new', f); };
// the series in which a file is, or null
function around(file) { for (let d = path.dirname(file), up; (up = path.dirname(d)) !== d; d = up) if (isSeries(d)) return d; return null; }
function folder(shelf, name) { const d = shelf.folder(name); if (isDir(d) && isSeries(d)) return d; const all = list(shelf); throw new Error(`There is no series "${name}". Series: ${all.join(', ') || 'none yet (make_series makes one)'}`); }
const list = shelf => shelf.list().folders.filter(f => isSeries(f.dir)).map(f => f.name);
function tierDir(dir, tier) { tier = Math.round(tier); const d = entries(dir).find(x => x.isDirectory() && C.tierOf(x.name) === tier), full = path.join(dir, d ? d.name : 'Tier ' + tier); fs.mkdirSync(full, { recursive: true }); return full; }

// every ship of the series in order, with its number and its upgrades (see arrange in SeriesCore); ships in the folder itself go by the tier in their code
function read(dir) {
  const ships = [], take = (d, tier) => {
    for (const x of entries(d)) if (x.isFile() && OPENABLE.test(x.name)) {
      const f = path.join(d, x.name), s = { id: slash(path.relative(dir, f)), tier, name: stem(x.name), file: f };
      try { s.ship = Code.read(fs.readFileSync(f, 'utf8')); s.own = { name: s.ship.name, level: s.ship.level, model: s.ship.model, next: s.ship.next }; } catch (e) { s.error = e.message; } ships.push(s);
    }
  };
  take(dir, 0); for (const d of entries(dir)) if (d.isDirectory() && C.tierOf(d.name)) take(path.join(dir, d.name), C.tierOf(d.name)); return C.arrange(ships, plan(dir));
}
// one ship of the series by its name, its number or its path in the series
function pick(all, who) {
  const w = low(who).replace(/^\s+|\s+$/g, ''), hit = f => { const L = all.filter(f); return L.length ? L : null; }, L = hit(s => low(s.id) === w || low(s.id.replace(OPENABLE, '')) === w) || hit(s => low(s.name) === w) || hit(s => String(s.code) === w) || [];
  if (L.length === 1) return L[0]; throw new Error(L.length ? `"${who}" is not clear: ${L.map(s => s.id.replace(OPENABLE, '')).join(' or ')}.` : `The series has no ship "${who}". Ships: ${all.map(s => s.name).join(', ') || 'none'}`);
}
const fill = ([t, ...v]) => t.replace(/\{(\d)\}/g, (m, i) => v[i]), problems = all => C.problems(all).map(fill);

function make(shelf, name) {
  const dir = shelf.folder(name); if (fs.existsSync(dir)) throw new Error(`There is already a folder "${name}".`); if (around(path.join(dir, 'x')) || around(dir)) throw new Error('A series cannot be inside another series.');
  for (let t = 1; t <= C.TIERS; t++) fs.mkdirSync(path.join(dir, 'Tier ' + t), { recursive: true }); write(dir, { order: [], next: {} }); return dir;
}
// a file of a series was moved or renamed: its order and upgrades follow. `to` may be outside (then it is taken out)
function moved(dir, from, to) {
  const p = plan(dir), a = slash(path.relative(dir, from)), b = to && around(to) === dir ? slash(path.relative(dir, to)) : null, m = L => L.map(x => (x === a ? b : x)).filter(Boolean), next = {}; for (const k of Object.keys(p.next)) { const n = k === a ? b : k; if (n) next[n] = p.next[k] === 'game' ? 'game' : m(p.next[k]); } write(dir, { ...p, order: m(p.order), next });
}
const free = (d, name) => { let f = path.join(d, name + '.txt'); for (let n = 2; fs.existsSync(f); n++) f = path.join(d, `${name} (${n}).txt`); return f; };
// a copy of a ship goes into the folder of its tier
function add(shelf, dir, ship, tier, name) { const t = tier || (ship.level >= 1 && ship.level <= C.TIERS ? Math.round(ship.level) : 1), f = free(tierDir(dir, t), clean(String(name).split('/').pop()) || 'Ship'); shelf.put(f, Code.write({ ...ship, level: t })); return f; }

const order = (dir, files) => write(dir, { ...plan(dir), order: files.map(f => slash(path.relative(dir, f))) });

/* ----- changes ----- */
// Each change: what it does to the files and the plan; returns [from, to] when a file got another place
const DO = {
  move: (shelf, dir, c) => { const s = pick(read(dir), c.ship); if (!c.tier) throw new Error('"move" needs a tier.'); const d = tierDir(dir, c.tier); if (path.dirname(s.file) === d) return null; const to = free(d, s.name); shelf.move(s.file, to); moved(dir, s.file, to); return [s.file, to]; },
  place: (shelf, dir, c) => {
    const all = read(dir), s = pick(all, c.ship), row = all.filter(x => x.level === s.level && x !== s); if (!c.position || c.position > row.length + 1) throw new Error(`"place" needs a position from 1 to ${row.length + 1}.`);
    row.splice(Math.round(c.position) - 1, 0, s); const p = plan(dir); write(dir, { ...p, order: [...all.filter(x => x.level !== s.level), ...row].map(x => x.id) }); return null;
  },
  upgrades: (shelf, dir, c) => {
    const all = read(dir), s = pick(all, c.ship), p = plan(dir); if (c.to === undefined) { p.next[s.id] = 'game'; write(dir, p); return null; }
    if (c.to.length > 2) throw new Error('A ship has at most two upgrades.'); p.next[s.id] = c.to.map(n => pick(all, n).id).filter(id => id !== s.id); write(dir, p); return null;
  },
  take_out: (shelf, dir, c) => { const s = pick(read(dir), c.ship), to = free(path.dirname(dir), s.name); shelf.move(s.file, to); moved(dir, s.file, null); return [s.file, to]; },
};
// writes tier, number and upgrades into the code of the ships whose code says something else
function numbers(shelf, dir) { const all = read(dir), out = []; for (const s of all) if (!s.error && /\.txt$/i.test(s.file)) { const o = C.finish(s.ship, s, all); if (s.wrong || JSON.stringify(o.next) !== JSON.stringify(s.ship.next)) { shelf.save(shelf.nameOf(s.file), o); out.push(s.name); } } return out; }
// the mode of the mod and its options: those given here, else those kept with the series (which the Series window shows too). -> { mode, set, ignored: [names that are no options of the mode] }
function gameMode(dir, mode, options) {
  const p = plan(dir), had = p.game || { mode: 'survival', set: {} }, m = mode || had.mode, given = options || {}, know = new Set([...G.fields(m).map(f => f.key), 'start', 'tiers']), g = G.game({ mode: m, set: { ...(m === had.mode ? had.set : {}), ...given } });
  if (mode || options) write(dir, { ...p, game: g }); return { ...g, ignored: Object.keys(given).filter(k => !know.has(k)) };
}
const game = all => all.filter(s => !s.error).map(s => C.finish(s.ship, s, all));
module.exports = { FILE, TIERS: C.TIERS, tierOf: C.tierOf, isSeries, around, folder, list, read, pick, problems, make, add, order, moved, numbers, game, gameMode, DO };
