// Reproducible tempo check, not a prediction of human win rates. Both scripts
// use the same deck, visible targets and attack priorities. Only financing differs.
import assert from 'node:assert/strict';
import { applyCommand, createMatch, listBoardTargets, minerCount, roundNumber } from '../src/game/match.js';
import { recruitmentCost } from '../src/game/siege.js';
import { distance, thrones } from '../src/map/board.js';
import { units } from '../src/data/units.js';

function choose(state, query, score) {
  let best, weight = -Infinity;
  for (const act of listBoardTargets(state, query).values()) {
    const value = score(act);
    if (value > weight) {
      best = act.command;
      weight = value;
    }
  }
  return best;
}

// Prefer advancing down the centre. No reads of hidden terrain, seed or reserves.
function advance(cell, throne) {
  return -10 * distance(cell, throne) - Math.abs(cell.x - throne.x);
}

const openings = { rush:0, one:1, two:2, mine:2 };
function play(seed, first, strategies, lineup = ['sword', 'bow', 'sword'], maxPerTurn = 1) {
  let state = createMatch(seed);
  state.turn = first;
  const recruited = [0, 0];
  let breach = null, capture = null, commands = 0;
  function act(command) {
    if (state.winner !== null) return;
    const result = applyCommand(state, command);
    assert.ok(result.ok, command.type + ' / ' + result.message);
    state = result.state;
    commands++;
    if (state.walls.includes(0)) breach ??= roundNumber(state);
    if (state.holds.some(Boolean)) capture ??= roundNumber(state);
  }
  while (state.winner === null) {
    const owner = state.turn;
    const goal = thrones[1 - owner];
    const opening = strategies[owner];
    const hire = kind => {
      if (state.mana[owner] < recruitmentCost(state, kind)) return false;
      const cmd = choose(state, { summonKind:kind }, a => advance(a.command.cell, goal));
      if (cmd) act(cmd);
      return !!cmd;
    };
    if (openings[opening] && roundNumber(state) <= 20) {
      if (minerCount(state, owner) < openings[opening]) hire('miner');
      if (opening === 'mine' && !state.research[owner].includes('economy') && state.mana[owner] >= 5) {
        act({ type:'research', direction:'economy' });
      }
    }
    // Save until the next card in the rotation is affordable.
    for (let n = 0; n < maxPerTurn; n++) {
      if (!hire(lineup[recruited[owner] % lineup.length])) break;
      recruited[owner]++;
    }
    if (state.turnNumber > 2) {
      const army = state.units.filter(u => u.owner === owner && !units[u.kind].passive)
        .sort((a, b) => distance(a, goal) - distance(b, goal));
      for (const unit of army) {
        const cmd = choose(state, { unitId:unit.id }, a => {
          if (a.marker === 'attack') return a.wall != null ? 350 : a.remaining === 0 ? 450 : 300 + a.damage;
          if (!distance(unit, goal)) return -Infinity;
          return advance(a.command.cell, goal) > advance(unit, goal) ? advance(a.command.cell, goal) : -Infinity;
        });
        if (cmd) act(cmd);
      }
    }
    act({ type:'end' });
  }
  return { seed, first, strategies, breach, capture, round:roundNumber(state), winner:state.winner,
    reason:state.resultReason, wallDamage:state.wallDamage, commands };
}

function series(lineup, maxPerTurn, mixedOnly = false, opponent = 'rush') {
  const results = [];
  for (let map = 1; map <= 8; map++) {
    for (const first of [0, 1]) {
      for (const a of [opponent, 'mine']) for (const b of [opponent, 'mine']) {
        if (!mixedOnly || a !== b) results.push(play(1703 * map, first, [a, b], lineup, maxPerTurn));
      }
    }
  }
  return results;
}
function median(rows, key) {
  const values = rows.map(row => row[key]).filter(n => n != null).sort((a, b) => a - b);
  if (!values.length) return null;
  const mid = Math.floor(values.length / 2);
  return (values[mid] + values[Math.floor((values.length - 1) / 2)]) / 2;
}
function summarize(group, rows) {
  return { group, games:rows.length, breach:median(rows, 'breach'), firstHold:median(rows,'capture'),
    finish:median(rows, 'round'), reachedLimit:rows.filter(r => r.reason === 'round-limit').length,
    firstWins:rows.filter(r => r.first === r.winner).length, draws:rows.filter(r => r.winner === 'draw').length,
    mineWins:rows[0].strategies[0] === rows[0].strategies[1] ? '—' :
      rows.filter(r => r.strategies[r.winner] === 'mine').length };
}

if (process.argv.includes('--openings')) {
  console.table(['rush', 'one', 'two'].flatMap(opponent => [1,3].map(limit =>
    summarize('mine vs ' + opponent + ' ×' + limit, series(undefined, limit, true, opponent)))));
} else if (process.argv.includes('--lineups')) {
  const lineups = [['sword'], ['bow'], ['bow','sword'], ['sword','bow','sword']];
  console.table(lineups.flatMap(lineup => [1,3].map(limit =>
    summarize(lineup.join('/') + ' ×' + limit, series(lineup, limit, true)))));
} else {
  const results = series();
  if (process.argv.includes('--json')) console.log(JSON.stringify(results));
  else console.table(['rush/rush', 'mine/mine', 'mixed'].map(pair => summarize(pair,
    results.filter(({strategies:[a,b]}) => (a === b ? a + '/' + b : 'mixed') === pair))));
}
