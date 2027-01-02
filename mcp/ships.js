// Where the MCP server keeps its ships (one .txt of ship editor code each, in a folder of the user) and where it reads the ships of the game from:
// the list from the Ship Index, the code live from the original source. Ships of the game belong to their authors and are only stored as a copy the user asked for.
const fs = require('fs'), path = require('path'), os = require('os');
const Parse = require('../parse.js'), Code = require('./code.js'), { home } = require('./current.js');

const OPENABLE = /\.(txt|js|json|coffee|ship)$/i, MOST = 2000;
const reserved = n => /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n);
const isDir = d => { try { return fs.statSync(d).isDirectory(); } catch (e) { return false; } }, isFile = f => { try { return fs.statSync(f).isFile(); } catch (e) { return false; } };
const clean = n => { const c = n.normalize('NFC').replace(/[^\p{L}\p{N} _.()-]/gu, '_').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80); return (reserved(c) ? '_' : '') + c; };
// A ship is a file, and its name is its path without ".txt": "Arrow", "Clan ships/Arrow", "My series/Tier 2/Arrow". There are two places: the folder of the AI's ships (dir), and the ship
// library of the Studio program, when that has told where it is (library.json in .starblast-ship-studio). New folders and series go into the library, so that the program shows them.
class Shelf {
  constructor(dir) { this.dir = path.resolve(dir || path.join(os.homedir(), 'Starblast Ships')); this.past = new Map(); this.mine = new Map(); this.kept = null; }
  library() {
    try { const d = JSON.parse(fs.readFileSync(path.join(home(), 'library.json'), 'utf8')).dir; return typeof d === 'string' && path.isAbsolute(d) && !/^[\\/]{2}/.test(d) && isDir(d) ? path.resolve(d) : null; } catch (e) { return null; }
  }
  roots() { const l = this.library(); return l && l !== this.dir ? [this.dir, l] : [this.dir]; }
  // the steps of a name: never out of the folder, and nothing hidden
  steps(name, what = 'ship') {
    const k = String(name == null ? '' : name).split(/[\\/]/).map(x => x.trim()).filter(Boolean); if (!k.length) throw new Error(`The ${what} needs a name.`);
    if (k.length > 8 || k.some(x => /^\./.test(x) || /[\x00-\x1f]/.test(x) || !clean(x))) throw new Error(`"${name}" is not a name: use plain names, with / between a folder and what is in it.`); return k;
  }
  // -> the path of what is there under this name, or of where it will be
  find(k, there, end = '') {
    const ask = k.every(x => !/[<>:"|?*]/.test(x) && !/[. ]$/.test(x)) ? [k, k.map(clean)] : [k.map(clean)];
    for (const r of this.roots()) for (const q of ask) { const f = path.join(r, ...q) + end; if (there(f)) return f; }
    const q = k.map(clean), l = this.library(), base = (q.length > 1 || !end) && l && !isDir(path.join(this.dir, q[0])) ? l : this.dir; return path.join(base, ...q) + end;
  }
  file(name) { const k = this.steps(name); k[k.length - 1] = k[k.length - 1].replace(/\.txt$/i, ''); return this.find(k, isFile, '.txt'); }
  folder(name) { return this.find(this.steps(name, 'folder'), isDir); }
  // the name of a file or folder, as the tools take it
  nameOf(f) { const L = this.roots().map(r => path.relative(r, f)).filter(q => q && !q.startsWith('..') && !path.isAbsolute(q)).sort((a, b) => a.length - b.length); return (L.length ? L[0].split(path.sep).join('/') : path.basename(f)).replace(/\.txt$/i, ''); }      // (one of the two may be inside the other)
  has(name) { return isFile(this.file(name)); }
  // every ship and folder, or those in one folder
  list(folder) {
    const ships = [], folders = [], seen = new Set();
    const go = (dir, depth) => {
      let L = []; try { L = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) {}
      for (const d of L.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
        if (d.name.startsWith('.') || ships.length >= MOST) continue; const f = path.join(dir, d.name), name = this.nameOf(f); if (seen.has(f)) continue; seen.add(f);
        if (d.isDirectory()) { if (depth < 8) { folders.push({ name, dir: f }); go(f, depth + 1); } } else if (/\.txt$/i.test(d.name)) ships.push({ name, changed: fs.statSync(f).mtime.toISOString().slice(0, 16).replace('T', ' ') + ' UTC' });
      }
    };
    if (folder) { const d = this.folder(folder); if (!isDir(d)) throw new Error(`There is no folder "${folder}".`); go(d, 1); } else for (const r of this.roots()) go(r, 0); return { ships, folders };
  }
  names() { return this.list().ships; }
  load(name) {
    const f = this.file(name); if (!isFile(f)) { const N = this.names().map(s => s.name), last = String(name).split('/').pop().toLowerCase(), near = N.filter(n => n.split('/').pop().toLowerCase() === last); throw new Error(`There is no ship "${name}". ${near.length ? 'Do you mean ' + near.slice(0, 8).join(', ') + '?' : 'Ships: ' + (N.slice(0, 30).join(', ') + (N.length > 30 ? ' ... (list_ships)' : '') || 'none yet (start_ship or write_ship makes one)')}`); }
    return Code.read(fs.readFileSync(f, 'utf8'));
  }
  // the text before the change is kept for undo, as long as the server runs
  save(name, ship) {
    const f = this.file(name), old = isFile(f) ? fs.readFileSync(f, 'utf8') : null; fs.mkdirSync(path.dirname(f), { recursive: true }); this.keep(f, old);
    const P = this.past.get(f) || []; this.past.set(f, P); P.push(old); if (P.length > 50) P.shift(); this.put(f, Code.write(ship)); return f;
  }
  // code that the user has written by hand (with comments, calculations ...) would be lost in the code written here: a copy of it goes into the hidden folder .before-ai beside the ship
  keep(f, old) {
    this.kept = null; if (old === null || this.mine.get(f) === old) return; try { if (Code.write(Code.read(old)).trim() === old.trim()) return; } catch (e) {}
    const d = path.join(path.dirname(f), '.before-ai'); fs.mkdirSync(d, { recursive: true }); this.kept = path.join(d, path.basename(f, '.txt') + ' ' + new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-') + '.txt'); fs.writeFileSync(this.kept, old);
  }
  put(f, text) { const t = f + '.new'; fs.writeFileSync(t, text); fs.renameSync(t, f); this.mine.set(f, text); }
  before(name) { const P = this.past.get(this.file(name)); return P && P.length && P[P.length - 1] !== null ? Code.read(P[P.length - 1]) : null; }
  undo(name) { const f = this.file(name), P = this.past.get(f); if (!P || !P.length || P[P.length - 1] === null) throw new Error(`There is nothing to undo for "${name}" (changes are remembered while this server runs).`); this.keep(f, isFile(f) ? fs.readFileSync(f, 'utf8') : null); this.put(f, P.pop()); return this.load(name); }
  // a ship file gets another place or name; its versions for undo go with it. Nothing is ever replaced.
  move(from, to) {
    if (fs.existsSync(to) && from.toLowerCase() !== to.toLowerCase()) throw new Error(`There is already something at "${this.nameOf(to)}". Choose another name.`); fs.mkdirSync(path.dirname(to), { recursive: true });
    try { fs.renameSync(from, to); } catch (e) { if (e.code !== 'EXDEV') throw e; fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL); fs.unlinkSync(from); }
    for (const M of [this.past, this.mine]) if (M.has(from)) { M.set(to, M.get(from)); M.delete(from); } return to;
  }
}

/* ----- folders ----- */
// How a folder looks in the library of the program: a colour and an icon, kept in the folder itself (STYLE_FILE in library.js of the program)
const ICONS = ['folder', 'ship', 'rocket', 'star', 'flag', 'shield', 'bolt', 'cube', 'wrench', 'crown', 'target', 'gem'], STYLE = '.shipfolder.json';
function dress(dir, look) {
  const f = path.join(dir, STYLE); let o = {}; try { o = JSON.parse(fs.readFileSync(f, 'utf8')) || {}; } catch (e) {}
  if (look.color !== undefined) { if (!/^#[0-9a-f]{6}$/i.test(look.color)) throw new Error('The color of a folder must be written like "#40a0ff".'); o.color = look.color.toLowerCase(); } if (look.icon !== undefined) { o.icon = look.icon; delete o.image; } fs.writeFileSync(f, JSON.stringify(o));
}

/* ----- the ships of the game (the same places as Find ship in the Studio's index.html) ----- */
const INDEX_URL = 'https://4330cfheliochrome.github.io/starblast-ship-index/ships.json';
const PMGL_URL = 'https://raw.githubusercontent.com/pmgl/starblast-modding/master/mods/', ARCHIVE_URL = 'https://bhpsngum.github.io/starblast/mods/modsinfo.json';
const PMGL_FILE = { vanilla: 'vanilla.js', mcst: 'mcst.js', nautic: 'nauticseries.js', useries: 'useries.js', alien: 'alienintrusion.js', kest: 'kest.js',
  ctf: 'capture_the_flag.js', dtm: 'destroy_the_mothership.js', sdc: 'dueling_championship.js', src: 'racing_championship.js', racing: 'racing.js',
  escalation: 'escalation.js', rumble: 'rumble.js', megarumble: 'mega_rumble.js', strawberry: 'strawberry.js', prototypes: 'prototypes.js' };
const squash = n => String(n).toLowerCase().replace(/[^a-z0-9]/g, '');
const kept = new Map();                                        // what was read, for as long as the server runs; a failed read is tried again
function once(url, how) { if (!kept.has(url)) kept.set(url, get(url).then(how).catch(e => { kept.delete(url); throw e; })); return kept.get(url); }
async function get(url) { let r; try { r = await fetch(url, { signal: AbortSignal.timeout(20000) }); } catch (e) { throw new Error(`${new URL(url).host} cannot be reached (${e.cause && e.cause.code || e.message}).`); } if (!r.ok) throw new Error(`${new URL(url).host} answered HTTP ${r.status}.`); return r; }
const script = url => once(url, async r => { const m = new Map(); for (const o of Parse.scriptShips(await r.text())) if (!m.has(squash(o.name))) m.set(squash(o.name), o); if (!m.size) throw new Error('no ships in the script'); return m; });
const list = () => once(INDEX_URL, async r => (await r.json()).sets.flatMap(st => st.ships.filter(s => s.code !== false).map(s => ({ name: s.name, id: s.id, tier: s.tier, set: st.id, setName: st.name, archive: st.archive, src: s.src, stats: s.stats, weapon: s.weapon }))));

async function search(query = '', tier) {
  const words = String(query).toLowerCase().split(/\s+/).filter(Boolean), first = words.join(' ');
  return (await list()).filter(x => (tier === undefined || x.tier === tier) && words.every(w => (x.name + ' ' + x.setName).toLowerCase().includes(w)))
    .sort((a, b) => (b.name.toLowerCase() === first) - (a.name.toLowerCase() === first) || (b.set === 'vanilla') - (a.set === 'vanilla') || a.tier - b.tier || a.name.localeCompare(b.name));
}
const armed = o => !!(o.lasers || Object.values(o.bodies || {}).some(b => b && b.laser) || Parse.viewLasers(o));
// the code of a ship of the Ship Index, by its name ("Fly", or "Fly (Vanilla)" when several sets have it) -> { ship, from }
async function fetchShip(name) {
  const m = /^(.*?)\s*(?:\(([^)]*)\))?$/.exec(String(name).trim()), all = await list(), same = q => all.filter(x => squash(x.name) === squash(q));
  let hit = same(name); if (!hit.length && m[2]) hit = same(m[1]).filter(x => squash(x.setName) === squash(m[2]) || x.set === squash(m[2]));
  const x = hit.find(q => q.set === 'vanilla') || hit[0]; if (!x) { const near = (await search(name)).slice(0, 8).map(q => `${q.name} (${q.setName})`); throw new Error(`The Ship Index has no ship "${name}".${near.length ? ' Similar: ' + near.join(', ') : ' find_ships searches it.'}`); }
  const keys = [squash(x.name), squash(x.id || x.name)], pick = s => s.get(keys[0]) || s.get(keys[1]), from = `${x.name} (${x.setName})`;
  for (const f of new Set([PMGL_FILE[x.set], 'vanilla.js'].filter(Boolean))) { try { const o = pick(await script(PMGL_URL + f)); if (o && !(x.src && !armed(o))) return { ship: Code.tidy(o), from }; } catch (e) { /* the next source */ } }
  let raw = x.src;
  if (!raw && x.archive) { const mod = (await once(ARCHIVE_URL, r => r.json())).find(q => q.name === x.archive), g = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/(?:blob|tree)\/(.+)$/.exec((mod && mod.link && mod.link.url) || ''); if (g) raw = `https://raw.githubusercontent.com/${g[1]}/${g[2]}/${g[3]}`; }
  if (!raw || !/^https:\/\//.test(raw)) throw new Error(`The code of ${from} cannot be read.`);
  const o = pick(await script(raw)); if (!o) throw new Error(`${from} is not in its mod's script any more.`); return { ship: Code.tidy(o), from };
}
// the lowest and highest stats of the vanilla ships of a tier: what is usual there
async function usual(tier) {
  const S = (await list()).filter(x => x.set === 'vanilla' && x.tier === tier && x.stats); if (!S.length) return null;
  const span = f => { const V = S.map(f).filter(v => v && v.every(Number.isFinite)); return V.length ? `${Math.min(...V.map(v => v[0]))}-${Math.max(...V.map(v => v[0]))} / ${Math.min(...V.map(v => v[1]))}-${Math.max(...V.map(v => v[1]))}` : null; };
  const out = { ships: S.map(x => x.name).join(', ') }; for (const k of Object.keys(S[0].stats)) out[k] = span(x => x.stats[k]); out.damage_per_second = span(x => x.weapon && x.weapon.dps); return out;
}
module.exports = { Shelf, OPENABLE, ICONS, dress, clean, isDir, isFile, search, fetchShip, usual, get, PMGL_FILE, INDEX_URL, PMGL_URL, ARCHIVE_URL };
