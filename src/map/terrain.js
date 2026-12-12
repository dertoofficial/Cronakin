import { kingdomOwner, size, wallOwner } from './board.js';

export const biomes = { earth: 'Равнина', desert: 'Пустыня', tundra: 'Тундра', swamp: 'Болото' };
export const terrainNames = { tree: 'Дерево', rock: 'Камень', mountain: 'Гора' };

const publicTerrain = new WeakMap();

export function visibleTerrain(terrain) {
  if (!terrain) return terrain;
  let visible = publicTerrain.get(terrain);
  if (!visible) {
    visible = terrain.map((tile, key) => {
      if (!tile || wallOwner({ y: Math.floor(key / size) }) !== null) return null;
      return { biome: tile.biome === 'swamp' ? 'earth' : tile.biome, feature: tile.feature };
    });
    publicTerrain.set(terrain, visible);
    publicTerrain.set(visible, visible);
  }
  return visible;
}

export function chance(seed, x, y, salt = 0) {
  let value = Math.imul((seed | 0) ^ Math.imul(x + 41, 374761393) ^
    Math.imul(y + 67, 668265263) ^ salt, 1274126177);
  value = Math.imul(value ^ (value >>> 16), 2246822519);
  return ((value ^ (value >>> 13)) >>> 0) / 2 ** 32;
}

export function createTerrain(seed) {
  const order = Object.keys(biomes).sort((a, b) =>
    chance(seed, a.charCodeAt(0), 0) - chance(seed, b.charCodeAt(0), 0));
  const count = 1 + Math.floor(chance(seed, 0, 0, 117) * 3);
  const zones = order.slice(0, count).map((biome, i) => ({
    biome, x: (i + .5) * size / count, y: 6 + chance(seed, i, 2) * 8,
  }));
  return Array.from({ length: size * size }, (_, key) => {
    const x = key % size;
    const y = Math.floor(key / size);
    if (wallOwner({ y }) !== null || kingdomOwner({ y }) !== null) return null;
    const score = zone => Math.abs(zone.x - x + Math.sin(y * .82) * 2.2) + Math.abs(zone.y - y) * .38;
    const biome = zones.reduce((best, zone) => score(zone) < score(best) ? zone : best).biome;
    const roll = chance(seed, x, y, 716);
    // A continuous route in the middle stays clear for both armies.
    const hazard = x < 7 || x > 12;
    const feature = hazard && roll < .05 ? 'mountain'
      : roll < .13 ? 'rock' : roll < .26 && biome !== 'desert' ? 'tree' : null;
    return { biome, feature, water: biome === 'swamp' && hazard && !feature && roll > .83 };
  });
}

export const weatherFor = (seed, turn) => turn > 1 && chance(seed, turn, 0, 83) < .14 ? 'wind' : null;
