// Small web server: hands the game files to your browser and phones, and runs
// the matches (see rooms.js).
// Options: --open  open the game in the browser when ready
//          --local only allow this computer (used for testing)
//          --port=3001 use another port (used for testing)
// On a website host, the PORT setting tells the game which port to use.
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { exec } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { attachRooms } from './rooms.js';
import { MAPS } from './shared/courses.js';
import { getMap } from './shared/map.js';

const portOption = process.argv.find(a => a.startsWith('--port='));
const online = !!process.env.PORT; // running on a website host
const PORT = portOption ? Number(portOption.slice(7)) : Number(process.env.PORT) || 3000;
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const localOnly = process.argv.includes('--local');
const openBrowser = () => {
  if (process.argv.includes('--open')) exec(`start "" http://localhost:${PORT}`);
};

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

// Only these places are visible to browsers. Everything else is "not found".
function findFile(url) {
  if (url === '/') return path.join(ROOT, 'public', 'index.html');
  if (url === '/phaser.js') return path.join(ROOT, 'node_modules/phaser/dist/phaser.esm.min.js');
  const match = /^\/(?:(shared)\/)?([\w-]+\.(?:js|css|html))$/.exec(url);
  return match && path.join(ROOT, match[1] ?? 'public', match[2]);
}

// Files are packed smaller for the trip to the phone, and kept ready. On this
// computer they are read again every time, so changes show up at once.
const packed = new Map();
async function load(file) {
  if (packed.has(file)) return packed.get(file);
  const body = gzipSync(await readFile(file));
  if (online || file.includes('node_modules')) packed.set(file, body);
  return body;
}

const server = http.createServer(async (req, res) => {
  const file = findFile(req.url.split('?')[0]);
  try {
    if (!file) throw new Error('not found');
    const body = await load(file);
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)], 'Content-Encoding': 'gzip', 'X-Content-Type-Options': 'nosniff',
      // Phaser is big and never changes, so phones may keep it for a day.
      'Cache-Control': file.includes('node_modules') ? 'public, max-age=86400' : 'no-cache',
    });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

// All maps are made before anybody can join. On a slow website host this takes
// a moment, and during a match that would throw the players out.
for (const map of MAPS) getMap(map);

attachRooms(server, { address: localOnly || online ? '' : wifiAddresses().map(ip => `http://${ip}:${PORT}`)[0] });

server.on('error', (err) => {
  if (err.code !== 'EADDRINUSE') throw err;
  console.log('\n  The game seems to be running already in another window.');
  console.log(`  Try http://localhost:${PORT} or close the other window first.\n`);
  process.exit(1);
});

server.listen(PORT, localOnly ? '127.0.0.1' : '0.0.0.0', () => {
  console.log('\n  WADDLE PADDLE is running!\n');
  console.log(`  On this computer:  http://localhost:${PORT}`);
  if (!localOnly && !online) {
    for (const ip of wifiAddresses()) console.log(`  On your phone:     http://${ip}:${PORT}`);
  }
  console.log('\n  Keep this window open while you play. Close it to stop the game.\n');
  openBrowser();
});

function wifiAddresses() {
  return Object.values(os.networkInterfaces()).flat()
    .filter(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map(a => a.address);
}
