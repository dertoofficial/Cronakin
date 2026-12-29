import { units } from '../data/units.js';
import { nextState } from './state.js';

export const directionCost = 5;
export const directionNames = Object.freeze({
  economy: 'Экономика', defense: 'Оборона', attack: 'Атака', magic: 'Магия',
});

export const technologies = Object.freeze({
  mineExpansion: { name: 'Расширение шахты', cost: 3, branch: 'economy' },
  teamSpirit: { name: 'Командный дух', cost: 5, branch: 'economy', parent: 'mineExpansion' },
  manaBank: { name: 'Манобанк', cost: 7, branch: 'economy', parent: 'manaReserve' },
  shield3: { name: 'Щит третьего уровня', cost: 8, branch: 'defense', parent: 'shield2' },
  hiddenSupport: { name: 'Скрытая поддержка', cost: 8, branch: 'defense', parent: 'borderArchers' },
  unstoppable: { name: 'Неудержимость', cost: 7, branch: 'attack', parent: 'onslaught' },
  revenge: { name: 'Месть', cost: 5, branch: 'attack', parent: 'counterattack' },
  freshPrey: { name: 'Свежая добыча', cost: 5, branch: 'magic', parent: 'alchemy' },
  recovery: { name: 'Восстановление', cost: 8, branch: 'magic', parent: 'magicReserve' },
  manaReserve: { name: 'Запас маны', cost: 5, branch: 'economy' },
  shield2: { name: 'Щит второго уровня', cost: 2, branch: 'defense' },
  borderArchers: { name: 'Пограничные стрелки', cost: 6, branch: 'defense' },
  onslaught: { name: 'Натиск', cost: 4, branch: 'attack' },
  counterattack: { name: 'Контратака', cost: 5, branch: 'attack' },
  alchemy: { name: 'Алхимия', cost: 3, branch: 'magic' },
  magicReserve: { name: 'Магический запас', cost: 7, branch: 'magic' },
});

export function owns(state, owner, id) {
  return state.research?.[owner]?.includes(id) ?? false;
}

export const minerYield = (state, owner) => owns(state, owner, 'economy') ? 2 : 1;

export function manaCapacity(state, owner, turn = state.turnNumber) {
  return owns(state, owner, 'manaReserve') && turn >= (state.manaReserveAt?.[owner] ?? 0) ? 20 : 15;
}

export function buyResearch(previous, owner, id) {
  if (previous.winner !== null) return { ok: false, message: 'Матч завершён.' };
  if (owner !== previous.turn) return { ok: false, message: 'Дождись своего хода.' };
  if (typeof id !== 'string' || !(Object.hasOwn(directionNames, id) || Object.hasOwn(technologies, id))) {
    return { ok: false, message: 'Выбери доступный узел древа.' };
  }
  if (owns(previous, owner, id)) return { ok: false, message: 'Уже открыто.' };
  const tech = technologies[id];
  if (tech && !owns(previous, owner, tech.branch)) {
    return { ok: false, message: 'Сначала открой направление «' + directionNames[tech.branch] + '».' };
  }
  if (tech?.parent && !owns(previous, owner, tech.parent)) {
    return { ok: false, message: 'Сначала открой «' + technologies[tech.parent].name + '».' };
  }
  const cost = tech?.cost ?? directionCost;
  if (previous.mana[owner] < cost) return { ok: false, message: 'Для открытия нужно ' + cost + ' маны.' };

  const state = nextState(previous);
  state.research ??= [[], []];
  state.research[owner].push(id);
  state.mana[owner] -= cost;
  state.acted = true;
  if (state.deckLocked) state.deckLocked[owner] = true;
  if (id === 'manaReserve') {
    state.manaReserveAt ??= [null, null];
    state.manaReserveAt[owner] = state.turnNumber + 2;
  }
  if (id === 'magicReserve') {
    for (const unit of state.units) {
      if (unit.owner !== owner || units[unit.kind].group !== 'Магия') continue;
      for (const skill of Object.keys(unit.cooldowns)) {
        unit.cooldowns[skill] = Math.max(0, unit.cooldowns[skill] - 1);
      }
    }
  }
  state.lastEvent = tech ? 'Открыта технология «' + tech.name + '».'
    : 'Открыто направление «' + directionNames[id] + '».';
  return { ok: true, state };
}
