// The Starblast Ship Studio program for Windows and Linux, while it runs on this computer: it shows the ships of this server live, so no browser is needed.
// One line {"show": file, "front": true|false} goes to its named pipe (Windows) or socket file; it answers {"shown": true} or {"shown": false, "why": "..."}.
// {"changed": folder, "moved": [[from, to]], "front": true|false} tells it that ships or folders have another place or order; {"library": true} that the server wants to know the ship library.
// The address is made the same way in link.js of the program (repository starblast-ship-studio-desktop): change both together.
const net = require('net'), os = require('os'), path = require('path'), crypto = require('crypto');
function address(home = os.homedir(), platform = process.platform) {
  if (process.env.SHIP_STUDIO_LINK) return process.env.SHIP_STUDIO_LINK;                 // for tests
  return platform === 'win32' ? '\\\\.\\pipe\\starblast-ship-studio-' + crypto.createHash('sha1').update(home.toLowerCase()).digest('hex').slice(0, 12) : path.join(home, '.starblast-ship-studio.sock');
}
// One line to the program -> its answer, or null when it does not run (or is older than 1.7.0, which has no such link)
function ask(line, at = address()) {
  return new Promise(ok => {
    let text = '', met = false; const c = net.connect(at), end = v => { clearTimeout(timer); c.destroy(); ok(v); }, late = () => end(met ? { shown: false, why: 'The Studio program did not answer in time.' } : null), timer = setTimeout(late, 15000);
    c.setEncoding('utf8'); c.on('connect', () => { met = true; c.write(JSON.stringify(line) + '\n'); });
    c.on('data', d => { text += d; }); c.on('error', () => end(met ? { shown: false, why: 'The link to the Studio program broke.' } : null));
    c.on('close', () => { let r = null; try { r = JSON.parse(text); } catch (e) {} end(r && typeof r.shown === 'boolean' ? { shown: r.shown, ...(r.why ? { why: String(r.why).slice(0, 400) } : {}) } : met ? { shown: false, why: 'The Studio program did not answer.' } : null); });
  });
}
const show = (file, front, at) => ask({ show: path.resolve(file), front: !!front }, at);
// Programs up to 1.12.2 do not know the next two lines and answer "not shown"; nothing is lost then, the program finds the files when it looks at the folder again.
// The folder dir has other ships, folders or a new order now; moved: [[from, to]] of files that got another place; front: bring the series to the front
const changed = (dir, moved = [], front = false, at) => ask({ changed: path.resolve(dir), moved, front: !!front }, at);
// asks the program to make its ship library if there is none yet and to write down where it is (library.json in .starblast-ship-studio)
const library = at => ask({ library: true }, at);
module.exports = { address, show, changed, library };
