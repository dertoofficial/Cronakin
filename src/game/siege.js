import { units } from '../data/units.js';
import { kingdomOwner, size } from '../map/board.js';

export const roundNumber = state => Math.ceil(state.turnNumber / 2);
export const siegeStartRound = 21;
export const lastRound = 40;
export const overtimeLimit = lastRound + 2;

export function recruitmentCost(state, kind) {
  const round = roundNumber(state);
  const count = state.recruits ?? 0;
  if (units[kind].passive) return units[kind].cost;
  const field = kind === 'potion' ? state.units.filter(u => u.owner === state.turn && u.kind === kind).length : 0;
  const reserve = kind === 'potion' ? (state.estates?.[state.turn]?.houses ?? [])
    .reduce((sum, house) => sum + (house.reserve ?? []).filter(u => u.kind === kind).length, 0) : 0;
  const base = units[kind].cost + field + reserve;
  if (round < 26) return base;
  if (round >= 36 && count >= 2) return Infinity;
  return base + count;
}

export function healingFactor(state) {
  const round = roundNumber(state);
  return round >= 36 ? 0.5 : round >= 31 ? 0.75 : 1;
}

// Score at the start of a turn, after the opponent has had a chance to respond.
// Only the deepest surviving fighter counts, regardless of army size.
export function scorePosition(state, owner) {
  const round = roundNumber(state);
  if (round < siegeStartRound || round > lastRound) return;
  let points = 0;
  for (const unit of state.units) {
    if (unit.owner !== owner || units[unit.kind].passive) continue;
    if (kingdomOwner(unit) === 1 - owner) {
      points = 2;
      break;
    }
    if (owner === 0 ? unit.y >= size / 2 : unit.y < size / 2) points = 1;
  }
  state.territory ??= [0, 0];
  state.territory[owner] += points;
}

export function resolveSiege(state) {
  if (state.turnNumber < lastRound * 2) return;
  // Only captures already in progress at the deadline can enter overtime.
  if (state.turnNumber < overtimeLimit * 2 && state.holds.some(Boolean)) return;
  const [blue, red] = state.territory ?? [0, 0];
  state.winner = blue === red ? 'draw' : blue > red ? 0 : 1;
  state.resultReason = 'round-limit';
}
