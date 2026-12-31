// The newest copy of this server on the computer. The Studio program for Windows and Linux carries the server and puts it into the folder .starblast-ship-studio of the user at every start
// (mcp.js in the repository starblast-ship-studio-desktop: change both together). So an update of the program also updates the server, also one that Claude Desktop runs from an extension.
//   server.js      starts the copy below (for Claude Code and other programs)
//   current.json   { "dir": "1.2.0-0a1b2c3d4e", "version": "1.2.0", "program": "1.9.0" }
//   <dir>/         the files of ship-studio.mcpb
const fs = require('fs'), path = require('path'), os = require('os');
const home = () => process.env.SHIP_STUDIO_HOME || path.join(os.homedir(), '.starblast-ship-studio');       // the variable is for tests
const newer = (a, b) => { const p = v => String(v).split('.').map(n => parseInt(n, 10) || 0), x = p(a), y = p(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
let seen = '';
// -> the server of the program if it should answer instead of `own` ({ file, version }), else null. Looks at the files again only when current.json has changed.
function other(own) {
  try {
    const at = path.join(home(), 'current.json'), s = fs.statSync(at), mark = s.mtimeMs + ' ' + s.size; if (mark === seen) return null; seen = mark;
    const c = JSON.parse(fs.readFileSync(at, 'utf8')); if (!/^[\w.-]+$/.test(c.dir) || /^\.+$/.test(c.dir) || newer(own.version, c.version)) return null;
    const file = path.join(home(), c.dir, 'mcp', 'server.js'); if (fs.realpathSync(file) === fs.realpathSync(own.file)) return null;
    const S = require(file); return typeof S.answer === 'function' ? { answer: S.answer, listed: S.listed, version: S.VERSION, shelf: S.shelf, file } : null;
  } catch (e) { return null; }                                  // no program, or a damaged copy: go on with the server that runs
}
module.exports = { other, newer, home };
