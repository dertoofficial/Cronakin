import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startGameServer } from '../serve.mjs';
import { createMatch } from '../src/game/match.js';
import { createRoomStore } from '../src/server/rooms.js';

async function roomServer(t, initialRoom) {
  const dataDir = await mkdtemp(join(tmpdir(), 'cronakin-room-'));
  let server;
  async function stop() {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
  }
  t.after(async () => {
    await stop();
    await rm(dataDir, { recursive: true, force: true });
  });
  async function restart() {
    await stop();
    server = await startGameServer({ port: 0, dataDir });
  }
  async function request(path, token, body, status = 200) {
    const headers = {};
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    const url = 'http://127.0.0.1:' + server.address().port + '/api/rooms' + path;
    const response = await fetch(url, {
      method: body ? 'POST' : 'GET', headers, body: JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status, status, data.message);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return data;
  }
  if (initialRoom) createRoomStore(dataDir).commit(initialRoom);
  await restart();
  return { request, restart };
}

test('a lost summon reply can be retried after restart, and leaving resolves the match exactly once', async t => {
  const { request, restart } = await roomServer(t);
  const host = await request('', null, {}, 201);
  const path = '/' + host.code;
  const guest = await request(path + '/join', null, {});
  const players = [host, guest];
  const owner = guest.match.turn;
  const active = players[owner].token;
  const other = players[1 - owner].token;
  const order = {
    revision: guest.revision, id: '1'.repeat(32),
    command: { type: 'summon', kind: 'sword', cell: { x: 4, y: owner ? 16 : 3 } },
  };
  const first = await request(path + '/command', active, order);
  assert.equal(first.match.mana[owner], 3);
  assert.equal(first.match.units.length, 1);
  await restart();
  const resumed = await request(path + '/join', active, {});
  assert.equal(resumed.player, owner);
  assert.equal(resumed.revision, first.revision);
  const retry = await request(path + '/command', active, order);
  assert.deepEqual(retry, first);
  const stale = await request(path + '/command', active, { ...order, id: '2'.repeat(32) }, 409);
  assert.deepEqual(stale.match, first.match);
  assert.deepEqual((await request(path, other)).match, first.match);

  await request(path + '/leave', other, {});
  await restart();
  const result = await request(path, active);
  assert.equal(result.match.winner, owner);
  assert.equal(result.match.resultReason, 'surrender');
  assert.equal(result.revision, first.revision + 1);
  await request(path, other, undefined, 403);
  await request(path + '/leave', active, {});
  await restart();
  await request(path, active, undefined, 404);
});

test('room snapshots hide swamp hazards and reserve identities even after a barracks is revealed', async t => {
  // Start from a saved match with known hazards and an enemy in deployment range.
  const match = createMatch(9);
  const water = match.terrain.findIndex(tile => tile?.water);
  assert.ok(water >= 0);
  match.turnNumber = 9;
  match.research[0] = ['defense', 'borderArchers', 'hiddenSupport'];
  match.units.push({ id: match.nextId++, owner: 1, kind: 'sword', x: 7, y: 6,
    hp: 5, spent: false, worked: 0, summonedOnTurn: 4, cooldowns: {} });
  const cell = { x: 5, y: 1 };
  const reserve = [{ kind: 'sword', summonedOnTurn: 5 }, { kind: 'bow', summonedOnTurn: 7 }];
  match.estates = [{ houses: [{ ...cell, revealed: false, reserve }] }, {}];
  const tokens = ['a'.repeat(48), 'b'.repeat(48)];
  const code = '0123456789', path = '/' + code;
  const { request, restart } = await roomServer(t, {
    code, tokens, started: true, revision: 7, touchedAt: Date.now(), match,
  });
  const own = await request(path, tokens[0]);
  const opponent = await request(path, tokens[1]);
  for (const view of [own, opponent]) {
    assert.ok(!('seed' in view.match));
    assert.ok(!('tokens' in view) && !('token' in view));
    assert.equal(view.match.terrain[water].biome, 'earth');
    assert.ok(view.match.terrain.every(tile => !tile || (!('water' in tile) && tile.biome !== 'swamp')));
  }
  assert.deepEqual(own.match.estates[0].houses[0].reserve, reserve);
  assert.deepEqual(opponent.match.estates[0].houses, []);
  const release = await request(path + '/command', tokens[0], {
    revision: own.revision, id: '3'.repeat(32),
    command: { type: 'estate', order: 'deploy', cell, slot: 0, to: { x: 3, y: 1 } },
  });
  assert.deepEqual(release.match.estates[0].houses[0].reserve, [reserve[1]]);
  await restart();
  const seen = await request(path, tokens[1]);
  assert.deepEqual(seen.match.estates[0].houses, [{ ...cell, revealed: true }]);
  assert.equal(seen.match.units.at(-1).kind, 'sword');
  assert.deepEqual((await request(path, tokens[0])).match, release.match);
});

test('both clients keep the same guard equipment after a lost reply, restart and an attempted second throw', async t => {
  const match = createMatch(1);
  match.turnNumber = 5;
  match.units = [0, 1].map(owner => ({
    id: match.nextId++, kind: 'guard', owner, hp: 4, shield: 4, woodenShield: true,
    x: 10 + 2 * owner, y: 10, worked: 0, cooldowns: {}, spent: false, summonedOnTurn: owner + 1,
  }));
  const tokens = ['a'.repeat(48), 'b'.repeat(48)];
  const code = '0123456789', path = '/' + code;
  const { request, restart } = await roomServer(t, {
    code, tokens, started: true, revision: 7, touchedAt: Date.now(), match,
  });
  const order = {
    revision: 7, id: '1'.repeat(32),
    command: { type: 'ability', skill: 'shieldThrow', id: 1, cell: { x: 12, y: 10 } },
  };
  const result = await request(path + '/command', tokens[0], order);
  assert.equal(result.match.units[1].hp, 4);
  assert.equal(result.match.units[1].woodenShield, undefined);
  assert.equal(result.match.units[0].cooldowns.shieldThrow, 4);
  await restart();
  assert.deepEqual(await request(path + '/command', tokens[0], order), result);
  assert.deepEqual((await request(path, tokens[1])).match.units, result.match.units);
  await request(path + '/command', tokens[0], { ...order, revision: 8, id: '2'.repeat(32) }, 422);
  await request(path + '/command', tokens[0], { revision: 8, id: '3'.repeat(32), command: { type: 'end' } });
  await request(path + '/command', tokens[1], {
    revision: 9, id: '4'.repeat(32),
    command: { type: 'ability', skill: 'shieldThrow', id: 2, cell: { x: 10, y: 10 } },
  }, 422);
  const jab = await request(path + '/command', tokens[1], {
    revision: 9, id: '5'.repeat(32), command: { type: 'attack', id: 2, cell: { x: 10, y: 10 } },
  });
  assert.equal(jab.match.combatCue.kind, 'lunge');
  assert.deepEqual(jab.match.units.map(u => u.shield), [0, 0]);
  assert.deepEqual((await request(path, tokens[0])).match.units, jab.match.units);
});
