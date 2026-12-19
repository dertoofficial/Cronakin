import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand, listBoardTargets } from '../src/game/match.js';
import { createTutorialMatch, tutorialPrompt, tutorialTargets } from '../src/game/tutorial.js';
import { cellKey } from '../src/map/board.js';

function play(state, command) {
  const result = applyCommand(state, command);
  assert.ok(result.ok, result.message);
  return result.state;
}

const end = state => play(state, { type: 'end' });
const nextTurn = state => end(end(state));
const summon = state => play(state, { type: 'summon', kind: 'sword', cell: { x: 6, y: 2 } });
const targets = (state, index = 0) => tutorialTargets(state, true, state.units[index]);
const instruction = (state, actor) => tutorialPrompt(state, true, actor);

test('the lesson enables only the card at first and counts board actions without hidden skills', () => {
  const initial = createTutorialMatch();
  assert.equal(tutorialTargets(initial, false, initial.units[0]).size, 0);
  assert.match(tutorialPrompt(initial, false).hint, /карту мечника/);
  assert.ok(listBoardTargets(initial, { summonKind: 'sword' }).size > 1);
  assert.match(tutorialPrompt(initial, false, null, true).hint, /зелёной зоне/);

  let state = summon(initial);
  assert.match(instruction(state, state.units[0]).hint, /светлую клетку/);
  assert.equal(targets(state).size, 1);
  state = play(state, targets(state).values().next().value.command);
  assert.equal(targets(state).size, 0);
  assert.match(instruction(state, state.units[0]).hint, /Завершить ход/);
  assert.ok(targets(state, 1).size);
  state = play(state, targets(state, 1).values().next().value.command);
  assert.equal(targets(state, 1).size, 0);
  assert.equal(targets(state).size, 0);
  assert.match(instruction(state, state.units[1]).hint, /Завершить ход/);
  assert.ok(targets(nextTurn(state)).size);
});

test('the lesson asks to select before attacking and prioritizes holding the throne', () => {
  let state = summon(createTutorialMatch());
  const actAt = y => {
    state = play(state, targets(state).get(cellKey({ x: 9, y })).command);
  };
  actAt(14);
  state = nextTurn(state);
  assert.match(instruction(state).title, /Выбери мечника/);
  assert.equal(tutorialTargets(state, true, null).size, 0);
  assert.match(instruction(state, state.units[0]).hint, /красным контуром/);
  assert.ok([...targets(state).values()].every(action => action.marker === 'attack'));
  actAt(15);
  assert.equal(state.walls[1], 0);
  assert.match(instruction(state, state.units[0]).hint, /Завершить ход/);
  for (let row = 15; row <= 18; row++) {
    state = nextTurn(state);
    assert.match(instruction(state).title, /Выбери мечника/);
    assert.match(instruction(state, state.units[0]).hint, /трону/);
    actAt(row);
  }
  for (let held = 0; held < 3; held++) {
    assert.equal(targets(state).size, 0);
    for (const actor of [null, ...state.units]) {
      assert.ok(instruction(state, actor).title.includes(held + '/3'));
      assert.match(instruction(state, actor).hint, /Завершить ход/);
    }
    state = held === 2 ? end(state) : nextTurn(state);
  }
  assert.equal(state.winner, 0);
  assert.match(instruction(state).title, /пройдено/);
});
