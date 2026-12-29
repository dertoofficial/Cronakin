// A match's landscape never changes after generation / load. Sharing its
// identity also lets visibleTerrain reuse the sanitized copy between turns.
// Keep all mutable objects (units, structures, decks, cooldowns) independent.
export function nextState({ terrain, ...dynamic }) {
  const next = structuredClone(dynamic);
  next.terrain = terrain;
  return next;
}
