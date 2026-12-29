import assert from 'node:assert/strict';
import test from 'node:test';
import { abilityCooldown } from '../src/game/abilities.js';
import { applyCommand, counterattackPreview, createMatch, listBoardTargets } from '../src/game/match.js';
import { units } from '../src/data/units.js';
import { cellKey } from '../src/map/board.js';
import { visibleTerrain } from '../src/map/terrain.js';

test('commands share a read-only landscape while keeping state and hidden terrain separate', () => {
  const first = createMatch(0);
  first.terrain.forEach(Object.freeze);
  Object.freeze(first.terrain);
  const visible = visibleTerrain(first.terrain);
  const next = applyCommand(first, { type:'research', direction:'economy' }).state;
  const last = applyCommand(next, { type:'end' }).state;
  assert.equal(last.terrain, first.terrain);
  assert.equal(visibleTerrain(last.terrain), visible);
  assert.notEqual(visible, first.terrain);
  assert.notEqual(next.research[0], last.research[0]);
  assert.deepEqual(first.research, [[], []]);
  assert.deepEqual(first.mana, [5, 5]);
  assert.deepEqual(last.mana, [0, 5]);
});

function field() {
  return { ...createMatch(0), turnNumber: 3, terrain: Array(400).fill(null), estates: [{}, {}] };
}

function add(state, kind, x, y, owner = 0) {
  const unit = { id: state.nextId++, kind, owner, x, y, hp: units[kind].hp,
    spent: false, worked: 0, cooldowns: {}, summonedOnTurn: owner + 1 };
  state.units.push(unit);
  return unit;
}

function play(state, command) {
  const result = applyCommand(state, command);
  assert.equal(result.ok, true, result.message);
  return result.state;
}

const cast = (unit, skill, cell) => ({ type: 'ability', id: unit.id, skill, cell });
const move = (unit, x, y) => ({ type: 'move', id: unit.id, cell: { x, y } });
const end = state => play(state, { type: 'end' });
const at = (state, actor) => state.units.find(u => u.id === actor.id);
const swamp = { biome: 'swamp', water: true, feature: null };
const mountain = { biome: 'earth', water: false, feature: 'mountain' };

test('a missed wall shot spends the action but leaves the first-hit siege bonus intact', () => {
  const state = field();
  state.turnNumber = 31;
  const bow = add(state, 'bow', 9, 13);
  const other = add(state, 'sword', 10, 14);
  const cell = { x: 9, y: 15 };
  state.terrain[cellKey({ x: 9, y: 14 })] = { feature: 'tree' };
  const preview = (s, actor) => listBoardTargets(s, { unitId: actor.id }).get(cellKey(cell));
  const first = preview(state, bow);
  assert.equal(first.miss, 50);
  assert.equal(first.damage, 3);
  const missed = play(state, first.command);
  assert.equal(missed.combatCue.blocked, true);
  assert.equal(missed.walls[1], 10);
  assert.equal(missed.wallDamage[0], 0);
  assert.ok(at(missed, bow).spent);
  assert.equal(preview(missed, other).damage, 4);
  const aimed = play(state, cast(bow, 'aim'));
  assert.equal(preview(aimed, bow).miss, 0);
  const hit = play(aimed, first.command);
  assert.equal(hit.walls[1], 7);
  assert.equal(preview(hit, other).damage, 3);
});

test('unused aim expires before an enemy turn, including with no defense research', () => {
  const s = field();
  s.research[0] = ['attack', 'counterattack'];
  const bow = add(s, 'bow', 8, 9);
  const attacker = add(s, 'spear', 10, 9, 1);
  s.terrain[cellKey({x:9, y:9})] = {feature:'tree'};
  const next = end(play(s, cast(bow, 'aim')));
  const attacked = play(next, {type:'attack', id:attacker.id, cell:{x:8,y:9}});
  assert.equal(counterattackPreview(attacked).miss, 50);
});

test('area healing uses maximum HP for all adjacent living allies and ignores buildings', () => {
  const s = field();
  const mage = add(s, 'potion', 3, 2);
  const miner = add(s, 'miner', 2, 3);
  const enemy = add(s, 'bow', 3, 3, 1);
  mage.hp = miner.hp = enemy.hp = 1;
  s.estates[0].courier = {kind:'courier', id:s.nextId++, owner:0, x:4, y:2, hp:4};
  s.estates[0].bank = {kind:'bank', owner:0, x:4, y:3, hp:9, stored:0};
  const after = play(s, cast(mage, 'heal'));
  assert.equal(at(after, mage).hp, 1);
  assert.equal(at(after, miner).hp, 1.7);
  assert.equal(at(after, enemy).hp, 1);
  assert.equal(after.estates[0].courier.hp, 6.5);
  assert.equal(after.estates[0].bank.hp, 9);
  assert.equal(at(after, mage).spent, false);
});

test('the cooldown shown in the guide counts skipped own turns, with and without Magic Reserve', () => {
  for (const reserve of [false, true]) {
    let s = field();
    if (reserve) s.research[0] = ['magic', 'magicReserve'];
    const mage = add(s, 'potion', 9, 7);
    mage.hp = 1;
    const cooldown = abilityCooldown(s, 0, 'self');
    assert.equal(cooldown, reserve ? 2 : 3);
    assert.equal(abilityCooldown(s, 0, 'guard'), 2);
    const command = cast(mage, 'self');
    s = play(s, command);
    assert.equal(at(s, mage).hp, 3.5);
    for (let n = 0; n <= cooldown; n++) {
      assert.equal(applyCommand(s, command).ok, false);
      s = end(end(s));
    }
    assert.equal(at(play(s, command), mage).hp, 5);
  }
});

test('a failed mountain leap never parks a spearman on the mountain or exposes the hidden shore', () => {
  const s = field();
  const spear = add(s, 'spear', 2, 9);
  s.terrain[cellKey({x:3,y:9})] = mountain;
  s.terrain[cellKey({x:4,y:9})] = swamp;
  s.terrain[cellKey({x:5,y:9})] = mountain;
  const visible = { ...s, terrain: visibleTerrain(s.terrain) };
  assert.deepEqual(listBoardTargets(s,{unitId:spear.id}), listBoardTargets(visible,{unitId:spear.id}));
  const next = play(s, move(spear, 4, 9));
  assert.equal(at(next, spear).x, 2);
  assert.equal(at(next, spear).spent, true);
});

test('a bent two-cell crossing ends on the chosen clear tile and a straight bridge spans two water tiles', () => {
  const s = field();
  const spear = add(s, 'spear', 2, 9);
  s.terrain[cellKey({x:3,y:10})] = swamp;
  const bend = play(s, move(spear, 4, 10));
  assert.deepEqual(bend.combatCue.to, {x:4,y:10});
  assert.equal(bend.combatCue.kind, 'bridge');
  s.terrain[cellKey({x:4,y:11})] = swamp;
  const bridge = play(s, move(spear, 3, 10));
  assert.deepEqual(bridge.combatCue.to, {x:5,y:12});
});

test('vault can clear units and a second-tile mountain but cannot cross structures or allow a later move', () => {
  const s = field();
  const spear = add(s, 'spear', 4, 2);
  s.estates[0].courier = {kind:'courier', id:s.nextId++, owner:0, x:5, y:2, hp:10};
  const jump = cast(spear, 'vault', {x:7,y:2});
  s.estates[0].bank = {kind:'bank', owner:0, x:6,y:2,hp:15,stored:0};
  assert.equal(applyCommand(s,jump).ok, false);
  s.estates[0].bank.x = 3;
  const next = play(s, jump);
  assert.equal(at(next, spear).x, 7);
  assert.equal(at(next, spear).spent, false);
  assert.equal(applyCommand(next, move(spear, 8, 2)).ok, false);
  const f = field();
  const fighter = add(f,'spear',2,7);
  const obstacle = {x:4,y:7};
  const leap = cast(fighter,'vault',{x:5,y:7});
  f.terrain[cellKey(obstacle)] = mountain;
  assert.ok(applyCommand(f,leap).ok);
  f.terrain[cellKey({x:3,y:7})] = mountain;
  assert.equal(applyCommand(f,leap).ok, false);
});

test('vault respects summon timing, breached borders, and restrictions inside the opposing realm', () => {
  const s = field();
  const spear = add(s, 'spear', 5, 13);
  const jump = cast(spear, 'vault', {x:5, y:16});
  assert.equal(applyCommand(s, jump).ok, false);
  s.walls[1] = 0;
  spear.summonedOnTurn = s.turnNumber;
  assert.equal(applyCommand(s, jump).ok, false);
  spear.summonedOnTurn = 1;
  add(s, 'sword', 5, 14, 1);
  add(s, 'bow', 5, 15);
  const next = play(s, jump);
  assert.equal(at(next, spear).y, 16);
  at(next, spear).cooldowns.vault = 0;
  assert.equal(applyCommand(next, cast(spear, 'vault', {x:5, y:13})).ok, false);
});

test('an area potion deals four in the centre, 2.5 to neighbours, and respects sides and walls', () => {
  const s = field();
  const mage = add(s, 'potion', 6, 12);
  const centre = add(s, 'sword', 6, 14, 1);
  const edge = add(s, 'sword', 5, 14, 1);
  const ally = add(s, 'sword', 7, 14);
  const sheltered = add(s, 'sword', 6, 15, 1);
  const splash = cast(mage, 'splash', {x:6, y:14});
  const hit = play(s, splash);
  assert.equal(at(hit, centre).hp, 1);
  assert.equal(at(hit, edge).hp, 2.5);
  assert.equal(at(hit, ally).hp, 5);
  assert.equal(at(hit, sheltered).hp, 5);
  assert.equal(at(hit, mage).spent, false);
  s.walls[1] = 0;
  assert.equal(at(play(s, splash), sheltered).hp, 2.5);
});
