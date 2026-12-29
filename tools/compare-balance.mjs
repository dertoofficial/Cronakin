// Compare the same scenarios across two versions of the rules.
import { readFileSync } from 'node:fs';
import { report } from './arena-report.mjs';

const files = process.argv.slice(2);
if (files.length !== 2) throw Error('Usage: node tools/compare-balance.mjs before.json after.json');
const key = r => JSON.stringify([r.seed, r.a, r.b, r.first, r.siege?.attacker]);
const [before, after] = files.map(file => JSON.parse(readFileSync(file, 'utf8')));
const right = new Map(after.map(r => [key(r), r]));
if (!before.length || before.length !== after.length || right.size !== after.length ||
    new Set(before.map(key)).size !== before.length || before.some(r => !right.has(key(r)))) {
  throw Error('Expected the same unique maps, strategies, sides and starting players in both files.');
}

const a = report(before), b = report(after);
const changed = before.filter(r => r.winner !== right.get(key(r)).winner).length;
console.log('Matched games:', before.length, 'Changed winners:', changed);
console.table(Object.keys(a).map(metric => ({
  metric, before: a[metric], after: b[metric],
  change: a[metric] == null || b[metric] == null ? null : +(b[metric] - a[metric]).toFixed(2),
})));
if (before[0].siege) {
  const both = before.filter(r => r.siege.pressure && right.get(key(r)).siege.pressure);
  const stalled = r => r.reason !== 'throne';
  console.log('Pressure established in both runs:', both.length);
  console.log('Reached the limit before:', both.filter(stalled).length,
    'after:', both.filter(r => stalled(right.get(key(r)))).length);
}
const tally = new Map();
for (const game of before) {
  if (game.a === game.b) continue;
  const next = right.get(key(game));
  for (const [side, name] of [game.a, game.b].entries()) {
    const line = tally.get(name) ?? { name, games: 0, winsBefore: 0, winsAfter: 0 };
    line.games++;
    line.winsBefore += Number(game.winner === side);
    line.winsAfter += Number(next.winner === side);
    tally.set(name, line);
  }
}
console.table([...tally.values()]);
