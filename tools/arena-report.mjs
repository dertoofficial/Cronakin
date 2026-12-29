import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Cache only an exact run. A rules change, a new bot or an edited result
// invalidates the entry. Worker count has no bearing on the ordered results.
const hash = value => createHash('sha256').update(value).digest('hex');
export function fingerprint(args) {
  const digest = createHash('sha256').update(JSON.stringify([process.versions.node, args]));
  for (const url of [import.meta.url, new URL('./balance-arena.mjs', import.meta.url)]) {
    digest.update(readFileSync(fileURLToPath(url)));
  }
  for (const dir of ['game', 'data', 'map']) {
    const root = new URL('../src/' + dir + '/', import.meta.url);
    for (const f of readdirSync(root).filter(f => f.endsWith('.js')).sort()) {
      digest.update(f).update(readFileSync(new URL(f, root)));
    }
  }
  return digest.digest('hex');
}
export function cached(file, key) {
  if (!key || !existsSync(file) || !existsSync(file + '.cache')) return null;
  const data = readFileSync(file, 'utf8');
  if (readFileSync(file + '.cache', 'utf8') !== key + ':' + hash(data)) return null;
  return JSON.parse(data);
}
export function save(file, key, rows) {
  const data = JSON.stringify(rows);
  writeFileSync(file, data);
  if (key) writeFileSync(file + '.cache', key + ':' + hash(data));
}

export function report(rows) {
  const decided = rows.filter(r => r.winner !== 'draw');
  const pct = (items, fn) => items.length ? +(100 * items.filter(fn).length / items.length).toFixed(1) : null;
  const result = {
    games: rows.length,
    firstWinPct: pct(decided, r => r.first === r.winner),
    drawPct: pct(rows, r => r.winner === 'draw'),
    thronePct: pct(rows, r => r.reason === 'throne'),
    round40Pct: pct(rows, r => r.round >= 40),
    meanRounds: +(rows.reduce((sum, r) => sum + r.round, 0) / rows.length).toFixed(2),
  };
  if (rows[0].siege) {
    const pressure = rows.filter(r => r.siege.pressure);
    result.established = pressure.length;
    result.stalled = pressure.filter(r => r.reason !== 'throne').length;
    result.stallPct = pct(pressure, r => r.reason !== 'throne');
    result.attackerThronePct = pct(rows, r => r.reason === 'throne' && r.winner === r.siege.attacker);
  }
  return result;
}
