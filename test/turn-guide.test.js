import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCommand, createMatch, hasSummon, lastRound, listBoardTargets,
  siegeStartRound, skippedAction, unitActionKind } from '../src/game/match.js';
import { thrones } from '../src/map/board.js';
import { describeTurn, siegeNotice } from '../src/ui/turn-guide.js';

function play(match, command) {
  const result = applyCommand(match, command);
  assert.ok(result.ok, result.message);
  return result.state;
}

const end = match => play(match, { type: 'end' });

test('opening research never suggests an unaffordable summon', () => {
  const opening = createMatch(0);
  assert.ok(hasSummon(opening));
  assert.equal(skippedAction(opening), null);
  const match = play(opening, { type: 'research', direction: 'economy' });
  const guide = describeTurn(match, 0, 0);
  assert.equal(match.mana[0], 0);
  assert.equal(guide.summon, false);
  assert.match(guide.idle.title, /Подготовка завершена/);
  assert.match(guide.idle.hint, /запас маны — 1/);
});

test('summon availability agrees with legal targets for both sides and a full mine', () => {
  for (const seed of [0, 256]) {
    const state = createMatch(seed);
    const owner = state.turn;
    state.decks[owner] = ['bow', 'miner'];
    state.mana[owner] = 2;
    assert.ok(hasSummon(state));
    const places = listBoardTargets(state, { summonKind: 'miner' });
    assert.equal(places.size, 3);
    for (const { command } of places.values()) {
      state.units.push({ kind: 'miner', owner, id: state.nextId++, ...command.cell });
    }
    assert.equal(hasSummon(state), false);
    state.mana[owner] = 3;
    assert.ok(hasSummon(state));
    state.pendingCounterattack = { owner: 1 - owner };
    assert.equal(hasSummon(state), false);
  }
});

test('orders, remaining abilities and completed actions have distinct states', () => {
  let state = play(createMatch(0), { type: 'summon', kind: 'sword', cell: { x: 7, y: 2 } });
  const action = () => unitActionKind(state, state.units[0]);
  assert.equal(action(), null);
  state = end(end(state));
  assert.equal(action(), 'attackOrMove');
  assert.ok(skippedAction(state));
  const step = listBoardTargets(state, { unitId: 1 }).values().next().value;
  state = play(state, step.command);
  assert.equal(action(), 'skill');
  assert.equal(skippedAction(state), null);
  const guide = describeTurn(state, 1, 1);
  assert.equal(guide.orders, 0);
  assert.match(guide.status, /Только навыки/);
  state = play(state, { type: 'ability', skill: 'guard', id: 1 });
  assert.equal(action(), null);
  assert.equal(describeTurn(state, 0, 0).remaining, '');
});

test('capture progress belongs to the holder and resets for a replacement', () => {
  const state = createMatch(0);
  state.turnNumber = 9;
  state.walls[1] = 0;
  state.units.push({ ...thrones[1], id: 7, kind: 'sword', owner: 0 });
  state.holds[0] = 2;
  state.throneHolders[0] = 7;
  const objective = () => describeTurn(state, 1, 0).objective;
  assert.match(objective().hint, /победы/);
  assert.match(describeTurn(state, 1, 0).remaining, /3\/3/);
  state.units[0].id = 8;
  assert.match(objective().hint, /1\/3/);
  state.turn = 1;
  assert.match(objective().hint, /Выбей врага/);
});

test('siege is announced before the first tick, tiebreaker remains visible after both walls fall', () => {
  const state = createMatch(0);
  state.turnNumber = 2 * (siegeStartRound - 2);
  assert.equal(siegeNotice(state), '');
  const warning = end(state);
  assert.match(siegeNotice(warning), /следующего раунда/);
  const siege = end(end(warning));
  assert.deepEqual(siege.walls, [9, 9]);
  assert.match(siegeNotice(siege), /осада/);
  const opening = { ...siege, walls: [1, 2] };
  const breach = end(end(opening));
  assert.deepEqual(breach.breachedAt, [siegeStartRound + 1, null]);
  assert.deepEqual(end(end(breach)).breachedAt, [siegeStartRound + 1, siegeStartRound + 2]);
  siege.walls = [0, 0];
  assert.equal(siegeNotice(siege), '');
  siege.turnNumber = lastRound * 2;
  siege.wallDamage = [3, 7];
  assert.match(siegeNotice(siege), /Синие 3 · Красные 7/);
  assert.equal(end(siege).winner, 1);
});
