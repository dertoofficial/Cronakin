import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCommand, counterattackPreview, createMatch, listBoardTargets } from '../src/game/match.js';
import { equipmentFor, units, weaponFor } from '../src/data/units.js';
import { cellKey } from '../src/map/board.js';
import { weatherFor } from '../src/map/terrain.js';
import { saveLocalMatch, loadLocalMatch } from '../src/ui/local-save.js';
import { forecastFor } from '../src/ui/combat-info.js';

function field() {
  return { ...createMatch(1), turnNumber: 3, terrain: [], mana: [15, 15],
    decks: [['guard', 'sword', 'miner', 'bow'], 'full'] };
}
function add(s, kind, owner, x, y, extra = {}) {
  const unit = { id: s.nextId++, kind, owner, x, y, hp: units[kind].hp, spent: false, cooldowns: {},
    worked: 0, summonedOnTurn: owner + 1, ...equipmentFor(kind), ...extra };
  s.units.push(unit);
  return unit;
}
function play(s, command, player = s.turn) {
  const next = applyCommand(s, command, player);
  assert.equal(next.ok, true, next.message);
  return next.state;
}
const nextTurn = s => play(play(s, { type: 'end' }), { type: 'end' });
const at = (s, unit) => s.units.find(u => u.id === unit.id);
const targets = (s, actor, skill) => listBoardTargets(s, { unitId: actor.id, skill });
const attack = (actor, { x, y }) => ({ type: 'attack', id: actor.id, cell: { x, y } });
const toss = (actor, cell) => ({ ...attack(actor, cell), type: 'ability', skill: 'shieldThrow' });
const broken = { woodenShield: undefined, shield: 0 };

test('a guard costs six, is equipped in the field and in barracks, and cannot throw on recruitment', () => {
  const s = field();
  const enemy = add(s, 'sword', 1, 6, 3);
  const fresh = play(s, { type: 'summon', kind: 'guard', cell: { x: 5, y: 3 } });
  const guard = fresh.units.at(-1);
  assert.equal(fresh.mana[0], 9);
  assert.equal(guard.shield, 3);
  assert.equal(guard.hp, 5);
  assert.equal(guard.woodenShield, true);
  assert.equal(targets(fresh, guard, 'shieldThrow').size, 0);
  assert.equal(applyCommand(fresh, toss(guard, enemy)).ok, false);
  assert.equal(targets(nextTurn(fresh), guard, 'shieldThrow').size, 1);
  assert.equal(at(play(fresh, attack(guard, enemy)), enemy).hp, 3);

  s.estates = [{ houses: [{ x: 5, y: 1, revealed: true, reserve: [{ kind: 'guard', summonedOnTurn: 1 }] }] }, {}];
  s.research[0] = ['defense', 'borderArchers', 'hiddenSupport'];
  const out = play(s, { type: 'estate', order: 'deploy', cell: { x: 5, y: 1 }, slot: 0, to: { x: 4, y: 2 } });
  assert.equal(out.units.at(-1).shield, 3);
  assert.equal(out.units.at(-1).woodenShield, true);
});

test('throw targets one enemy, spends the action and skips exactly three own turns', () => {
  const s = field();
  s.research = [['magic', 'magicReserve', 'recovery', 'attack', 'onslaught', 'unstoppable'], ['attack', 'counterattack']];
  const g = add(s, 'guard', 0, 10, 10);
  const target = add(s, 'sword', 1, 12, 12);
  const near = add(s, 'sword', 1, 11, 11);
  const ally = add(s, 'bow', 0, 10, 9);
  const far = add(s, 'sword', 1, 13, 10);
  for (const cell of [g, ally, far, { x: 10, y: 11 }]) {
    assert.equal(applyCommand(s, toss(g, cell)).ok, false);
  }
  const allowed = targets(s, g, 'shieldThrow');
  assert.equal(allowed.size, 2);
  assert.equal(allowed.get(cellKey(target)).rawDamage, 3.5);
  const cast = play(s, allowed.get(cellKey(target)).command);
  assert.equal(cast.combatCue.kind, 'shieldThrow');
  assert.equal(at(cast, target).hp, 1.5);
  assert.equal(at(cast, near).hp, 5);
  assert.equal(at(cast, g).shield, 3);
  assert.equal(at(cast, g).spent, true);
  assert.equal(cast.pendingCounterattack, undefined);
  assert.equal(targets(cast, g).size, 0);
  assert.equal(applyCommand(cast, attack(g, near)).ok, false);
  const afterAttack = play(s, attack(g, near));
  assert.equal(applyCommand(afterAttack, toss(g, near)).ok, false);
  let wait = cast;
  for (let i = 3; i >= 1; i--) {
    wait = nextTurn(wait);
    assert.equal(at(wait, g).cooldowns.shieldThrow, i);
    assert.equal(applyCommand(wait, toss(g, target)).ok, false);
  }
  const retry = play(nextTurn(wait), toss(g, target));
  assert.equal(at(retry, target), undefined);
  assert.equal(at(retry, g).attackBonusPending, true);
  assert.equal(at(retry, g).cooldowns.shieldThrow, 4);
});

test('a final sliver of wood absorbs the entire impact, never feeds Alchemy, and cannot regenerate', () => {
  const s = field();
  s.research = [['magic', 'alchemy', 'freshPrey'], ['defense', 'shield2']];
  const mage = add(s, 'potion', 0, 8, 10, { hp: 1, attackBonusTurns: 1 });
  const g = add(s, 'guard', 1, 10, 10, { shield: 0.1 });
  const preview = targets(s, mage).get(cellKey(g));
  assert.match(forecastFor(preview), /Щит сломается.*рукопашную/);
  assert.equal(preview.damage, 0);
  assert.equal(preview.shieldDamage, 0.1);
  assert.equal(preview.healing, 0);
  const hit = play(s, attack(mage, g));
  assert.equal(at(hit, mage).hp, 1);
  assert.equal(at(hit, g).hp, 5);
  assert.equal(at(hit, g).woodenShield, undefined);
  assert.equal(at(s, g).woodenShield, true);
  const unarmed = play(hit, { type: 'end' });
  assert.equal(targets(unarmed, g, 'shieldThrow').size, 0);
  const rested = nextTurn(nextTurn(unarmed));
  assert.equal(at(rested, g).shield, 1);
  assert.equal(weaponFor(at(rested, g)).damage, 3.5);
  assert.equal(applyCommand(rested, toss(g, mage)).ok, false);
  const again = play(rested, { type: 'end' });
  assert.equal(targets(again, mage).get(cellKey(g)).damage, 2.3);
});

test('the wooden shield cannot be promoted and never stacks with defense', () => {
  const s = field();
  s.research[0] = ['defense', 'shield2', 'shield3'];
  const g = add(s, 'guard', 0, 10, 10, { shield: 1 });
  const target = add(s, 'bow', 1, 9, 10, { hp: 1 });
  const after = nextTurn(nextTurn(nextTurn(play(s, attack(g, target)))));
  assert.equal(at(after, g).shieldLevel, undefined);
  assert.equal(at(after, g).shield, 1);
  assert.equal(at(after, g).idleTurns, 0);
});

test('a shield broken from two cells away immediately changes the counterattack and its preview', () => {
  const s = field();
  s.research[1] = ['attack', 'counterattack'];
  const mage = add(s, 'potion', 0, 12, 10);
  const g = add(s, 'guard', 1, 10, 10, { shield: 3 });
  assert.equal(targets(s, mage).get(cellKey(g)).counterRisk, true);
  const hit = play(s, attack(mage, g));
  assert.equal(counterattackPreview(hit).damage, 3.5);
  const answer = play(hit, { type: 'counterattack', strike: true, seq: hit.pendingCounterattack.seq }, 1);
  assert.equal(answer.combatCue.kind, 'lunge');
  assert.equal(at(answer, mage).hp, 0.5);
  assert.equal(at(answer, g).x, 10);
  mage.y = 12;
  assert.equal(targets(s, mage).get(cellKey(g)).counterRisk, false);
  assert.equal(play(s, attack(mage, g)).pendingCounterattack, undefined);
});

test('fists reach all adjacent cells but only the four unobstructed cardinal directions at two', () => {
  for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) {
    if (!dx && !dy) continue;
    const s = field();
    const g = add(s, 'guard', 0, 10, 10, broken);
    const foe = add(s, 'sword', 1, 10 + dx, 10 + dy);
    const legal = Math.max(Math.abs(dx), Math.abs(dy)) === 1 || !dx || !dy;
    const allowed = targets(s, g).get(cellKey(foe));
    assert.equal(!!allowed, legal);
    const result = applyCommand(s, attack(g, foe));
    assert.equal(result.ok, legal);
    if (legal) {
      assert.equal(at(result.state, foe).hp, 1.5);
      assert.equal(at(result.state, g).x, 10);
      assert.equal(at(result.state, g).y, 10);
    }
  }
  const s = field();
  const g = add(s, 'guard', 0, 10, 10, broken);
  const foe = add(s, 'bow', 1, 12, 10);
  const middle = { x: 11, y: 10 };
  for (const feature of ['tree', 'rock', undefined, 'mountain']) {
    s.terrain[cellKey(middle)] = { feature, water: !feature };
    assert.equal(applyCommand(s, attack(g, foe)).ok, feature !== 'mountain');
  }
  s.terrain = [];
  add(s, 'sword', 0, 11, 10);
  assert.equal(applyCommand(s, attack(g, foe)).ok, false);
});

test('retreat is straight toward home, respects blockers and wind, and cannot reveal water in advance', () => {
  for (const owner of [0, 1]) {
    const s = field();
    s.turn = owner;
    s.turnNumber += owner;
    const g = add(s, 'guard', owner, 10, 10);
    const step = owner ? 1 : -1;
    const mid = { x: 10, y: 10 + step };
    const dest = { x: 10, y: 10 + 2 * step };
    const retreat = { type: 'move', id: g.id, cell: dest };
    assert.equal(applyCommand(s, { ...retreat, cell: { ...dest, x: 11 } }).ok, false);
    assert.equal(applyCommand(s, { ...retreat, cell: { x: 10, y: 10 - 2 * step } }).ok, false);
    assert.equal(at(play(s, retreat), g).y, dest.y);
    s.weather = 'wind';
    assert.equal(applyCommand(s, retreat).ok, false);
    s.weather = null;
    s.terrain[cellKey(mid)] = { feature: 'mountain' };
    assert.equal(applyCommand(s, retreat).ok, false);
    s.terrain = [];
    const plain = targets(s, g);
    s.terrain[cellKey(mid)] = { water: true };
    assert.deepEqual(targets(s, g), plain);
    const death = play(s, retreat);
    assert.equal(at(death, g), undefined);
    assert.deepEqual(death.helmets, [mid]);
    assert.equal(s.helmets, undefined);
    add(s, 'sword', owner, mid.x, mid.y);
    assert.equal(applyCommand(s, retreat).ok, false);
  }
});

test('equipment determines disruption, shield throwing only hits living targets and respects walls', () => {
  const s = field();
  const g = add(s, 'guard', 0, 8, 14);
  const foe = add(s, 'sword', 1, 8, 16);
  assert.equal(applyCommand(s, toss(g, foe)).ok, false);
  assert.equal(applyCommand(s, toss(g, { x: 8, y: 15 })).ok, false);
  assert.equal(play(s, attack(g, { x: 8, y: 15 })).walls[1], 8);
  s.walls[1] = 0;
  assert.equal(at(play(s, toss(g, foe)), foe).hp, 1.5);
  const site = { kind: 'site', x: 9, y: 14, owner: 1 };
  const bank = { kind: 'bank', x: 7, y: 14, owner: 1, hp: 15 };
  const courier = { kind: 'courier', id: s.nextId++, x: 7, y: 13, owner: 1, hp: 10 };
  s.estates = [{}, { site, bank, courier }];
  assert.equal(applyCommand(s, toss(g, bank)).ok, false);
  assert.equal(applyCommand(s, toss(g, site)).ok, false);
  assert.equal(play(s, toss(g, courier)).estates[1].courier.hp, 6.5);
  assert.equal(play(s, attack(g, site)).estates[1].disrupted, true);
  Object.assign(g, broken);
  assert.equal(applyCommand(s, attack(g, site)).ok, false);
});

test('reflection breaks the returning shield once and cannot grant a free onslaught', () => {
  const s = field();
  s.research[0] = ['attack', 'onslaught'];
  const g = add(s, 'guard', 0, 10, 10);
  const f = add(s, 'sword', 1, 11, 10, { shield: 2, shieldLevel: 3 });
  const next = play(s, toss(g, f));
  assert.equal(at(next, g).hp, 5);
  assert.equal(at(next, g).shield, 0);
  assert.equal(at(next, g).woodenShield, undefined);
  assert.equal(at(next, g).onslaughtTargetId, undefined);
  assert.equal(at(next, f).hp, 5);
});

test('a local game preserves both forms, cooldowns, and helmets after reload', t => {
  const storage = new Map();
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (k, v) => storage.set(k, v), getItem: k => storage.get(k),
  } });
  t.after(() => prev ? Object.defineProperty(globalThis, 'localStorage', prev) : delete globalThis.localStorage);
  const s = createMatch(1);
  s.turnNumber = 5;
  s.weather = weatherFor(s.seed, s.turnNumber);
  s.helmets = [{ x: 8, y: 10 }];
  const g = add(s, 'guard', 0, 10, 10);
  const foe = add(s, 'guard', 1, 12, 10, { shield: 3 });
  const after = play(s, toss(g, foe));
  assert.ok(saveLocalMatch(after));
  const fresh = loadLocalMatch();
  assert.equal(at(fresh, g).cooldowns.shieldThrow, 4);
  assert.equal(at(fresh, g).woodenShield, true);
  assert.equal(at(fresh, foe).woodenShield, undefined);
  assert.deepEqual(fresh.helmets, s.helmets);
});
