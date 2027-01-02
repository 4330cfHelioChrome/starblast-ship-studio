// Writes the site to dist/: the page, its scripts, styles, fonts and images. There is no data to fetch and nothing to compile:
// the build only copies files and adds a version to the script and style links so browsers never run a stale copy.
const fs = require('fs');
const path = require('path');

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    e.isDirectory() ? copyDir(a, b) : fs.copyFileSync(a, b);
  }
}

function table(file) {
  return new Map(fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => [l.slice(0, l.indexOf('|')), l.slice(l.indexOf('|') + 1)]));
}
function langScript() {
  const keys = table('lang/keys.txt'), dicts = {};
  for (const f of fs.readdirSync('lang').filter(f => /^[a-z]{2}\.txt$/.test(f))) {
    const d = dicts[f.slice(0, 2)] = {};
    for (const [id, out] of table('lang/' + f)) if (keys.has(id) && out) d[keys.get(id)] = out;
  }
  return 'window.I18N_DICTS = ' + JSON.stringify(dicts) + ';\n';
}

// The MCP server as one file for Claude Desktop (.mcpb: a zip with manifest.json) or for anyone who wants it without the repository: mcp/ and the files of the Studio it uses.
// The preview is built in a folder of this name (.github/workflows/pages.yml); its server opens ships in the preview.
const SITE = 'https://4330cfheliochrome.github.io/starblast-ship-studio/' + (path.basename(process.cwd()) === 'preview-src' ? 'preview/' : '');
function bundle() {
  const manifest = JSON.parse(fs.readFileSync('mcp/manifest.json', 'utf8')), files = { 'manifest.json': JSON.stringify(manifest, null, 2), 'mcp/site.json': JSON.stringify({ url: SITE, version: manifest.version }) };
  for (const f of [...fs.readdirSync('mcp').filter(f => /\.(js|md)$/.test(f)).map(f => 'mcp/' + f), 'model.js', 'parse.js', 'textures.js', 'livery.js', 'ship-edit.js', 'templates.js', 'flight.js', 'aliens.js', 'gems.js', 'duel.js', 'series.js', 'gamemode.js',
    'vendor/coffeescript.js', 'vendor/js2coffee.js', 'vendor/json5.min.js', 'vendor/LICENSE-coffeescript.txt', 'vendor/LICENSE-js2coffee.txt', 'vendor/LICENSE-json5.md', 'LICENSE']) files[f] = fs.readFileSync(f);
  return zip(files);
}
// a zip file of { name: content }, with a fixed date so that the same files give the same zip
function zip(files) {
  const zlib = require('zlib'), T = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), crc = b => { let c = 0xffffffff; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const out = [], list = []; let at = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.from(content), data = zlib.deflateRawSync(raw, { level: 9 }), n = Buffer.from(name), h = Buffer.alloc(26);       // version, flags, method, time, date, crc, sizes, length of the name
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(0x5c21, 8); h.writeUInt32LE(crc(raw), 10); h.writeUInt32LE(data.length, 14); h.writeUInt32LE(raw.length, 18); h.writeUInt16LE(n.length, 22);
    const tail = Buffer.alloc(14); tail.writeUInt32LE(at, 10); out.push(Buffer.from('PK\x03\x04'), h, n, data); list.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), h, tail, n); at += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(list), end = Buffer.alloc(22), count = Object.keys(files).length; end.write('PK\x05\x06', 'latin1'); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...out, dir, end]);
}

// For search engines: a list of the pages (sitemap.xml), and in every guide its address, its other languages and a short description (the first lines of its lead)
function indexing(dir) {
  const guides = fs.readdirSync(dir).filter(f => /^guide(-[a-z]{2})?\.html$/.test(f)).sort(), lang = f => f.slice(6, 8).replace(/[^a-z]/g, '') || 'en';
  const others = guides.map(g => `<link rel="alternate" hreflang="${lang(g)}" href="${SITE}${g}">`).join('');
  for (const g of guides) {
    const p = path.join(dir, g), html = fs.readFileSync(p, 'utf8'), lead = /<p class="lead">([\s\S]*?)<\/p>/.exec(html), text = (lead ? lead[1] : '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().replace(/"/g, '&quot;');
    fs.writeFileSync(p, html.replace('</title>', `</title>\n<meta name="description" content="${text.length > 160 ? text.slice(0, text.lastIndexOf(' ', 157)) + '…' : text}"><link rel="canonical" href="${SITE}${g}">${others}`));
  }
  fs.writeFileSync(path.join(dir, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ['', 'download.html', ...guides].map(f => `<url><loc>${SITE}${f}</loc></url>`).join('\n') + '\n</urlset>\n');
}

function main() {
  fs.rmSync('dist', { recursive: true, force: true });
  fs.mkdirSync('dist', { recursive: true });
  const version = Date.now().toString(36);
  let html = fs.readFileSync('index.html', 'utf8');
  for (const f of ['style.css', 'model.js', 'parse.js', 'textures.js', 'livery.js', 'editor.js', 'ship-edit.js', 'templates.js', 'gif.js', 'dock.js', 'flight.js', 'aliens.js', 'pods.js', 'duel.js', 'arms.js', 'gems.js', 'signs.js', 'series.js', 'series-tree.js', 'sets.js', 'gamemode.js', 'mods.js', 'modes.js', 'arcade.js', 'freecam.js', 'match.js', 'match-ui.js', 'flight-hud.js', 'workspace.js', 'aibuild.js', 'ui.js', 'i18n.js']) {
    const link = new RegExp(`(href|src)="${f.replace('.', '\\.')}"`);
    if (!link.test(html)) throw new Error(`index.html does not link ${f}`);
    html = html.replace(link, `$1="${f}?v=${version}"`);
    fs.copyFileSync(f, path.join('dist', f));
  }
  // lang.js: the dictionaries of i18n.js, made from lang/keys.txt (id|English) and lang/<code>.txt (id|translation)
  fs.writeFileSync('dist/lang.js', langScript());
  html = html.replace('src="lang.js"', `src="lang.js?v=${version}"`);
  fs.writeFileSync('dist/index.html', html);
  for (const g of fs.readdirSync('.').filter(f => /^guide(-[a-z]{2})?\.html$/.test(f))) fs.copyFileSync(g, path.join('dist', g));       // the guide (and its translations): pages of their own
  fs.copyFileSync('download.html', 'dist/download.html');                              // the page where the program can be downloaded
  copyDir('vendor', 'dist/vendor');
  copyDir('images', 'dist/images');
  if (fs.existsSync('guide-img')) copyDir('guide-img', 'dist/guide-img');                // the pictures of the guide
  fs.writeFileSync('dist/ship-studio.mcpb', bundle());                                  // the MCP server as one file (see mcp/)
  // the preview (/preview/, the dev branch) has a yellow tab icon, to tell its tabs from the released site's
  const icon = '<link rel="icon" href="images/favicon.svg" type="image/svg+xml">';
  for (const f of fs.readdirSync('dist').filter(f => f.endsWith('.html'))) {
    const p = path.join('dist', f);
    fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(icon, icon + "<script>if (location.pathname.includes('/preview/')) document.querySelector('link[rel=icon]').href = 'images/favicon-preview.svg';</script>"));
  }
  indexing('dist');
  console.log('Wrote dist/ (version ' + version + ')');
}

if (require.main === module) main();
module.exports = { main, table, bundle, zip };
