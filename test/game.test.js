import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand, canUseUnits, createMatch, nextMana } from '../src/game/match.js';
import { cellKey, size, thrones, wallRows } from '../src/map/board.js';
import { createTerrain, visibleTerrain } from '../src/map/terrain.js';

function play(state, command) {
  const result = applyCommand(state, command);
  assert.ok(result.ok, result.message);
  return result.state;
}
const end = (state) => play(state, { type: 'end' });

test('both kingdoms deploy before any fighter can act', () => {
  const initial = createMatch(0);
  const first = play(initial, { type: 'summon', kind: 'sword', cell: { x: 6, y: 2 } });
  assert.equal(initial.units.length, 0);
  assert.equal(first.mana[0], 3);
  assert.equal(canUseUnits(first), false);
  const second = end(first);
  assert.equal(canUseUnits(second), false);
  const third = end(second);
  assert.equal(canUseUnits(third), true);
  assert.equal(third.mana[0], 4);
});

test('mana preview agrees with five payouts and miner departure', () => {
  let state = play(createMatch(0), { type: 'summon', kind: 'miner', cell: { x: 0, y: 3 } });
  for (const expected of [5, 7, 9, 11, 13, 14]) {
    assert.equal(nextMana(state, 0), expected);
    state = end(end(state));
    assert.equal(state.mana[0], expected);
    assert.equal(state.units.length, expected < 13 ? 1 : 0);
  }
});

test('turn limit resolves a tied siege and prevents further actions', () => {
  let state = createMatch(17);
  for (let turn = 1; turn <= 80; turn++) {
    assert.equal(state.winner, null);
    if (turn === 41) assert.deepEqual(state.walls, [9, 9]);
    state = end(state);
  }
  assert.equal(state.winner, 'draw');
  assert.equal(state.resultReason, 'round-limit');
  assert.equal(applyCommand(state, { type: 'end' }).ok, false);
});

test('a replacement on the throne must start its own three-turn hold', () => {
  let state = play(createMatch(0), { type: 'summon', kind: 'sword', cell: { x: 6, y: 2 } });
  state.walls[1] = 0;
  Object.assign(state.units[0], thrones[1]);
  state = end(end(state));
  assert.equal(state.holds[0], 1);
  state.units[0].id = state.nextId++;
  state = end(end(state));
  assert.equal(state.holds[0], 1);
  state = end(end(state));
  assert.equal(state.winner, null);
  state = end(state);
  assert.equal(state.winner, 0);
  assert.equal(state.resultReason, 'throne');
});

test('research needs its branch and cannot spend mana twice', () => {
  const state = createMatch(0);
  const reserve = { type: 'research', direction: 'manaReserve' };
  assert.equal(applyCommand(state, reserve).ok, false);
  const economy = play(state, { type: 'research', direction: 'economy' });
  assert.equal(economy.mana[0], 0);
  assert.equal(applyCommand(economy, reserve).ok, false);
  assert.deepEqual(state.research[0], []);
});

test('walls stay dry and the board preview omits swamp information', () => {
  let covered = 0;
  for (let seed = 0; seed < 48; seed++) {
    const terrain = createTerrain(seed);
    const visible = visibleTerrain(terrain);
    for (const y of wallRows) {
      for (let x = 0; x < size; x++) assert.equal(terrain[cellKey({ x, y })], null);
    }
    terrain.forEach((tile, i) => {
      if (tile?.biome !== 'swamp') return;
      covered++;
      assert.deepEqual(visible[i], { biome: 'earth', feature: tile.feature });
    });
  }
  assert.ok(covered > 0);
});
