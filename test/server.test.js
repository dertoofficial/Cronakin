import test from 'node:test';
import assert from 'node:assert/strict';
import { startGameServer } from '../serve.mjs';

test('the game server only serves files needed by the browser', async (t) => {
  const server = await startGameServer({ port: 0 });
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.address().port;
  for (const path of ['/', '/src/ui/main.js', '/assets/muster-portraits-v3.png']) {
    const response = await fetch(url + path);
    assert.equal(response.status, 200, path);
    await response.arrayBuffer();
  }
  for (const [path, mime] of [
    ['/assets/cronakin.svg', 'image/svg+xml'],
    ['/assets/russo-one-cyrillic-400-normal.woff2', 'font/woff2'],
  ]) {
    const response = await fetch(url + path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('content-type').split(';')[0], mime);
    await response.arrayBuffer();
  }
  for (const path of [
    '/desktop.mjs',
    '/package.json',
    '/src/server/rooms.js',
    '/.git/config',
    '/rooms.json',
  ]) {
    const response = await fetch(url + path);
    assert.equal(response.status, 404, path);
  }
});
