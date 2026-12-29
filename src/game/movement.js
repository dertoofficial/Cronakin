import { units } from '../data/units.js';
import { cellKey, distance, inside, kingdomOwner, size, wallOwner, wallRows } from '../map/board.js';

const tileAt = (state, cell) => state.terrain?.[cellKey(cell)];
const wallAt = (state, cell) => state.walls[wallOwner(cell)] > 0;
const mountain = (state, cell) => tileAt(state, cell)?.feature === 'mountain';
const hostile = (actor, cell) => kingdomOwner(cell) === 1 - actor.owner;

function blocked(state, index, actor, cell) {
  const outsideHomeWall = actor.owner === 0 ? cell.y > wallRows[0] : cell.y < wallRows[1];
  if (actor.summonedOnTurn === state.turnNumber && outsideHomeWall) return true;
  return !inside(cell) || index.units.has(cellKey(cell)) || index.ore.has(cellKey(cell)) ||
    (wallOwner(cell) === 1 - actor.owner && wallAt(state, cell));
}

const atStep = (from, dx, dy, n) => ({ x: from.x + dx * n, y: from.y + dy * n });

export function planMove(state, index, actor, cell) {
  const range = distance(actor, cell);
  if (actor.kind === 'guard' && range === 2 && state.weather !== 'wind' &&
      actor.x === cell.x && cell.y - actor.y === (actor.owner ? 2 : -2)) {
    const route = [{ x: actor.x, y: (actor.y + cell.y) / 2 }, cell];
    return route.some(tile => blocked(state, index, actor, tile) || mountain(state, tile)) ? null : { route };
  }
  // A straight march stays on the home half. Use normal collision and water resolution.
  if (range === 2 && !actor.onWall && actor.kind !== 'spear' && state.weather !== 'wind' && actor.x === cell.x &&
      cell.y - actor.y === (actor.owner ? -2 : 2) && (actor.owner ? cell.y >= size / 2 : cell.y < size / 2)) {
    const route = [{ x: actor.x, y: (actor.y + cell.y) / 2 }, cell];
    if (route.some(c => blocked(state, index, actor, c) || mountain(state, c))) return null;
    return { route, motion: 'march' };
  }
  const limit = state.weather === 'wind' ? 1 : units[actor.kind].moveRange ?? 1;
  if (actor.usedVault || range < 1 || range > limit ||
      blocked(state, index, actor, cell) || mountain(state, cell)) return null;
  if (range === 1) return { route: [cell] };

  // Prefer a direct route. A two-cell step can turn around an occupied or blocked cell.
  const straight = atStep(actor, Math.sign(cell.x - actor.x), Math.sign(cell.y - actor.y), 1);
  const aligned = (actor.x + cell.x) / 2 === straight.x && (actor.y + cell.y) / 2 === straight.y;
  if (aligned && !blocked(state, index, actor, straight) && mountain(state, straight) &&
      !hostile(actor, actor) && !hostile(actor, cell)) {
    return { route: [straight, cell], motion: 'mountain' };
  }
  const neighbors = [straight];
  for (let y = actor.y - 1; y <= actor.y + 1; y++) {
    for (let x = actor.x - 1; x <= actor.x + 1; x++) {
      if (x !== straight.x || y !== straight.y) neighbors.push({ x, y });
    }
  }
  for (const between of neighbors) {
    if (distance(between, cell) !== 1 || blocked(state, index, actor, between)) continue;
    if (!mountain(state, between)) return { route: [between, cell] };
  }
  return null;
}

export function vaultPlan(state, index, actor, cell) {
  if (hostile(actor, actor)) return { error: 'Перелёт недоступен во вражеском королевстве.' };
  const dx = cell.x - actor.x;
  const dy = cell.y - actor.y;
  if (Math.abs(dx) + Math.abs(dy) !== 3 || (dx && dy)) {
    return { error: 'Выбери третью клетку по прямой.' };
  }
  const route = [1, 2, 3].map(n => atStep(actor, Math.sign(dx), Math.sign(dy), n));
  // The occupancy index includes both buildings and couriers. The latter
  // are living units, so a vault may pass over them but cannot land on one.
  const structure = part => index.ore.has(cellKey(part)) && index.assets.get(cellKey(part))?.kind !== 'courier';
  if (blocked(state, index, actor, cell) || mountain(state, cell) ||
      mountain(state, route[0]) || route.some(part => wallAt(state, part) || structure(part))) {
    return { error: 'На пути препятствие или нельзя приземлиться.' };
  }
  return { route, motion: 'vault' };
}

// Only the server or local match resolves hidden water. Target previews use public terrain.
export function resolveMove(state, index, actor, { route, motion }) {
  const cell = route.at(-1);
  if (motion === 'vault' || motion === 'mountain') {
    // A failed jump returns to the last safe tile, never to the mountain
    // crossed in midair. Inspect water only after the player commits.
    if (tileAt(state, cell)?.water) return { cell: actor, motion, failed: true };
    return { cell, motion };
  }
  const waterIndex = route.findIndex(part => tileAt(state, part)?.water);
  if (waterIndex === -1) return { cell, motion };
  const water = route[waterIndex];
  if (actor.kind !== 'spear' || hostile(actor, actor) || hostile(actor, water)) {
    return { cell: water, drowned: true };
  }
  const before = route[waterIndex - 1] ?? actor;
  const dx = water.x - before.x;
  const dy = water.y - before.y;
  if (state.weather === 'wind') return { cell: before, failed: true };
  // A planned two-step route can turn. Keep the selected shore instead of
  // extending the first diagonal into an unrelated tile.
  if (waterIndex === 0 && route.length === 2 && !tileAt(state, cell)?.water) {
    if (wallAt(state, cell) || hostile(actor, cell)) return { cell: before, failed: true };
    return { cell, motion: 'bridge' };
  }
  for (const step of [1, 2]) {
    const landing = atStep(water, dx, dy, step);
    if (blocked(state, index, actor, landing) || wallAt(state, landing) ||
        mountain(state, landing) || hostile(actor, landing)) break;
    if (!tileAt(state, landing)?.water) return { cell: landing, motion: 'bridge' };
  }
  return { cell: before, failed: true };
}
