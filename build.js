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

function main() {
  fs.rmSync('dist', { recursive: true, force: true });
  fs.mkdirSync('dist', { recursive: true });
  const version = Date.now().toString(36);
  let html = fs.readFileSync('index.html', 'utf8');
  for (const f of ['style.css', 'model.js', 'parse.js', 'textures.js', 'editor.js', 'ship-edit.js', 'templates.js', 'gif.js', 'dock.js', 'flight.js', 'aliens.js', 'pods.js', 'duel.js', 'arms.js', 'gems.js', 'workspace.js', 'ui.js', 'i18n.js']) {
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
  // the preview (/preview/, the dev branch) has a yellow tab icon, to tell its tabs from the released site's
  const icon = '<link rel="icon" href="images/favicon.svg" type="image/svg+xml">';
  for (const f of fs.readdirSync('dist').filter(f => f.endsWith('.html'))) {
    const p = path.join('dist', f);
    fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(icon, icon + "<script>if (location.pathname.includes('/preview/')) document.querySelector('link[rel=icon]').href = 'images/favicon-preview.svg';</script>"));
  }
  console.log('Wrote dist/ (version ' + version + ')');
}

if (require.main === module) main();
module.exports = { main, table };
