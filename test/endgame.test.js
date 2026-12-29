import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand, createMatch } from '../src/game/match.js';
import { healingFactor, recruitmentCost, scorePosition } from '../src/game/siege.js';
import { advanceClock, clockAfter } from '../src/server/clock.js';
import { thrones } from '../src/map/board.js';

const field = turnNumber => ({ ...createMatch(0), turnNumber, terrain: [], walls: [0, 0] });
function add(state, kind, owner, { x, y }, hp = 5) {
  const unit = { id: state.nextId++, x, y, kind, owner, hp, cooldowns: {}, spent: false, worked: 0, summonedOnTurn: owner + 1 };
  state.units.push(unit);
  return unit;
}
function play(s, command = { type: 'end' }) {
  const result = applyCommand(s, command);
  assert.ok(result.ok, result.message);
  return result.state;
}

test('territory only rewards the deepest surviving fighter once per turn, never wall damage', () => {
  const s = field(40);
  add(s, 'sword', 0, { x: 5, y: 10 });
  add(s, 'sword', 1, { x: 6, y: 9 });
  add(s, 'miner', 1, { x: 7, y: 0 });
  scorePosition(s, 0);
  assert.equal(s.territory, undefined);
  let next = play(s);
  assert.deepEqual(next.territory, [0, 1]);
  add(next, 'sword', 0, { x: 7, y: 18 });
  next = play(next);
  assert.deepEqual(next.territory, [2, 1]);
  next.wallDamage = [0, 10];
  next.turnNumber = 80;
  assert.equal(play(next).winner, 0);
  next.territory = [1, 1];
  assert.equal(play(next).winner, 'draw');
});

test('last turn throne rush has to survive both replies, losing the holder ends overtime', () => {
  const s = field(80);
  s.territory = [0, 10];
  const holder = add(s, 'sword', 0, thrones[1], 1);
  add(s, 'sword', 1, { x: 8, y: 18 });
  const extra = play(s);
  assert.equal(extra.winner, null);
  const denied = play(extra, { type: 'attack', id: 2, cell: { x: holder.x, y: holder.y } });
  assert.equal(denied.winner, 1);
  assert.equal(denied.resultReason, 'round-limit');
  const won = play(play(play(play(extra))));
  assert.equal(won.winner, 0);
  assert.equal(won.turnNumber, 84);
  assert.equal(won.resultReason, 'throne');
});

test('reinforcement costs include living and reserve alchemists, miners are exempt', () => {
  const s = field(51);
  add(s, 'potion', 0, {x:9,y:9});
  add(s, 'potion', 1, {x:9,y:10});
  s.estates = [{ houses: [{ reserve: [{ kind: 'potion' }] }] }];
  assert.equal(recruitmentCost(s, 'potion'), 8);
  s.recruits = 2;
  assert.equal(recruitmentCost(s, 'sword'), 4);
  assert.equal(healingFactor(s), 1);
  s.turnNumber = 61;
  assert.equal(healingFactor(s), .75);
  s.turnNumber = 71;
  assert.equal(healingFactor(s), .5);
  assert.equal(recruitmentCost(s, 'sword'), Infinity);
  assert.equal(recruitmentCost(s, 'miner'), 2);
});

test('one area caster per turn, never on recruitment', () => {
  const s = field(3);
  const one = add(s, 'potion', 0, {x:9,y:9});
  const two = add(s, 'potion', 0, {x:9,y:10});
  const cast = unit => ({ type:'ability', skill:'splash', id:unit.id, cell:{x:8,y:9} });
  two.summonedOnTurn = 3;
  assert.equal(applyCommand(s, cast(two)).ok, false);
  two.summonedOnTurn = 1;
  const next = play(s, cast(one));
  assert.equal(applyCommand(next, cast(two)).ok, false);
  assert.equal(applyCommand(play(play(next)), cast(two)).ok, true);
});

test('waiting room has no clock, three inactive expirations for one side forfeit even after reconnect', () => {
  const initial = { match: createMatch(0), revision: 0, turnSeconds: 60 };
  assert.equal(advanceClock(initial, 0), initial);
  const room = advanceClock({ ...initial, started:true }, 0);
  assert.equal(advanceClock(room, 59999), room);
  const next = advanceClock(room, 60000);
  assert.equal(next.match.turn, 1);
  assert.equal(next.revision, 1);
  const done = advanceClock(JSON.parse(JSON.stringify(next)), 300000);
  assert.equal(done.match.winner, 1);
  assert.equal(done.match.resultReason, 'timeout');
  assert.equal(done.revision, 5);
});

test('response clock skips a stalled counterattack, preserving the original remaining time', () => {
  const s = field(3);
  s.research[1] = ['attack', 'counterattack'];
  add(s, 'bow', 0, {x:8,y:8}, 4);
  add(s, 'sword', 1, {x:9,y:8});
  const room = advanceClock({ started:true, match:s, revision:0 }, 0);
  const strike = play(s, {type:'attack', id:1, cell:{x:9,y:8}});
  assert.ok(strike.pendingCounterattack);
  const pending = { ...room, ...clockAfter(room, strike, 10000), match:strike };
  assert.equal(pending.deadline, 25000);
  const next = advanceClock(pending, 25000);
  assert.equal(next.match.pendingCounterattack, undefined);
  assert.equal(next.match.units[0].hp, 4);
  assert.equal(next.deadline, 135000);
  assert.deepEqual(advanceClock(next, 135000).inactive, [0, 0]);
});
