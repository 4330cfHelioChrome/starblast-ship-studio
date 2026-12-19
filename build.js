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

function main() {
  fs.rmSync('dist', { recursive: true, force: true });
  fs.mkdirSync('dist', { recursive: true });
  const version = Date.now().toString(36);
  let html = fs.readFileSync('index.html', 'utf8');
  for (const f of ['style.css', 'model.js', 'parse.js', 'textures.js', 'editor.js', 'ship-edit.js', 'templates.js', 'gif.js', 'dock.js', 'workspace.js', 'ui.js']) {
    const link = new RegExp(`(href|src)="${f.replace('.', '\\.')}"`);
    if (!link.test(html)) throw new Error(`index.html does not link ${f}`);
    html = html.replace(link, `$1="${f}?v=${version}"`);
    fs.copyFileSync(f, path.join('dist', f));
  }
  fs.writeFileSync('dist/index.html', html);
  for (const g of fs.readdirSync('.').filter(f => /^guide(-[a-z]{2})?\.html$/.test(f))) fs.copyFileSync(g, path.join('dist', g));       // the guide (and its translations): pages of their own
  fs.copyFileSync('download.html', 'dist/download.html');                              // the page where the program can be downloaded
  copyDir('vendor', 'dist/vendor');
  copyDir('images', 'dist/images');
  if (fs.existsSync('guide-img')) copyDir('guide-img', 'dist/guide-img');                // the pictures of the guide
  console.log('Wrote dist/ (version ' + version + ')');
}

if (require.main === module) main();
module.exports = { main };
