import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createJournal } from '../developer/diagnostics.mjs';
import { startGameServer } from '../serve.mjs';

async function setup(t, options) {
  const root = await mkdtemp(join(tmpdir(), 'cronakin-journal-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return createJournal({ root, build: 'test', ...options });
}
const entry = { kind: 'end', round: 1, mode: 'local', outcome: 'ok' };
const read = (journal, filename = 'cronakin.jsonl') => readFile(join(journal.directory, filename), 'utf8');

test('developer journal never serializes command data, player tokens or arbitrary text', async t => {
  const journal = await setup(t);
  const secret = 'private-data';
  for (const key of ['mode', 'kind', 'outcome', 'round']) {
    assert.equal(journal.record({ ...entry, [key]: secret }), false);
  }
  assert.equal(journal.record(null), false);
  assert.equal(journal.record({ ...entry, round: 41 }), false);
  assert.equal(journal.record({ ...entry, error: secret, tokens: [secret], clipboard: secret, terrain: [secret] }), true);
  journal.record({ kind: 'error', round: 0, mode: 'desktop', outcome: 'error', error: 'renderer' });
  await journal.flush();
  const contents = await read(journal);
  assert.ok(!contents.includes(secret));
  const [one, two] = contents.trim().split('\n').map(line => JSON.parse(line));
  assert.ok(Number.isFinite(Date.parse(one.timestamp)));
  assert.deepEqual(one, { ...entry, error: null, timestamp: one.timestamp, build: 'test' });
  assert.equal(two.error, 'renderer');
});

test('journal serializes bursts, resumes existing files and rotates to a bounded set', async t => {
  const journal = await setup(t, { maxBytes: 200, archives: 2 });
  journal.record(entry);
  await journal.flush();
  const next = createJournal({ root: join(journal.directory, '..'), build: 'test', maxBytes: 200, archives: 2 });
  for (let round = 2; round <= 10; round++) next.record({ ...entry, round });
  assert.equal(next.busy, true);
  await next.flush();
  assert.equal(next.busy, false);
  assert.equal(next.disabled, false);
  assert.equal((await readdir(next.directory)).length, 3);
  for (const [i, suffix] of ['', '.1', '.2'].entries()) {
    const raw = await read(next, 'cronakin' + suffix + '.jsonl');
    assert.ok(Buffer.byteLength(raw) <= 200);
    assert.equal(JSON.parse(raw).round, 10 - i);
  }
});

test('journal stops cleanly when the directory cannot be written', async t => {
  let warnings = 0;
  const journal = await setup(t, { onError: () => warnings++ });
  await writeFile(journal.directory, 'occupied');
  for (let i = 0; i < 300; i++) assert.equal(journal.record(entry), i < 256);
  await journal.flush();
  assert.equal(warnings, 1);
  assert.equal(journal.disabled, true);
  assert.equal(journal.record(entry), false);
});

test('desktop modules, design notes and journals never appear on the room server', async t => {
  const server = await startGameServer({port:0});
  t.after(() => server.close());
  for (const path of ['logs/cronakin.jsonl', 'developer/diagnostics.mjs', 'txt/ai/GDD.md', 'preload.cjs']) {
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/' + path);
    assert.equal(res.status, 404);
  }
});
