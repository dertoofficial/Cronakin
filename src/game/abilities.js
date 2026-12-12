import { attackDamage, healUnit, hitUnit } from './combat.js';
import { owns } from './research.js';
import { units } from '../data/units.js';
import { distance, inside, wallBlocksShot } from '../map/board.js';

export const abilities = {
  guard: { kind: 'sword', name: 'Стойка щита', cooldown: 2, hint: 'Следующий удар по мечнику наносит на 1 меньше урона. Действует до твоего следующего хода.' },
  aim: { kind: 'bow', name: 'Прицельный выстрел', cooldown: 2, hint: 'Следующая стрела в этом ходу проходит через деревья и камни.' },
  heal: { kind: 'potion', name: 'Лечение рядом · 25%', cooldown: 2, hint: 'Лечит союзников на соседних клетках.' },
  self: { kind: 'potion', name: 'Самолечение · 50%', cooldown: 3, hint: 'Восстанавливает половину максимального здоровья алхимика.' },
  splash: { kind: 'potion', name: 'Зелье по области', cooldown: 2, range: 3, hint: 'Урон в центре — 4 HP, на соседних клетках — 3 HP. Целая стена укрывает бойцов.' },
  vault: { kind: 'spear', name: 'Перелёт', cooldown: 2, range: 3,
    hint: 'Прыжок на третью клетку по прямой. После прыжка можно атаковать, если осталось действие.' },
};

export function abilityError(actor, { skill, cell }) {
  if (!Object.hasOwn(abilities, skill) || actor?.kind !== abilities[skill].kind) return 'Способность недоступна.';
  if (actor.cooldowns[skill]) return 'Способность перезаряжается.';
  if (skill === 'aim' && actor.spent) return 'Лучник уже сделал шаг или выстрелил. Прицелься в следующий ход.';
  if (skill === 'splash' && (!cell || !inside(cell) || distance(actor, cell) > abilities.splash.range)) {
    return 'Выбери клетку в пределах трёх клеток.';
  }
  return null;
}

export function applyAbility(state, actor, { skill, cell }) {
  if (skill === 'guard') {
    actor.guarding = true;
    state.lastEvent = 'Мечник прикрылся щитом.';
  } else if (skill === 'aim') {
    actor.aimed = true;
    state.lastEvent = 'Лучник прицелился. Теперь выбери цель.';
  } else if (skill === 'splash') {
    for (const unit of state.units) {
      const offset = distance(unit, cell);
      if (unit.owner !== actor.owner && offset <= 1 && !wallBlocksShot(state, actor, unit)) {
        hitUnit(state, actor, unit, attackDamage(state, actor, 1, offset === 0 ? 4 : 3));
      }
    }
  } else if (skill !== 'vault') {
    const targets = skill === 'self' ? [actor] : state.units.filter(unit =>
      unit.owner === actor.owner && distance(actor, unit) === 1);
    for (const unit of targets) healUnit(unit, skill === 'self' ? 0.5 : 0.25);
  }
  const reduction = units[actor.kind].group === 'Магия' && owns(state, actor.owner, 'magicReserve') ? 1 : 0;
  actor.cooldowns[skill] = 1 + Math.max(0, abilities[skill].cooldown - reduction);
  actor.usedAbilityThisTurn = true;
  actor.idleTurns = 0;
}
