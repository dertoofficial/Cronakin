export const size = 20;
export const wallRows = [4, 15];
export const wallStrength = 25;
export const cellKey = ({ x, y }) => y * size + x;
export const minesPerKingdom = 3;
export const thrones = [{ x: 9, y: 1 }, { x: 9, y: 18 }];
export const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const isHall = cell => thrones.some(throne => distance(cell, throne) <= 1);
export const inside = ({ x, y }) =>
  [x, y].every(axis => Number.isInteger(axis) && axis >= 0 && axis < size);
export const createOre = () => [2, 17].flatMap(y =>
  Array.from({ length: minesPerKingdom }, (_, x) => ({ x, y, strength: 20 })));

export function wallOwner({ y }) {
  if (y === wallRows[0]) return 0;
  if (y === wallRows[1]) return 1;
  return null;
}

// A shooter and target on opposite sides cannot see through an intact wall.
// A raised archer is exposed to incoming fire as well as able to fire out.
export function wallBlocksShot(state, from, to) {
  return wallRows.some((row, owner) => {
    if (state.walls[owner] <= 0) return false;
    const outward = owner === 0 ? 1 : -1;
    const origin = (from.y - row) * outward;
    const destination = (to.y - row) * outward;
    if (origin * destination < 0) return true;
    if (origin === 0 && destination > 0) return !from.onWall;
    return origin > 0 && destination === 0 && to.kind && !to.onWall;
  });
}

export const wallPostColumns = Object.freeze([4, 9, 15]);
export const isWallPost = cell => wallOwner(cell) !== null && wallPostColumns.includes(cell.x);

export const workplaceRow = owner => owner === 0 ? 3 : 16;
export function isMine(cell, owner, expanded = false) {
  return cell.x >= 0 && cell.x < minesPerKingdom && (cell.y === workplaceRow(owner) ||
    (expanded && cell.y === (owner === 0 ? 1 : 18)));
}

export function kingdomOwner({ y }) {
  if (y < 4) return 0;
  if (y > 15) return 1;
  return null;
}

export function canSummonAt(cell, owner, kind, expanded = false) {
  return inside(cell) && kingdomOwner(cell) === owner && !isHall(cell) &&
    isMine(cell, owner, expanded) === (kind === 'miner');
}
