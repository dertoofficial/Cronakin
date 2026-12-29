import { attackDamage, healUnit, hitUnit, rewardKill } from './combat.js';
import { owns } from './research.js';
import { hitAsset } from './infrastructure.js';
import { units } from '../data/units.js';
import { distance, inside, wallBlocksShot } from '../map/board.js';

export const abilities = {
  shieldThrow: { kind: 'guard', name: 'Бросок щита', cooldown: 3, minRange: 1, range: 2, damage: 4.5, usesAction: true,
    hint: 'Страж бросает деревянный щит в одного врага на расстоянии до двух клеток. Щит наносит 4,5 урона и возвращается. Бросок расходует действие. В ход призыва и после потери щита бросать нельзя.' },
  guard: { kind: 'sword', name: 'Стойка щита', cooldown: 2, hint: 'Следующий удар по мечнику наносит на 1 меньше урона. Действует до твоего следующего хода.' },
  aim: { kind: 'bow', name: 'Прицельный выстрел', cooldown: 2, hint: 'Следующая стрела в этом ходу проходит через деревья и камни.' },
  heal: { kind: 'potion', fraction: 0.25, name: 'Лечение рядом · 25%', cooldown: 2, hint: 'Восстанавливает четверть максимального здоровья всем соседним союзникам, включая шахтёров и маноносителя.' },
  self: { kind: 'potion', fraction: 0.5, name: 'Самолечение · 50%', cooldown: 3, hint: 'Восстанавливает половину максимального здоровья алхимика.' },
  splash: { kind: 'potion', name: 'Зелье по области', usesAction: true, damage: 3, edgeDamage: 1.5, cooldown: 2, range: 3, hint: 'Расходует действие. В центре — 3 HP, вокруг — 1,5 HP. Целая стена укрывает бойцов.' },
  vault: { kind: 'spear', name: 'Перелёт', cooldown: 2, range: 3,
    hint: 'На третью клетку по горизонтали или вертикали. Можно перелететь бойцов, воду и гору на второй клетке. Для посадки нужна свободная суша. Целые стены и постройки блокируют прыжок. Недоступен в ход призыва и из вражеского королевства. Шаг возможен до прыжка, атака — и после, если осталось действие.' },
};

// Number of full owner turns skipped after a cast. Runtime counters also
// include the remainder of the current turn.
export function abilityCooldown(state, owner, skill) {
  const { kind, cooldown } = abilities[skill];
  const reduction = units[kind].group === 'Магия' && owns(state, owner, 'magicReserve') ? 1 : 0;
  return Math.max(0, cooldown - reduction);
}

export function abilityError(actor, { skill, cell }) {
  if (typeof skill !== 'string' || !Object.hasOwn(abilities, skill) || actor?.kind !== abilities[skill].kind) {
    return 'Способность недоступна.';
  }
  if (!abilities[skill].range && cell != null && (!inside(cell) || distance(actor, cell) !== 0)) {
    return 'Способность применяется на месте.';
  }
  if (actor.cooldowns[skill]) return 'Способность перезаряжается.';
  if (skill === 'shieldThrow') {
    if (!actor.woodenShield || !(actor.shield > 0)) return 'Деревянный щит разбит.';
    if (actor.spent) return 'Страж уже использовал действие.';
    if (!cell || !inside(cell) || distance(actor, cell) < abilities[skill].minRange || distance(actor, cell) > abilities[skill].range)
      return 'Выбери врага в пределах двух клеток.';
  }
  if (skill === 'aim' && actor.spent) return 'Лучник уже сделал шаг или выстрелил. Прицелься в следующий ход.';
  if (skill === 'splash' && (!cell || !inside(cell) || distance(actor, cell) > abilities.splash.range)) {
    return 'Выбери клетку в пределах трёх клеток.';
  }
  return null;
}

export function applyAbility(state, actor, { skill, cell }) {
  let killed = false;
  if (skill === 'guard') {
    actor.guarding = true;
    state.lastEvent = 'Мечник прикрылся щитом.';
  } else if (skill === 'aim') {
    actor.aimed = true;
    state.lastEvent = 'Лучник прицелился. Теперь выбери цель.';
  } else if (skill === 'splash') {
    state.splashCaster = actor.id;
    actor.spent = true;
    delete actor.unstoppableAction;
    for (const unit of state.units) {
      const offset = distance(unit, cell);
      if (unit.owner !== actor.owner && offset <= 1 && !wallBlocksShot(state, actor, unit)) {
        const hit = hitUnit(state, actor, unit, attackDamage(state, actor, 1, offset === 0 ? abilities.splash.damage : abilities.splash.edgeDamage));
        if (hit.remaining === 0) killed = true;
      }
    }
    const courier = state.estates?.[1 - actor.owner]?.courier;
    if (courier && distance(courier, cell) <= 1 && !wallBlocksShot(state, actor, courier)) {
      const damage = attackDamage(state, actor, 1, distance(courier, cell) === 0 ? abilities.splash.damage : abilities.splash.edgeDamage);
      if (damage >= courier.hp) {
        killed = true;
        rewardKill(state, actor);
      }
      hitAsset(state, courier, damage);
    }
  } else if (skill === 'self') {
    healUnit(actor, abilities.self.fraction, state);
  } else if (skill === 'heal') {
    for (const unit of state.units) {
      if (unit.owner === actor.owner && distance(actor, unit) === 1) healUnit(unit, abilities.heal.fraction, state);
    }
    const courier = state.estates?.[actor.owner]?.courier;
    if (courier && distance(actor, courier) === 1) healUnit(courier, abilities.heal.fraction, state);
  }
  actor.cooldowns[skill] = 1 + abilityCooldown(state, actor.owner, skill);
  if (killed && actor.hp > 0 && !actor.recoveryUsed && owns(state, actor.owner, 'recovery')) {
    const before = actor.hp;
    healUnit(actor, 0.5, state);
    actor.cooldowns[skill] = 0;
    actor.recoveryUsed = true;
    const healing = Math.round((actor.hp - before) * 10) / 10;
    if (state.combatCue) Object.assign(state.combatCue, { recovery: true, healing });
    state.lastEvent = 'Восстановление · ' + (healing ? '+' + healing + ' HP · ' : '') + 'навык снова готов.';
  }
  actor.usedAbilityThisTurn = true;
  actor.idleTurns = 0;
}
