import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch } from '../src/game/match.js';
import { earnedHonours } from '../src/game/honours.js';
import { directionNames } from '../src/game/research.js';

test('honours respect ownership, distinguish a breach from attrition and a capture from surrender', () => {
  const prev = createMatch(0);
  const next = structuredClone(prev);
  next.walls[1] = 0;
  next.winner = 0;
  next.resultReason = 'surrender';
  assert.deepEqual(earnedHonours(prev, next), []);
  next.wallDamage[0] = 10;
  next.resultReason = 'throne';
  assert.deepEqual(earnedHonours(prev, next, 1), []);
  assert.deepEqual(earnedHonours(prev, next, 0), ['crown','breach']);
  assert.deepEqual(earnedHonours(prev, next, null, true), ['lesson']);
  assert.deepEqual(earnedHonours(next, next), []);
});

test('the reacting player earns the counter and potion medals only on a successful new hit', () => {
  const prev = createMatch(0);
  prev.units.push({ owner:1, kind:'potion', id:7 });
  const cue = {seq:2, actorId:7, kind:'potion', healing:1, counterattack:true};
  const next = {...prev, combatCue:cue};
  assert.deepEqual(earnedHonours(prev, next, 1), ['response','alchemy']);
  assert.deepEqual(earnedHonours(prev, next, 0), []);
  assert.deepEqual(earnedHonours(next, structuredClone(next)), []);
  assert.deepEqual(earnedHonours(prev,{...prev,combatCue:{...cue,blocked:true}}),[]);
});

test('the cabinet tracks research, completed building and actual shield level', () => {
  const prev = createMatch(0);
  const next = structuredClone(prev);
  next.research[1] = Object.keys(directionNames);
  next.units = [{owner:1,shieldLevel:3}];
  next.estates = [{},{expanded:true}];
  assert.deepEqual(earnedHonours(prev, next), ['council','shield','mine']);
  assert.deepEqual(earnedHonours(prev, next, 0), []);
});
