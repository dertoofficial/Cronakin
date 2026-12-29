import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceSimulation, applyCommand, createMatch, listBoardTargets } from '../src/game/match.js';
import { report } from '../tools/arena-report.mjs';

test('the disposable simulation path agrees with immutable commands and does not skip validation', () => {
  let game = createMatch(0);
  let sim = structuredClone(game);
  function run(command, owner = game.turn) {
    const prev = structuredClone(game);
    const a = applyCommand(game, command, owner);
    const b = advanceSimulation(sim, command, owner);
    assert.deepEqual(game, prev);
    assert.deepEqual(b, a);
    if (a.ok) {
      game = a.state;
      sim = b.state;
    }
    return a.ok;
  }
  assert.equal(run({type:'end'}, 1), false);
  for (let i = 0; i < 2; i++) {
    const target = listBoardTargets(game, {summonKind:'sword'}).values().next().value;
    assert.ok(run(target.command));
    assert.equal(run(target.command), false);
    assert.ok(run({type:'end'}));
  }
  for (let i = 0; i < 2; i++) {
    const unit = game.units.find(u => u.owner === game.turn);
    const target = listBoardTargets(game, {unitId:unit.id}).values().next().value;
    assert.ok(run(target.command));
    assert.ok(run({type:'end'}));
  }
  while (game.winner === null) assert.ok(run({type:'end'}));
  assert.ok(game.turnNumber <= 84);
});

test('stall report distinguishes a long defense from a counterattack or an unestablished attack', () => {
  const sample = (pressure, reason, winner) => ({
    siege:{attacker:0, pressure}, reason, winner, first:0, round:40,
  });
  const result = report([
    sample(17,'round-limit',0), sample(0,'round-limit','draw'),
    sample(21,'throne',0), sample(25,'throne',1),
  ]);
  assert.equal(result.established, 3);
  assert.equal(result.stalled, 1);
  assert.equal(result.stallPct, 33.3);
  assert.equal(result.attackerThronePct, 25);
});
