import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand, createMatch, nextMana, turnIncome } from '../src/game/match.js';
import { blockadeTarget, healingFactor, recruitmentCost, scorePosition } from '../src/game/siege.js';
import { advanceClock, clockAfter } from '../src/server/clock.js';
import { thrones, cellKey } from '../src/map/board.js';

const field = (turnNumber) => ({ ...createMatch(0), turnNumber, terrain: [], walls: [0, 0] });
function add(state, kind, owner, { x, y }, hp = 5) {
  const unit = {
    id: state.nextId++,
    x,
    y,
    kind,
    owner,
    hp,
    cooldowns: {},
    spent: false,
    worked: 0,
    summonedOnTurn: owner + 1,
  };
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
  const s = field(23);
  add(s, 'potion', 0, { x: 9, y: 9 });
  add(s, 'potion', 1, { x: 9, y: 10 });
  s.estates = [{ houses: [{ reserve: [{ kind: 'potion' }] }] }];
  assert.equal(recruitmentCost(s, 'potion'), 8);
  s.recruits = 2;
  assert.equal(recruitmentCost(s, 'sword'), 4);
  assert.equal(healingFactor(s), 1);
  s.turnNumber = 39;
  assert.equal(healingFactor(s), 0.75);
  s.turnNumber = 51;
  assert.equal(healingFactor(s), 0.5);
  assert.equal(recruitmentCost(s, 'sword'), Infinity);
  assert.equal(recruitmentCost(s, 'miner'), 2);
});

test('one area caster per turn, never on recruitment', () => {
  const s = field(3);
  const one = add(s, 'potion', 0, { x: 9, y: 9 });
  const two = add(s, 'potion', 0, { x: 9, y: 10 });
  const cast = (unit) => ({ type: 'ability', skill: 'splash', id: unit.id, cell: { x: 8, y: 9 } });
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
  const room = advanceClock({ ...initial, started: true }, 0);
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
  add(s, 'bow', 0, { x: 8, y: 8 }, 4);
  add(s, 'sword', 1, { x: 9, y: 8 });
  const room = advanceClock({ started: true, match: s, revision: 0 }, 0);
  const strike = play(s, { type: 'attack', id: 1, cell: { x: 9, y: 8 } });
  assert.ok(strike.pendingCounterattack);
  const pending = { ...room, ...clockAfter(room, strike, 10000), match: strike };
  assert.equal(pending.deadline, 25000);
  const next = advanceClock(pending, 25000);
  assert.equal(next.match.pendingCounterattack, undefined);
  assert.equal(next.match.units[0].hp, 4);
  assert.equal(next.deadline, 135000);
  assert.deepEqual(advanceClock(next, 135000).inactive, [0, 0]);
});

test('a march stays on the home half, respects wind and stops at an occupied square', () => {
  for (const owner of [0, 1]) {
    const state = field(7);
    state.turn = owner;
    state.weather = null;
    const from = owner ? 12 : 7;
    const step = owner ? -1 : 1;
    const unit = add(state, 'sword', owner, { x: 5, y: from });
    const order = { type: 'move', id: unit.id, cell: { x: 5, y: from + 2 * step } };
    const moved = play(state, order);
    assert.equal(moved.units[0].y, order.cell.y);
    assert.equal(moved.units[0].spent, true);
    assert.equal(moved.combatCue.kind, 'march');
    assert.equal(applyCommand(state, { ...order, cell: { ...order.cell, x: 6 } }).ok, false);
    assert.equal(applyCommand({ ...state, weather: 'wind' }, order).ok, false);
    unit.y += step;
    assert.equal(applyCommand(state, { ...order, cell: { x: 5, y: order.cell.y + step } }).ok, false);
    unit.y = from;
    const middle = { x: 5, y: from + step };
    state.terrain[cellKey(middle)] = { feature: 'mountain' };
    assert.equal(applyCommand(state, order).ok, false);
    state.terrain[cellKey(middle)] = { water: true };
    assert.equal(play(state, order).units.length, 0);
    add(state, 'sword', owner, middle);
    assert.equal(applyCommand(state, order).ok, false);
  }
});

test('a siege needs two survivors and an uncontested advance, and is checked after the reply', () => {
  const s = field(30);
  s.turn = 1;
  s.mana = [0, 0];
  s.research[1] = ['economy'];
  add(s, 'sword', 0, { x: 3, y: 10 });
  add(s, 'sword', 0, { x: 4, y: 10 });
  add(s, 'miner', 1, { x: 0, y: 16 }, 3);
  add(s, 'miner', 1, { x: 1, y: 16 }, 3);
  const guard = add(s, 'guard', 1, { x: 7, y: 17 }, 4);
  Object.assign(guard, { woodenShield: true, shield: 3 });
  add(s, 'bow', 1, { x: 6, y: 17 }, 1);
  const sword = add(s, 'sword', 1, { x: 8, y: 17 });
  assert.equal(blockadeTarget(s, 0), null);
  const besieged = play(s);
  assert.equal(besieged.blockade, 1);
  assert.equal(besieged.mana[0], 3); // base, field presence and empty mine
  assert.equal(besieged.units.find((u) => u.kind === 'guard').shield, 2);
  assert.equal(besieged.units.find((u) => u.id === sword.id).hp, 4);
  assert.equal(
    besieged.units.some((u) => u.kind === 'bow'),
    false,
  );
  assert.equal(nextMana(besieged, 1), 2);
  const reply = play(besieged);
  assert.equal(reply.mana[1], 2);
  assert.equal(reply.units.find((u) => u.kind === 'miner').worked, 1);
  assert.equal(reply.blockade, null);
  // The last point of wall falls before the blockade check.
  assert.equal(play({ ...s, walls: [0, 1] }).blockade, 1);
  const intact = play({ ...s, walls: [0, 2] });
  assert.equal(intact.blockade, null);
  const lone = play({ ...s, units: s.units.slice(1) });
  assert.equal(lone.blockade, null);
  sword.y = 9;
  assert.equal(play(s).blockade, null);
});

test('sustained pressure at the breach escalates symmetrically and resets on a sortie or retreat', () => {
  for (const attacker of [0, 1]) {
    const side = 1 - attacker;
    let state = { ...field(30), turn:side };
    const y = n => attacker ? 19 - n : n;
    const lead = add(state, 'sword', attacker, {x:3, y:y(12)});
    add(state, 'sword', attacker, {x:5, y:y(10)});
    const defender = add(state, 'sword', side, {x:8, y:y(17)});
    const worker = add(state, 'miner', side, {x:1, y:y(16)}, 3);
    for (const [i, damage] of [1,1,2,2,3,3].entries()) {
      state.units.find(u => u.id === defender.id).hp = 5;
      const attack = play(state);
      assert.equal(attack.siegeTurns[side], Math.min(i+1,5));
      assert.equal(attack.units.find(u => u.id === defender.id).hp, 5-damage);
      assert.equal(attack.units.find(u => u.id === worker.id)?.hp ?? 3, 3);
      assert.equal(state.units.find(u => u.id === defender.id).hp, 5);
      state = play(attack);
    }
    state.units.find(u => u.id === lead.id).y = y(11);
    const midpoint = play(state);
    assert.equal(midpoint.blockade, side);
    assert.equal(midpoint.siegeTurns[side], 0);
    state.units.find(u => u.id === defender.id).y = y(9);
    const broken = play(state);
    assert.equal(broken.blockade, null);
    assert.equal(broken.siegeTurns[side], 0);
  }
});

test('the second player receives forecasted bonuses in rounds four and seven, in either colour', () => {
  for (const side of [0, 1]) {
    const before = { ...field(7), turn:1-side, mana:[0,0] };
    assert.equal(nextMana(before, side), 2);
    assert.equal(turnIncome(before, side, 6), 1);
    const next = play(before);
    assert.equal(next.mana[side], 2);
    assert.equal(turnIncome(next, 1-side, 9), 1);
    assert.equal(turnIncome(next, side, 10), 1);
    assert.equal(turnIncome(next, side, 14), 3);
    const seventh = { ...before, turnNumber: 13 };
    assert.equal(nextMana(seventh, side), 3);
    assert.equal(play(seventh).mana[side], 3);
    assert.equal(turnIncome(next, 1 - side, 13), 2);
    assert.equal(turnIncome(next, side, 16), 2);
    before.mana[side] = 14;
    assert.equal(play(before).mana[side], 15);
  }
});

test('supply payments cannot stack with working or paused miners or bypass a blockade', () => {
  const s = field(5);
  s.decks[0] = ['sword', 'bow'];
  assert.equal(turnIncome(s, 0), 1);
  assert.equal(turnIncome(s, 0, 7), 5);
  s.turnNumber = 11;
  s.decks[0] = 'full';
  assert.equal(turnIncome(s, 0), 2);
  s.decks[0] = ['sword'];
  const worker = add(s, 'miner', 0, { x: 0, y: 3 }, 3);
  assert.equal(turnIncome(s, 0), 2);
  s.estates = [{ site: { finishes: 17 } }, {}];
  assert.equal(turnIncome(s, 0), 1);
  s.units.splice(s.units.indexOf(worker), 1);
  add(s, 'sword', 0, { x: 2, y: 12 });
  add(s, 'sword', 0, { x: 3, y: 12 });
  assert.equal(turnIncome(s, 0), 6);
  s.blockade = 0;
  assert.equal(turnIncome(s, 0), 1);
});

test('a recruit cannot instantly attack after a breach, but can reposition', () => {
  const s = field(5);
  add(s, 'sword', 1, { x: 6, y: 3 });
  const fresh = play(s, { type: 'summon', kind: 'bow', cell: { x: 4, y: 3 } });
  const id = fresh.units.at(-1).id;
  const fire = { type: 'attack', id, cell: { x: 6, y: 3 } };
  assert.equal(applyCommand(fresh, fire).ok, false);
  assert.equal(applyCommand(fresh, { type: 'move', id, cell: { x: 4, y: 2 } }).ok, true);
  assert.equal(applyCommand(play(play(fresh)), fire).ok, true);
});

test('splash spends the action in both orderings, but healing is still free', () => {
  const s = field(5);
  const mage = add(s, 'potion', 0, { x: 7, y: 8 }, 2);
  add(s, 'sword', 1, { x: 8, y: 8 });
  const attack = { type: 'attack', id: mage.id, cell: { x: 8, y: 8 } };
  const spell = { ...attack, type: 'ability', skill: 'splash' };
  assert.equal(applyCommand(play(s, attack), spell).ok, false);
  const hit = play(s, spell);
  assert.equal(applyCommand(hit, attack).ok, false);
  assert.equal(play(hit, { type: 'ability', id: mage.id, skill: 'self' }).units[0].hp, 4);
});
