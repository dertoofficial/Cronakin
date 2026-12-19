import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startGameServer } from '../serve.mjs';

for (const lan of [false, true]) {
  test('room availability matches actual invitation support, lan=' + lan, async t => {
    const server = await startGameServer({ port: 0, lan });
    t.after(() => server.close());
    const url = 'http://127.0.0.1:' + server.address().port + '/api/rooms';
    const response = await fetch(url + '/access');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const access = await response.json();
    const room = await (await fetch(url, { method: 'POST' })).json();
    // Do not disclose network addresses, codes or credentials in this check.
    assert.deepEqual(access, { lan: lan && room.addresses.length > 0 });
  });
}
