import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand, assaultRound, createMatch, listBoardTargets, nextMana, siegeStartRound } from '../src/game/match.js';
import {
  capacity, visibleEstates, houses, assetAt, hitAsset, towers, barracksDistance,
  barracksSites, barracksAt, buildingCell, canRelease, assetDescription, remainingShifts,
} from '../src/game/infrastructure.js';
import { forecastFor, unitCondition } from '../src/ui/combat-info.js';
import { directionNames, technologies } from '../src/game/research.js';
import { loadLocalMatch, saveLocalMatch } from '../src/ui/local-save.js';
import { weatherFor } from '../src/map/terrain.js';
import { cellKey, isHall, isMine, kingdomOwner, size } from '../src/map/board.js';

function match(round = 2) {
  const state = createMatch(0);
  state.turnNumber = 2 * round - 1;
  state.weather = weatherFor(state.seed, state.turnNumber);
  state.research[0] = [...Object.keys(directionNames), ...Object.keys(technologies)];
  state.mana[0] = 20;
  return state;
}
function play(state, command) {
  const result = applyCommand(state, command);
  assert.ok(result.ok, result.message);
  return result.state;
}
const act = (state, order, data) => play(state, { type:'estate', order, ...data });
const summon = (state, kind, x, y) => play(state, { type:'summon', kind, cell:{x, y} });
const end = state => play(state, { type:'end' });
const round = state => end(end(state));
const assertRestores = (t, state) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  let save;
  Object.defineProperty(globalThis, 'localStorage', { configurable:true, value:{
    setItem: (_, text) => { save = text; }, getItem: () => save,
  } });
  assert.ok(saveLocalMatch(state));
  assert.deepEqual(loadLocalMatch(), state);
};

test('each second tier requires both the branch and the specific parent', () => {
  assert.equal(Object.keys(technologies).length, 16);
  for (const [id, tech] of Object.entries(technologies)) {
    const state = match();
    state.research[0] = [tech.branch];
    const cmd = { type:'research', direction:id };
    if (tech.parent) {
      assert.equal(applyCommand(state, cmd).ok, false);
      state.research[0].push(tech.parent);
    }
    const next = play(state, cmd);
    assert.equal(next.mana[0], 20 - tech.cost);
    assert.equal(applyCommand(next, cmd).ok, false);
    assert.equal(state.mana[0], 20);
  }
});

test('mine pauses exactly three paydays, then opens six slots with a one-time morale bonus', t => {
  let s = match();
  for (let x = 0; x < 3; x++) s = summon(s, 'miner', x, 3);
  assert.ok(s.units.every(m => m.inspired));
  s = act(s, 'expand');
  assert.equal(s.mana[0], 10);
  for (let n = 1; n <= 3; n++) {
    assert.equal(nextMana(s, 0), 10 + n);
    s = round(s);
    assert.equal(s.mana[0], 10 + n);
    assert.ok(s.units.every(m => m.worked === 0));
    assert.equal(capacity(s, 0), 3);
  }
  assert.equal(nextMana(s, 0), 20);
  s = round(s);
  assert.equal(capacity(s, 0), 6);
  assert.equal(listBoardTargets(s, {summonKind:'miner'}).size, 3);
  for (let x = 0; x < 3; x++) s = summon(s, 'miner', x, 1);
  assert.ok(s.units.every(m => m.inspired));
  assertRestores(t, s);
  for (let i = 0; i < 5; i++) s = round(s);
  assert.equal(s.units.length, 3);
  assert.equal(round(s).units.length, 0);
});

test('construction has 10% strength without HP and counts the remaining missed paydays only', t => {
  let s = act(match(), 'expand');
  const site = s.estates[0].site;
  assert.equal(site.strength, 10);
  assert.ok(!Object.hasOwn(site, 'hp'));
  assert.match(assetDescription(site), /10%.*50%/);
  const corrupted = structuredClone(s);
  corrupted.estates[0].site.hp = 100;
  assert.equal(saveLocalMatch(corrupted), false);
  assert.doesNotMatch(assetDescription(site), /HP|NaN|undefined/);
  assertRestores(t, s);
  for (const remaining of [3, 2, 1, 0]) {
    assert.equal(remainingShifts(s.estates[0].site, s.turnNumber), remaining);
    s = end(s);
    assert.equal(remainingShifts(s.estates[0].site, s.turnNumber), remaining);
    s = end(s);
  }
  assert.equal(s.estates[0].site, undefined);
  assert.equal(s.estates[0].expanded, true);
});

test('legacy 1 HP construction survives save/load and disruption never does arithmetic on missing HP', t => {
  const s = act(match(), 'expand');
  const site = s.estates[0].site;
  const legacy = structuredClone(s);
  const oldSite = legacy.estates[0].site;
  delete oldSite.strength;
  oldSite.hp = 1;
  assertRestores(t, legacy);
  assert.equal(assetDescription(oldSite), assetDescription(site));
  for (const state of [s, loadLocalMatch()]) {
    const before = state.estates[0].site;
    const hp = before.hp;
    hitAsset(state, before);
    assert.equal(before.hp, hp);
    assert.equal(state.estates[0].site, undefined);
    assert.equal(state.estates[0].disrupted, true);
    assert.doesNotMatch(state.lastEvent, /HP|NaN|undefined/);
  }
});

test('bank delivers exactly once, protects cargo in transit and honours storage limits', t => {
  let s = act(match(), 'bank', {cell:{ x:7, y:2 }});
  assert.equal(s.mana[0], 14);
  assert.equal(s.estates[0].courier.hp, 10);
  assert.equal(assetAt(s,{x:7,y:2}).hp, 15);
  for (const amount of [0,-1,6,1.5,'1']) assert.equal(applyCommand(s, {type:'estate',order:'deposit',amount}).ok, false);
  s = act(s, 'deposit', {amount:5});
  assert.equal(s.mana[0], 9);
  assert.equal(s.estates[0].bank.stored, 0);
  assert.equal(applyCommand(s, {type:'estate',order:'deposit',amount:1}).ok, false);
  assertRestores(t, s);
  s = round(s);
  assert.equal(s.estates[0].bank.stored, 5);
  s = act(s, 'withdraw', {amount:3});
  assert.equal(s.estates[0].bank.stored, 2);
  assert.equal(nextMana(s,0), 14);
  s = round(s);
  assert.equal(s.mana[0], 14);
  assert.equal(s.estates[0].courier.cargo, undefined);
});

test('barracks keep the reserve private, then release only to free positions near an intruder', t => {
  const cell = {x:5,y:1};
  let s = act(match(), 'barracks', {cell});
  s = act(s, 'recruit', {cell, kind:'sword'});
  assert.equal(houses(s,0)[0].reserve.length,1);
  assert.deepEqual(visibleEstates(s,1)[0].houses,[]);
  const cmd = { type:'estate', order:'deploy', cell, slot:0, to:{x:4,y:2} };
  assert.equal(applyCommand(s,cmd).ok,false);
  assertRestores(t,s);
  s.units.push({id: s.nextId++,kind:'sword',x:5,y:6,hp:5,owner:1,worked:0,spent:false,cooldowns:{},summonedOnTurn:1});
  assert.equal(applyCommand(s,{...cmd,to:{x:18,y:1}}).ok,false);
  s = play(s,cmd);
  assert.equal(s.units.at(-1).kind,'sword');
  assert.equal(houses(s,0)[0].revealed,true);
  assert.deepEqual(visibleEstates(s,1)[0].houses,[{...cell,revealed:true}]);
});

test('each tower covers a unique 4 × 3 footprint next to its wall on either side', () => {
  for (const owner of [0, 1]) {
    const cells = new Set();
    for (const t of towers(owner)) {
      let count = 0;
      for (let x = 0; x < size; x++) for (let y = 0; y < size; y++) {
        const c = { x, y };
        if (barracksDistance(t, c) !== 0) continue;
        count++;
        assert.equal(kingdomOwner(c), owner);
        assert.equal(isHall(c) || isMine(c, owner, true) || cells.has(cellKey(c)), false);
        assert.ok(y >= (owner ? 16 : 1) && y <= (owner ? 18 : 3));
        cells.add(cellKey(c));
      }
      assert.equal(count, 12);
    }
    assert.equal(cells.size, 36);
  }
});

test('dropping a card in the hall recruits directly and never exposes a third unit or a private buff', t => {
  const tower = { x: 17, y: 1 };
  let s = act(match(), 'barracks', { cell:tower });
  const corner = { x: 19, y: 3 };
  const order = listBoardTargets(s, {summonKind:'bow'}).get(cellKey(corner));
  assert.deepEqual(order.garrison, tower);
  s = play(s, order.command);
  s = summon(s, 'sword', 16, 1);
  assert.equal(s.mana[0], 14);
  assert.equal(s.units.length, 0);
  assert.equal(s.nextId, 1);
  assert.deepEqual(barracksAt(s, 0, corner).reserve.map(r => r.kind), ['bow', 'sword']);
  assert.equal(listBoardTargets(s, {summonKind:'sword'}).has(cellKey(corner)), false);
  assert.equal(applyCommand(s, order.command).ok, false);
  s = summon(s, 'bow', 19, 0);
  assert.equal(s.units.length, 1);
  assert.match(unitCondition(s,s.units[0],0), /Скрытая поддержка/);
  assert.doesNotMatch(unitCondition(s,s.units[0],1), /Скрытая поддержка/);
  assert.deepEqual(visibleEstates(s,1)[0].houses, []);
  assertRestores(t, s);
});

test('bank placement and enemy approach use the outer boundary, not the old tower radius', () => {
  const tower = { x:5, y:1 }, corner = { x:7, y:3 };
  const s = act(match(), 'barracks', {cell:tower});
  assert.equal(buildingCell(s,0,corner),false);
  const bank = act(match(), 'bank', {cell:corner});
  assert.equal(barracksSites(bank,0).some(t => t.x === 5),false);
  assert.equal(applyCommand(bank,{type:'estate',order:'barracks',cell:tower}).ok,false);
  s.units.push({owner:1,kind:'sword',x:11,y:8});
  assert.equal(canRelease(s,0,houses(s,0)[0]),false);
  s.units[0].y = 7;
  assert.equal(canRelease(s,0,houses(s,0)[0]),true);
});

test('tempo rewards the first wall strike per turn, independently of wall erosion', t => {
  const prep = r => {
    const s = match(r);
    s.units = [8,9].map(x => ({id:s.nextId++,owner:0,kind:'sword',x,y:14,worked:0,hp:5,spent:false,cooldowns:{},summonedOnTurn:1}));
    return s;
  };
  const strike = id => ({type:'attack',id,cell:{x:9,y:15}});
  assert.equal(play(prep(assaultRound - 1),strike(1)).walls[1],7);
  const s = prep(assaultRound);
  assert.equal(round(s).walls[1],9);
  assert.equal(listBoardTargets(s,{unitId:1}).get(cellKey(strike(1).cell)).damage,4);
  const first = play(s,strike(1));
  assert.equal(first.walls[1],6);
  assertRestores(t,first);
  assert.equal(play(first,strike(2)).walls[1],3);
  assert.equal(play(round(first),strike(1)).walls[1],1);
});

test('only invaders beyond a breached wall restrict nearby reinforcements, even before round 21', () => {
  let s = match(siegeStartRound - 1);
  s.walls[0] = 0;
  s.units.push({id:s.nextId++,kind:'bow',x:4,y:2,hp:4,owner:1,worked:0,spent:false,cooldowns:{},summonedOnTurn:1});
  const cmd = {type:'summon',kind:'sword',cell:{x:3,y:3}};
  assert.equal(applyCommand(s,cmd).ok, false);
  s = round(s);
  assert.equal(applyCommand(s,cmd).ok, false);
  assert.ok(!listBoardTargets(s,{summonKind:'sword'}).has(cellKey(cmd.cell)));
  assert.ok(applyCommand(s,{...cmd,cell:{x:6,y:3}}).ok);
  s.units[0].y = 4;
  assert.ok(applyCommand(s,cmd).ok);
});

test('a destroyed bank yields only stored mana, returning an undelivered deposit to the sender', t => {
  let s = act(match(), 'bank', {cell:{x:7, y:2}});
  s = round(act(s, 'deposit', {amount:4}));
  s = end(act(s, 'deposit', {amount:3}));
  const before = s.mana[1];
  hitAsset(s, s.estates[0].bank, 15);
  assert.equal(s.mana[1], before + 4);
  assert.equal(s.estates[0].courier.cargo.deposit, false);
  assertRestores(t, s);
  s = end(s);
  assert.equal(s.mana[0], 12);
  assert.equal(s.estates[0].courier.cargo, undefined);
});

test('a full wallet does not destroy cargo or displace earned income', t => {
  let s = act(match(), 'bank', {cell:{x:7, y:2}});
  s = round(act(s, 'deposit', {amount:5}));
  s.mana[0] = 17;
  s = act(s, 'withdraw', {amount:3});
  assert.equal(nextMana(s, 0), 20);
  s = round(s);
  assert.equal(s.mana[0], 20);
  assert.equal(s.estates[0].courier.cargo.amount, 1);
  assertRestores(t, s);
  s = round(summon(s, 'sword', 4, 3));
  assert.equal(s.mana[0], 20);
  assert.equal(s.estates[0].courier.cargo, undefined);
});

test('replacing a slain courier costs five and never restores lost cargo', t => {
  let s = act(match(), 'bank', {cell:{x:7, y:2}});
  s = end(act(s, 'deposit', {amount:3}));
  const old = s.estates[0].courier;
  hitAsset(s, old, 10);
  s = end(s);
  const funds = s.mana[0];
  s = act(s, 'hire');
  assert.notEqual(s.estates[0].courier.id, old.id);
  assert.equal(s.mana[0], funds - 5);
  assert.equal(s.estates[0].bank.stored, 0);
  assert.equal(s.estates[0].courier.cargo, undefined);
  assertRestores(t, s);
});

test('a weak projectile cannot disrupt the mine, a sword can, and rebuilding costs five', t => {
  let s = end(act(match(), 'expand'));
  const id = s.nextId++;
  s.units.push({x:2,y:1,owner:1,id,hp:4,kind:'bow',spent:false,worked:0,summonedOnTurn:1,cooldowns:{}});
  const strike = {type:'attack', id, cell:{x:1,y:1}};
  assert.equal(applyCommand(s, strike).ok, false);
  assert.equal(listBoardTargets(s, {unitId:id}).has(cellKey(strike.cell)), false);
  Object.assign(s.units[0], {kind:'sword', hp:5});
  const action = listBoardTargets(s, {unitId:id}).get(cellKey(strike.cell));
  assert.equal(action.disrupt, true);
  assert.equal(action.damage, undefined);
  assert.equal(action.remaining, undefined);
  assert.match(forecastFor(action), /Работы/);
  assert.doesNotMatch(forecastFor(action), /HP|NaN|undefined/);
  s = play(s, strike);
  assert.equal(s.units[0].hp, 5);
  assert.ok(s.units[0].spent);
  assert.doesNotMatch(s.lastEvent, /HP|NaN|undefined/);
  assert.equal(s.estates[0].site, undefined);
  assert.ok(s.estates[0].disrupted);
  s = end(s);
  assert.equal(applyCommand(s, { type:'estate', order:'expand' }).ok, false);
  s.units[0].x = 3;
  const funds = s.mana[0];
  s = act(s, 'expand');
  assert.equal(s.mana[0], funds - 5);
  assertRestores(t, s);
});
