import { wallStrength } from '../map/board.js';

export const units = {
  sword: { name: 'Мечник', group: 'Воины', icon: 'Мч', cost: 2, hp: 5, damage: 3, range: 1, strength: 75 },
  bow: { name: 'Лучник', group: 'Воины', icon: 'Лч', cost: 3, hp: 4, damage: 2, range: 2, strength: 25 },
  potion: { name: 'Алхимик', group: 'Магия', icon: 'Ал', cost: 6, hp: 5, damage: 4, range: 2, strength: 50 },
  miner: { name: 'Шахтёр', group: 'Добытчики', icon: 'Шх', cost: 2, hp: 3, passive: true },
  spear: { name: 'Копьеносец', group: 'Воины', cost: 7, hp: 5, damage: 4, range: 2,
    strength: 75, rangedDamage: 2.5, rangedStrength: 30, moveRange: 2 },
  guard: { name: 'Страж', group: 'Воины', cost: 5, hp: 4, damage: 1.5, range: 1, strength: 75,
    equipmentHp: 4, unarmed: { damage: 4, range: 2, strength: 50 } },
};

export const equipmentFor = kind => units[kind].equipmentHp
  ? { woodenShield: true, shield: units[kind].equipmentHp } : {};

export const weaponFor = unit => unit.kind === 'guard' && !unit.woodenShield
  ? units.guard.unarmed : units[unit.kind];

export const defaultDeck = 'full';
export const maxDeckCards = 4;
export const decks = {
  full: { name: 'Классика', cards: ['sword', 'bow', 'potion', 'miner'] },
  siege: { name: 'Осада', cards: ['sword', 'spear', 'bow', 'miner'] },
  alchemy: { name: 'Алхимия', cards: ['spear', 'potion', 'bow', 'miner'] },
};

export const canBreachWall = kind => kind !== 'potion' && (units[kind]?.strength ?? 0) >= wallStrength;

export function validDeckCards(cards) {
  return Array.isArray(cards) && cards.length > 0 && cards.length <= maxDeckCards &&
    new Set(cards).size === cards.length &&
    [...cards].every(kind => typeof kind === 'string' && Object.hasOwn(units, kind));
}
