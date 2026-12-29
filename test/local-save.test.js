import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCommand, createMatch, lastRound } from '../src/game/match.js';
import { createTutorialMatch } from '../src/game/tutorial.js';
import { visibleTerrain } from '../src/map/terrain.js';
import { loadLocalMatch, saveLocalMatch } from '../src/ui/local-save.js';

const key = 'cronakin.local.v1';

function override(t, name, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, value });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, name, previous);
    else delete globalThis[name];
  });
}

function storage(t) {
  const data = new Map();
  override(t, 'localStorage', {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  });
  return data;
}

function play(match, command, owner = match.turn) {
  const result = applyCommand(match, command, owner);
  assert.ok(result.ok, result.message);
  return result.state;
}

test('local save preserves both decks, commands, cooldowns and terrain, including hidden water', t => {
  const data = storage(t);
  assert.equal(loadLocalMatch(), null);
  let state = createMatch(1);
  assert.ok(state.terrain.some(tile => tile?.water));
  const owner = state.turn;
  state = play(state, { type: 'deck', deckId: 'custom', cards: ['sword', 'miner'] });
  state = play(state, { type: 'deck', deckId: 'siege' }, 1 - owner);
  state = play(state, { type: 'summon', kind: 'sword', cell: { x: 4, y: owner ? 16 : 3 } });
  state = play(state, { type: 'summon', kind: 'miner', cell: { x: 0, y: owner ? 16 : 3 } });
  state = play(state, { type: 'end' });
  state = play(state, { type: 'research', direction: 'economy' });
  state = play(state, { type: 'end' });
  state = play(state, { type: 'ability', id: 1, skill: 'guard' });
  assert.equal(saveLocalMatch(state), true);
  assert.ok(!data.get(key).includes('"terrain"'));
  assert.deepEqual(loadLocalMatch(), state);
  assert.deepEqual(play(loadLocalMatch(), { type: 'end' }), play(state, { type: 'end' }));
});

test('a pending counterattack resumes with the same choices and outcome', t => {
  storage(t);
  let state = createMatch(0);
  for (const y of [3, 16]) {
    state = play(state, { type: 'summon', kind: 'sword', cell: { x: 9, y } });
    state = play(state, { type: 'end' });
  }
  state.units[0].y = 9;
  state.units[1].y = 10;
  state.research[1] = ['attack', 'counterattack'];
  state = play(state, { type: 'attack', id: 1, cell: { x: 9, y: 10 } });
  const command = { type: 'counterattack', strike: true, seq: state.pendingCounterattack.seq };
  assert.equal(saveLocalMatch(state), true);
  assert.deepEqual(play(loadLocalMatch(), command, 1), play(state, command, 1));
});

test('tutorial, demo and room snapshots cannot overwrite or erase a local match', t => {
  storage(t);
  const local = createMatch(256);
  assert.equal(saveLocalMatch(local), true);
  const { seed, terrain, ...snapshot } = createMatch(0);
  const room = { ...snapshot, terrain: visibleTerrain(terrain) };
  for (const match of [createTutorialMatch(), room]) {
    assert.equal(saveLocalMatch(match), false);
    assert.equal(saveLocalMatch(play(match, { type: 'surrender' })), false);
  }
  assert.deepEqual(loadLocalMatch(), local);
  override(t, 'document', { documentElement: { hasAttribute: name => name === 'data-static-demo' } });
  assert.equal(loadLocalMatch(), null);
  assert.equal(saveLocalMatch(createMatch(0)), false);
});

test('invalid saves and unavailable storage never block a new game', t => {
  const data = storage(t);
  const state = play(createMatch(0), { type: 'summon', kind: 'bow', cell: { x: 8, y: 3 } });
  assert.equal(saveLocalMatch(state), true);
  const raw = data.get(key);
  for (const edit of [
    s => s.turn = 2, s => s.mana = [4], s => s.units[0].x = 20, s => s.units[0].kind = 'missing',
    s => s.units.push(s.units[0]), s => s.units[0].cooldowns = null, s => s.decks[0] = ['potion'],
    s => s.research[1] = ['counterattack'], s => s.pendingCounterattack = { owner: 1 }, s => s.winner = 0,
  ]) {
    const broken = JSON.parse(raw);
    edit(broken);
    data.set(key, JSON.stringify(broken));
    assert.equal(loadLocalMatch(), null, String(edit));
  }
  data.set(key, '{');
  assert.equal(loadLocalMatch(), null);
  data.set(key, raw);
  localStorage.setItem = () => { throw new Error('Quota exceeded'); };
  assert.equal(saveLocalMatch(createMatch(7)), false);
  assert.deepEqual(loadLocalMatch(), state);
  localStorage.getItem = () => { throw new Error('Storage disabled'); };
  assert.equal(loadLocalMatch(), null);
});

test('surrender and round limit both clear the save, including a drawn game', t => {
  const data = storage(t);
  let match = createMatch(256);
  assert.equal(saveLocalMatch(match), true);
  assert.equal(saveLocalMatch(play(match, { type: 'surrender' })), true);
  assert.equal(data.has(key), false);
  for (let i = 0; i < lastRound * 2; i++) {
    assert.equal(saveLocalMatch(match), true);
    match = play(loadLocalMatch(), { type: 'end' });
  }
  assert.equal(match.winner, 'draw');
  assert.equal(saveLocalMatch(match), true);
  assert.equal(data.has(key), false);
});
