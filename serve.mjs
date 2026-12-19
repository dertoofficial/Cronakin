import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createRoomStore, handleRooms } from './src/server/rooms.js';

// Build the public manifest once. Only direct files in the browser-facing folders qualify.
const files = new Map([['/', 'index.html']]);
const publicFolders = {
  'src/ui': /^[\w-]+\.(?:js|css)$/,
  'src/game': /^[\w-]+\.js$/,
  'src/map': /^[\w-]+\.js$/,
  'src/data': /^[\w-]+\.js$/,
  assets: /^(?:[\w-]+\.(?:webp|png)|cronakin\.svg|russo-one-[\w-]+\.woff2)$/,
};
for (const [folder, accepted] of Object.entries(publicFolders)) {
  const entries = readdirSync(new URL('./' + folder + '/', import.meta.url), { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || !accepted.test(entry.name)) continue;
    const name = folder + '/' + entry.name;
    files.set('/' + name, name);
  }
}

const types = { js: 'text/javascript', css: 'text/css', html: 'text/html', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp' };
const policy = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";

export function startGameServer({ port, host = '127.0.0.1', lan = false, dataDir }) {
  const store = createRoomStore(dataDir);
  const server = createServer((request, response) => serve(request, response, { store, lan, port: server.address().port }));
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      resolve(server);
    });
  });
}

async function serve(request, response, options) {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path === '/api/rooms' || path.startsWith('/api/rooms/')) {
    try {
      await handleRooms(request, response, path, options);
    } catch {
      if (!response.headersSent) {
        response.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' })
          .end(JSON.stringify({ message: 'Не удалось связаться с комнатой. Попробуй ещё раз.' }));
      }
    }
    return;
  }
  const file = files.get(path);
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(new URL(file, import.meta.url));
    const type = types[file.split('.').at(-1)];
    const versionedAsset = /-v\d+(?:-compact)?\.(?:webp|png)$/.test(file);
    response.writeHead(200, {
      'Content-Type': type + (type.startsWith('text/') ? '; charset=utf-8' : ''),
      'Cache-Control': versionedAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
      'Content-Security-Policy': policy,
      'X-Content-Type-Options': 'nosniff',
    }).end(body);
  } catch {
    response.writeHead(500).end('Не удалось прочитать файл игры.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const port = Number(process.env.PORT ?? args.find(arg => /^\d+$/.test(arg)) ?? 8080);
  const lan = args.includes('--lan');
  const host = lan || process.env.PORT ? '0.0.0.0' : '127.0.0.1';
  const server = await startGameServer({ port, host, lan, dataDir: process.env.KINGDOM_DATA_DIR });
  console.log('http://127.0.0.1:' + server.address().port);
}
