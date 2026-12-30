// Where the MCP server keeps its ships (one .txt of ship editor code each, in a folder of the user) and where it reads the ships of the game from:
// the list from the Ship Index, the code live from the original source. Ships of the game belong to their authors and are only stored as a copy the user asked for.
const fs = require('fs'), path = require('path'), os = require('os');
const Parse = require('../parse.js'), Code = require('./code.js');

class Shelf {
  constructor(dir) { this.dir = path.resolve(dir || path.join(os.homedir(), 'Starblast Ships')); this.past = new Map(); }
  // a name is one file in the folder, never a path: letters, digits, spaces and - _ . ( ) stay
  file(name) {
    const n = String(name == null ? '' : name).normalize('NFC').replace(/[^\p{L}\p{N} _.()-]/gu, '_').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80);
    if (!n) throw new Error('The ship needs a name.'); return path.join(this.dir, (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n) ? '_' : '') + n + '.txt');
  }
  has(name) { return fs.existsSync(this.file(name)); }
  names() { try { return fs.readdirSync(this.dir).filter(f => f.endsWith('.txt')).map(f => ({ name: f.slice(0, -4), changed: fs.statSync(path.join(this.dir, f)).mtime.toISOString().slice(0, 16).replace('T', ' ') + ' UTC' })); } catch (e) { return []; } }
  load(name) { const f = this.file(name); if (!fs.existsSync(f)) throw new Error(`There is no ship "${name}" in ${this.dir}. Ships: ${this.names().map(s => s.name).join(', ') || 'none yet (start_ship or write_ship makes one)'}`); return Code.read(fs.readFileSync(f, 'utf8')); }
  // the text before the change is kept for undo, as long as the server runs
  save(name, ship) {
    const f = this.file(name); fs.mkdirSync(this.dir, { recursive: true }); const P = this.past.get(f) || []; this.past.set(f, P); P.push(fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null); if (P.length > 50) P.shift();
    this.put(f, Code.write(ship)); return f;
  }
  put(f, text) { const t = f + '.new'; fs.writeFileSync(t, text); fs.renameSync(t, f); }
  before(name) { const P = this.past.get(this.file(name)); return P && P.length && P[P.length - 1] !== null ? Code.read(P[P.length - 1]) : null; }
  undo(name) { const f = this.file(name), P = this.past.get(f); if (!P || !P.length || P[P.length - 1] === null) throw new Error(`There is nothing to undo for "${name}" (changes are remembered while this server runs).`); this.put(f, P.pop()); return this.load(name); }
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
module.exports = { Shelf, search, fetchShip, usual, get, PMGL_FILE, INDEX_URL, PMGL_URL, ARCHIVE_URL };
