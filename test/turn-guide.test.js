import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCommand, createMatch, hasSummon, lastRound, listBoardTargets,
  skippedAction, unitActionKind } from '../src/game/match.js';
import { thrones } from '../src/map/board.js';
import { bankSites, exitSites, towers } from '../src/game/infrastructure.js';
import { directionNames, technologies } from '../src/game/research.js';
import { erosionRound } from '../src/game/siege.js';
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
    assert.equal(hasSummon(state), false);
    state.mana[owner] = 4;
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

function estateTurn(owner = 0) {
  const state = createMatch(0);
  state.turn = owner;
  state.turnNumber = 9 + owner;
  state.decks[owner] = ['spear'];
  state.mana[owner] = 0;
  state.research[owner] = [...Object.keys(directionNames), ...Object.keys(technologies)];
  state.estates = [{}, {}];
  state.estates[owner] = { expanded: true, houses: towers(owner).map(tower => ({
    ...tower, revealed: false, reserve: [{ kind: 'spear', summonedOnTurn: 3 }],
  })) };
  return state;
}

function checkEstateHint(state, pattern) {
  const guide = describeTurn(state, 0, 0);
  assert.equal(guide.summon, false);
  assert.match(guide.status, /владения/);
  assert.match(guide.tip, pattern);
  assert.match(guide.idle.title, pattern);
  assert.match(guide.idle.hint, /Владения/);
  assert.equal(skippedAction(state), null);
}

test('an empty wallet still allows releasing the garrison or placing barracks, unless all exits are occupied', () => {
  const s = estateTurn(1);
  const houses = s.estates[1].houses;
  assert.match(describeTurn(s,0,0).idle.title, /Действий не осталось/);
  houses[0].revealed = true;
  checkEstateHint(s, /вывести гарнизон/);
  for (const cell of exitSites(s, 1, houses[0])) {
    s.units.push({ ...cell, id: s.nextId++, owner: 1, kind: 'sword', spent: true, cooldowns: { guard: 1 } });
  }
  assert.match(describeTurn(s,0,0).idle.title, /Действий не осталось/);
  houses.pop();
  checkEstateHint(s, /разместить казарму/);
  s.pendingCounterattack = { owner: 0 };
  assert.doesNotMatch(describeTurn(s,0,0).tip, /казарму/);
});

test('the turn guide checks construction prices, free cells, and bank transfers already in transit', () => {
  const s = estateTurn();
  const side = s.estates[0];
  side.expanded = false;
  s.mana[0] = 4;
  checkEstateHint(s, /расширить шахту/);
  side.disrupted = true;
  assert.match(describeTurn(s,0,0).tip, /Действий не осталось/);
  s.mana[0] = 5;
  checkEstateHint(s, /расширить шахту/);
  s.units.push({ x: 1, y: 1, id: s.nextId++, owner: 0, kind: 'sword', spent: true, cooldowns: { guard: 1 } });
  assert.match(describeTurn(s,0,0).tip, /Действий не осталось/);
  s.turnNumber = 47;
  s.recruits = 2;
  s.mana[0] = 6;
  checkEstateHint(s, /построить Манобанк/);
  const bank = play(s, { type:'estate', order:'bank', cell:bankSites(s,0)[0] });
  bank.estates[0].bank.stored = 2;
  checkEstateHint(bank, /забрать ману/);
  const transit = play(bank, { type:'estate', order:'withdraw', amount:2 });
  assert.match(describeTurn(transit,0,0).tip, /Действий не осталось/);
});

test('one vacant site is enough to rebuild a bank only if a courier is still alive', () => {
  const s = estateTurn();
  s.turnNumber = 47;
  s.recruits = 2;
  s.mana[0] = 6;
  const [last, ...others] = bankSites(s,0);
  for (const cell of others) {
    s.units.push({ ...cell, id: s.nextId++, owner: 0, kind: 'sword', spent: true, cooldowns: { guard: 1 } });
  }
  assert.deepEqual(bankSites(s,0), []);
  const build = { type:'estate', order:'bank', cell:last };
  assert.equal(applyCommand(s,build).ok, false);
  assert.match(describeTurn(s,0,0).tip, /Действий не осталось/);
  const survivor = s.units.pop();
  s.estates[0].courier = { ...survivor, kind:'courier', hp:10 };
  assert.deepEqual(bankSites(s,0), [last]);
  checkEstateHint(s, /построить Манобанк/);
  assert.equal(play(s,build).estates[0].courier.id, survivor.id);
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
  state.turnNumber = 2 * (erosionRound - 2);
  assert.match(siegeNotice(state), /призыв/);
  const warning = end(state);
  assert.match(siegeNotice(warning), /следующего раунда/);
  const siege = end(end(warning));
  assert.deepEqual(siege.walls, [9, 9]);
  assert.match(siegeNotice(siege), /осада/);
  const opening = { ...siege, walls: [1, 2] };
  const breach = end(end(opening));
  assert.deepEqual(breach.breachedAt, [erosionRound + 1, null]);
  assert.deepEqual(end(end(breach)).breachedAt, [erosionRound + 1, erosionRound + 2]);
  siege.walls = [0, 0];
  assert.match(siegeNotice(siege), /осада/);
  siege.turnNumber = lastRound * 2;
  siege.wallDamage = [7, 3];
  siege.territory = [3, 7];
  assert.match(siegeNotice(siege), /Синие 3 · Красные 7/);
  assert.equal(end(siege).winner, 1);
});
