import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCommand, counterattackPreview, createMatch, listBoardTargets } from '../src/game/match.js';
import { previewHit } from '../src/game/combat.js';
import { technologies } from '../src/game/research.js';
import { cellKey } from '../src/map/board.js';
import { units } from '../src/data/units.js';

function field(blue = [], red = []) {
  return { ...createMatch(0), turnNumber: 3, mana: [15, 15], terrain: [], research: [blue, red] };
}

function add(state, kind, owner, x, y, options = {}) {
  const unit = { id: state.nextId++, kind, owner, x, y, hp: units[kind].hp, spent: false,
    cooldowns: {}, worked: 0, summonedOnTurn: owner + 1, ...options };
  state.units.push(unit);
  return unit;
}

function play(state, command, owner = state.turn) {
  const result = applyCommand(state, command, owner);
  assert.equal(result.ok, true, result.message);
  return result.state;
}

const end = state => play(state, { type: 'end' });
const at = (state, unit) => state.units.find(item => item.id === unit.id);
const strike = (actor, { x, y }) => ({ type: 'attack', id: actor.id, cell: { x, y } });
const preview = (state, actor, target) => listBoardTargets(state, { unitId: actor.id }).get(cellKey(target));
const answer = (state, strike) => play(state, {
  type: 'counterattack', strike, seq: state.pendingCounterattack.seq,
}, state.pendingCounterattack.owner);

test('sword stance soaks one two-point hit and previews the same result as combat', () => {
  let s = field();
  const defender = add(s, 'sword', 1, 10, 9, {guarding:true});
  const bow = add(s, 'bow', 0, 9, 9);
  const second = add(s, 'bow', 0, 9, 10);
  assert.equal(preview(s, bow, defender).damage, 0);
  s = play(s, strike(bow, defender));
  assert.equal(at(s, defender).hp, 5);
  assert.equal(preview(s, second, defender).damage, 2);
  assert.equal(at(play(s, strike(second, defender)), defender).hp, 3);
});

test('attack upgrades cost 6 and 9 mana, with no partial charge on failure', () => {
  let state = field(['attack']);
  for (const [direction, cost] of [['onslaught', 6], ['unstoppable', 9]]) {
    const buy = { type: 'research', direction };
    const poor = { ...state, mana: [cost - 1, 15] };
    assert.equal(applyCommand(poor, buy).ok, false);
    assert.equal(poor.mana[0], cost - 1);
    const next = play(state, buy);
    assert.equal(next.mana[0], state.mana[0] - cost);
    state = next;
  }
  assert.equal(state.mana[0], 0);
});

test('second-tier upgrades require their own parent, charge once and stay with the buyer', () => {
  for (const [direction, spec] of Object.entries(technologies)) {
    if (!spec.parent) continue;
    const state = field([spec.branch], [spec.branch, spec.parent]);
    const buy = { type: 'research', direction };
    assert.equal(applyCommand(state, buy).ok, false);
    state.research[0].push(spec.parent);
    const next = play(state, buy);
    assert.equal(next.mana[0], 15 - spec.cost);
    assert.ok(next.research[0].includes(direction));
    assert.deepEqual(next.research[1], state.research[1]);
    assert.equal(applyCommand(next, buy).ok, false);
    assert.equal(state.mana[0], 15);
  }
});

test('Unstoppable qualifies at exactly one quarter and awards one ordinary action without a chain', () => {
  let state = field(['attack', 'onslaught', 'unstoppable', 'defense']);
  const actor = add(state, 'sword', 0, 8, 8);
  const first = add(state, 'potion', 1, 9, 8);
  const other = add(state, 'sword', 1, 8, 9);
  const base = structuredClone(state);
  base.research[0] = ['attack', 'onslaught'];
  assert.equal(at(play(base, strike(actor, first)), actor).onslaughtTargetId, undefined);
  state = play(state, strike(actor, first));
  assert.equal(at(state, first).hp, 1);
  assert.equal(at(state, actor).onslaughtTargetId, first.id);
  assert.equal(preview(state, actor, first).grantsAction, true);
  assert.equal(preview(state, actor, other), undefined);
  state = play(state, strike(actor, first));
  assert.equal(at(state, actor).spent, false);
  assert.equal(at(state, actor).unstoppableAction, true);
  assert.equal(state.combatCue.unstoppable, true);
  const next = end(state);
  assert.equal(at(next, actor).idleTurns, 0);
  assert.equal(at(next, actor).unstoppableAction, undefined);
  const walked = play(state, { type: 'move', id: actor.id, cell: { x: 7, y: 8 } });
  assert.equal(at(walked, actor).spent, true);
  assert.equal(at(walked, actor).unstoppableAction, undefined);
  state = play(state, strike(actor, other));
  assert.equal(at(state, other).hp, 2);
  assert.equal(at(state, actor).onslaughtTargetId, undefined);
  assert.equal(applyCommand(state, strike(actor, other)).ok, false);
});

test('Revenge allows repeated optional counters, with neither recursion nor an action charge', () => {
  const state = field(['attack', 'counterattack', 'onslaught'], ['attack', 'counterattack', 'revenge']);
  const actor = add(state, 'bow', 0, 8, 8);
  const defender = add(state, 'sword', 1, 9, 8);
  for (const revenge of [false, true]) {
    const start = structuredClone(state);
    if (!revenge) start.research[1].pop();
    let next = play(start, strike(actor, defender));
    assert.equal(counterattackPreview(next).damage, 3);
    const skipped = answer(next, false);
    assert.ok(play(skipped, strike(actor, defender)).pendingCounterattack);
    next = answer(next, true);
    assert.equal(next.pendingCounterattack, undefined);
    assert.equal(at(next, defender).spent, false);
    next = play(next, strike(actor, defender));
    assert.equal(Boolean(next.pendingCounterattack), revenge);
    if (revenge) {
      next = answer(next, true);
      assert.equal(at(next, actor), undefined);
      assert.equal(next.pendingCounterattack, undefined);
      assert.equal(at(end(next), defender).spent, false);
    }
  }
});

test('Shield III requires breaking level II after research and another two idle turns', () => {
  const start = field([], ['defense', 'shield2']);
  const attacker = add(start, 'sword', 0, 7, 7);
  const defender = add(start, 'sword', 1, 7, 8, { shield: 1, shieldLevel: 2 });
  for (const before of [false, true]) {
    let state = structuredClone(start);
    if (before) state.research[1].push('shield3');
    state = play(state, strike(attacker, defender));
    assert.equal(Boolean(at(state, defender).shield3Pending), before);
    state = end(state);
    if (!before) state = play(state, { type: 'research', direction: 'shield3' });
    state = end(end(state));
    assert.equal(at(state, defender).shield, 0);
    state = end(end(state));
    assert.equal(at(state, defender).shield, 1);
    assert.equal(at(state, defender).shieldLevel, before ? 3 : undefined);
    assert.equal(at(state, defender).shield3Pending, undefined);
  }
});

test('reflection takes the shield before HP, never bounces back and suppresses a counter against a dead attacker', () => {
  const state = field(['defense', 'shield2', 'shield3'], ['defense', 'shield2', 'shield3', 'attack', 'counterattack']);
  const attacker = add(state, 'sword', 0, 7, 7, { shield: 1, shieldLevel: 3 });
  const defender = add(state, 'sword', 1, 7, 8, { shield: 1, shieldLevel: 3 });
  const large = previewHit({ ...defender, hp: 10 }, 10);
  assert.equal(large.damage, 8);
  assert.equal(large.reflection, 5);
  assert.equal(previewHit(defender, 1).reflection, 2.5);
  const plan = preview(state, attacker, defender);
  assert.equal(plan.reflectedShieldDamage, 1);
  assert.equal(plan.reflectedDamage, 3);
  const next = play(state, plan.command);
  assert.equal(next.combatCue.reflections.length, 1);
  assert.equal(at(next, attacker).hp, 2);
  assert.equal(at(next, defender).hp, 4);
  assert.equal(at(next, attacker).shield3Pending, undefined);
  assert.equal(at(next, defender).shield3Pending, undefined);
  assert.ok(next.pendingCounterattack);
  attacker.shield = 0;
  delete attacker.shieldLevel;
  assert.equal(preview(state, attacker, defender).counterRisk, false);
  const fatal = play(state, plan.command);
  assert.equal(at(fatal, attacker), undefined);
  assert.equal(fatal.pendingCounterattack, undefined);
});

test('Fresh Prey multiplies only actual HP loss on full targets and never resurrects a mage', () => {
  const state = field(['magic', 'alchemy', 'freshPrey']);
  const mage = add(state, 'potion', 0, 8, 8, { hp: 1 });
  const target = add(state, 'sword', 1, 8, 9, { shield: 1, shieldLevel: 2 });
  const plan = preview(state, mage, target);
  assert.equal(plan.damage, 1.3);
  assert.equal(plan.healing, 1.9);
  assert.equal(at(play(state, plan.command), mage).hp, 2.9);
  target.hp = 4.9;
  assert.equal(preview(state, mage, target).healing, 1.3);
  target.hp = 1;
  assert.equal(preview(state, mage, target).healing, 1);
  target.shieldLevel = 3;
  assert.equal(preview(state, mage, target).healing, 0);
  assert.equal(at(play(state, plan.command), mage), undefined);
});

test('Recovery works once per mage per life even when splash defeats multiple units at once', () => {
  let state = field(['magic', 'magicReserve', 'recovery', 'alchemy', 'freshPrey']);
  const mage = add(state, 'potion', 0, 8, 8, { hp: 1 });
  add(state, 'bow', 1, 10, 8, { hp: 3 });
  add(state, 'sword', 1, 10, 9, { hp: 1.1 });
  add(state, 'bow', 1, 8, 10, { hp: 3 });
  const cast = cell => ({ type: 'ability', skill: 'splash', id: mage.id, cell });
  state = play(state, cast({ x: 10, y: 8 }));
  assert.equal(state.units.length, 2);
  assert.equal(at(state, mage).cooldowns.splash, 0);
  assert.equal(at(state, mage).hp, 3);
  assert.equal(at(state, mage).spent, true);
  assert.equal(state.combatCue.recovery, true);
  state = play(state, cast({ x: 8, y: 10 }));
  assert.equal(state.units.length, 1);
  assert.equal(at(state, mage).hp, 3);
  assert.equal(at(state, mage).cooldowns.splash, 2);
  assert.equal(applyCommand(state, cast({ x: 9, y: 8 })).ok, false);
  assert.equal(at(end(state), mage).recoveryUsed, true);
});

test('a supported shot respects walls, reveals one occupied barracks and is shared across all archers', () => {
  let state = field(['defense', 'borderArchers', 'hiddenSupport']);
  state.estates = [{ houses: [{ x: 5, y: 1, revealed: false, reserve: [{ kind: 'sword' }] }] }, {}];
  const archer = add(state, 'bow', 0, 8, 8);
  const other = add(state, 'bow', 0, 8, 9);
  const defender = add(state, 'sword', 1, 11, 8);
  const blocked = add(state, 'bow', 0, 5, 3);
  const outside = add(state, 'sword', 1, 5, 6);
  assert.equal(preview(state, blocked, outside), undefined);
  assert.equal(preview(state, archer, defender).support, true);
  assert.equal(state.estates[0].houses[0].revealed, false);
  const covered = structuredClone(state);
  covered.terrain[cellKey({ x: 9, y: 8 })] = { feature: 'tree' };
  covered.terrain[cellKey({ x: 10, y: 8 })] = { feature: 'rock' };
  assert.equal(preview(covered, archer, defender).miss, 62.5);
  const aimed = play(covered, { type: 'ability', skill: 'aim', id: archer.id });
  assert.equal(preview(aimed, archer, defender).miss, 0);
  state = play(state, strike(archer, defender));
  assert.equal(state.estates[0].houses[0].revealed, true);
  assert.equal(at(state, defender).hp, 3);
  assert.equal(preview(state, other, defender), undefined);
  state = end(end(state));
  assert.equal(preview(state, other, defender).support, true);
  state.estates[0].houses[0].reserve = [];
  assert.equal(preview(state, other, defender), undefined);
});

test('Recovery cannot resurrect the caster of a splash reflected by Shield III', () => {
  const state = field(['magic', 'magicReserve', 'recovery']);
  const mage = add(state, 'potion', 0, 7, 7, { hp: 2 });
  const shielded = add(state, 'sword', 1, 9, 8, { shield: 1, shieldLevel: 3 });
  const victim = add(state, 'bow', 1, 9, 7, { hp: 3 });
  const next = play(state, { type: 'ability', skill: 'splash', id: mage.id, cell: { x: 9, y: 7 } });
  assert.equal(at(next, mage), undefined);
  assert.equal(at(next, victim), undefined);
  assert.equal(at(next, shielded).hp, 5);
  assert.equal(next.combatCue.reflections.length, 1);
  assert.equal(next.combatCue.recovery, undefined);
  assert.equal(next.pendingCounterattack, undefined);
});

test('bank, courier and site are distinct targets for attacks and area spells', () => {
  let state = field(['attack', 'onslaught', 'magic', 'alchemy', 'freshPrey']);
  state.mana[0] = 1;
  const sword = add(state, 'sword', 0, 7, 16);
  const mage = add(state, 'potion', 0, 7, 18, { hp: 1 });
  const bank = { x: 8, y: 16, owner: 1, kind: 'bank', hp: 3, stored: 4 };
  const site = { x: 8, y: 17, owner: 1, kind: 'site', hp: 1 };
  const courier = { x: 8, y: 18, owner: 1, kind: 'courier', hp: 10, id: state.nextId++ };
  state.estates = [{}, { bank, site, courier }];
  assert.equal(preview(state, mage, bank), undefined);
  assert.equal(preview(state, mage, site), undefined);
  assert.equal(preview(state, sword, site).asset, true);
  assert.equal(play(state, strike(sword, site)).estates[1].disrupted, true);
  const splash = play(state, { type: 'ability', id: mage.id, skill: 'splash', cell: { x: 8, y: 17 } });
  assert.equal(splash.estates[1].courier.hp, 8.9);
  assert.equal(splash.estates[1].bank.hp, 3);
  assert.equal(splash.estates[1].site.hp, 1);
  state = play(state, strike(sword, bank));
  assert.equal(state.mana[0], 5);
  assert.equal(at(state, sword).attackBonusPending, undefined);
  state = play(state, strike(mage, courier));
  assert.equal(at(state, mage).hp, 4);
  assert.equal(at(state, mage).onslaughtTargetId, courier.id);
  state = play(state, strike(mage, courier));
  assert.equal(state.estates[1].courier.hp, 3.4);
});
