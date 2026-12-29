import { units } from '../data/units.js';
import { kingdomOwner, size, wallRows } from '../map/board.js';

export const roundNumber = state => Math.ceil(state.turnNumber / 2);
export const reinforcementRound = 12;
export const erosionRound = 13;
export const blockadeRound = 16;
export const fatigueRound = 20;
export const siegeStartRound = 21;
export const musterLimitRound = 24;
export const exhaustionRound = 26;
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
  if (round < reinforcementRound) return base;
  if (round >= musterLimitRound && count >= 2) return Infinity;
  return base + count;
}

export function healingFactor(state) {
  const round = roundNumber(state);
  return round >= exhaustionRound ? 0.5 : round >= fatigueRound ? 0.75 : 1;
}

export function acrossMidfield(unit) {
  return unit.owner === 0 ? unit.y >= size / 2 : unit.y < size / 2;
}

export function advanceCount(state, owner) {
  return state.units.filter(u => u.owner === owner && !units[u.kind].passive && acrossMidfield(u)).length;
}

// Evaluate after the defending side's reply. One counter-incursion lifts the siege.
export function blockadeTarget(state, attacker) {
  const side = 1 - attacker;
  if (roundNumber(state) < blockadeRound || state.walls[side] || advanceCount(state, side)) return null;
  return advanceCount(state, attacker) >= 2 ? side : null;
}

// Only a force at the breach can wear the garrison down. A stalled
// advance at midfield keeps the basic blockade but resets escalation.
export function updateBlockade(state, attacker) {
  const side = 1 - attacker;
  state.blockade = blockadeTarget(state, attacker);
  state.siegeTurns ??= [0, 0];
  const pressing = state.blockade === side && state.units.some(u =>
    u.owner === attacker && !units[u.kind].passive &&
    (side ? u.y >= wallRows[side] - 3 : u.y <= wallRows[side] + 3));
  state.siegeTurns[side] = pressing ? Math.min(5, state.siegeTurns[side] + 1) : 0;
}

export function siegeDamage(state, side) {
  const turns = state.siegeTurns?.[side] ?? 0;
  return turns >= 5 ? 3 : turns >= 3 ? 2 : 1;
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
    if (acrossMidfield(unit)) points = 1;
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
