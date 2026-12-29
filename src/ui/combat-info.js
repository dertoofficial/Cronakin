import { units } from '../data/units.js';
import { attackDamage } from '../game/combat.js';
import { healingFactor } from '../game/siege.js';
import { minerYield, owns } from '../game/research.js';
import { estate, houses, miningPaused, shiftLength } from '../game/infrastructure.js';
import { createStatIcon } from './stat-icons.js';

const numbers = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
export const points = value => numbers.format(value);

export function forecastFor(action) {
  if (action?.marker === 'splash') return 'Зона 3 × 3 · центр ' + points(action.rawDamage) + ' HP · вокруг ' +
    points(action.splashDamage) + ' HP';
  if (action?.marker !== 'attack') return '';
  if (action.disrupt) return 'Работы остановятся после одного удара';
  if (action.wall != null) return (action.momentum ? 'Штурм +1' : 'Удар по стене') + (action.support ? ' · раскрытие казармы' : '') +
    ' · −' + points(action.damage) + ' HP · останется ' + points(action.remaining) + ' HP' +
    (action.miss ? ' при попадании · промах ' + points(action.miss) + '%' : '');
  const losses = [];
  if (action.breaksWoodenShield) losses.push('Щит сломается · Страж перейдёт в рукопашную');
  else if (action.shieldDamage > 0) losses.push('Щит −' + points(action.shieldDamage));
  if (action.damage > 0 || !losses.length) losses.push('−' + points(action.damage ?? 0) + ' HP');
  if (action.healing > 0) losses.push('лечение +' + points(action.healing) + ' HP');
  if (action.support) losses.push('дальний выстрел раскроет казарму');
  if (action.grantsAction) losses.push('дополнительное действие');
  if (action.reflectedDamage) losses.push('отражение −' + points(action.reflectedDamage) + ' HP');
  if (action.reflectedShieldDamage) losses.push('по своему щиту −' + points(action.reflectedShieldDamage));
  return (action.repeatAttack ? 'Натиск · ' : '') + losses.join(' · ') + ' · останется ' + points(action.remaining) + ' HP' +
    (action.miss ? ' при попадании · промах ' + action.miss + '%' : '') +
    (action.counterRisk ? ' · возможна контратака' : '');
}

function shieldStatus(unit) {
  if (unit.woodenShield) return 'Деревянный щит · ' + points(unit.shield) + '/' + units.guard.equipmentHp + ' HP · при поломке поглотит весь удар';
  return (unit.shieldLevel === 3 ? 'Щит III · защита 50% и отражение ×5 · ' : unit.shieldLevel === 2 ? 'Щит II · защита 50% · ' : 'Щит I · ') + points(unit.shield) + ' прочности';
}

function attackStatus(unit) {
  if (unit.attackBonusTurns > 0) {
    const time = 'осталось ' + unit.attackBonusTurns + (unit.attackBonusTurns === 1 ? ' ход' : ' хода');
    return 'Атака +50% · ' + (unit.attackBonusPending ? 'обновится в следующий ход' : time);
  }
  if (unit.attackBonusPending) return 'Атака +50% со следующего хода';
  return '';
}

function fighterEffects(state, unit, viewer) {
  const effects = [];
  const add = (type, label, waiting = false) => effects.push({ type, label, waiting });
  const researched = id => owns(state, unit.owner, id);
  if (units[unit.kind].passive) {
    if (unit.inspired) add('magic', 'Командный дух · смена продлена на ход');
    if (miningPaused(state, unit.owner)) add('ritual', 'Стройка · добыча приостановлена');
    if (unit.kind === 'miner' && researched('economy')) add('magic', 'Экономика · добыча ×2');
    return effects;
  }
  if (unit.shield3Pending) add('defense', 'Следующий щит сразу получит III уровень');
  if (viewer === unit.owner && unit.kind === 'bow' && researched('hiddenSupport') && houses(state, unit.owner).some(h => h.reserve?.length)) {
    const used = estate(state, unit.owner).shotTurn === state.turnNumber;
    add('attack', used ? 'Скрытая поддержка · выстрел использован' : 'Скрытая поддержка · один выстрел на 3 клетки', used);
  }
  if (unit.shield > 0) {
    add('defense', shieldStatus(unit));
    if (!unit.woodenShield && !unit.shieldLevel && researched('shield2')) add('defense', 'Щит II · после убийства с этим щитом', true);
  } else if (unit.onWall && researched('defense')) {
    add('ritual', 'Щит I · отсчёт только на земле', true);
  } else if (researched('defense')) {
    const quiet = !unit.spent && !unit.usedAbilityThisTurn;
    const turns = Math.max(0, 2 - (unit.idleTurns || 0));
    add('ritual', quiet ? (turns ? 'До щита I · ходов покоя: ' + turns : 'Щит I в начале своего хода')
      : 'Щит I · отсчёт начнётся заново', true);
  }
  if (unit.guarding) add('defense', 'Стойка · −2 урона от следующего удара');
  if (unit.aimed && !unit.spent) add('attack', 'Прицел · стрела пройдёт через укрытие');
  if (researched('revenge')) add('attack', 'Месть · ответ на каждую подходящую атаку');
  else if (researched('counterattack')) {
    const used = unit.owner !== state.turn && unit.counterattackTurn === state.turnNumber;
    add('attack', used ? 'Контратака · уже использована' : 'Контратака · ответ раз за ход противника', used);
  }
  if (unit.kind === 'bow' && researched('borderArchers') && state.walls[unit.owner] > 0) {
    if (unit.onWall) add('attack', 'Пограничные стрелки · урон стрел +3');
    else add('defense', 'Пограничные стрелки · +3 к урону после подъёма на пост', true);
  }
  if (unit.attackBonusTurns > 0 || unit.attackBonusPending) {
    add('attack', attackStatus(unit), !unit.attackBonusTurns);
  } else if (researched('attack')) {
    add('attack', 'Атака · после убийства урон +50% на два хода', true);
  }
  if (unit.unstoppableAction) add('attack', 'Неудержимость · ещё одно действие без повтора');
  else if (researched('onslaught')) {
    if (unit.onslaughtTargetId != null) {
      const target = state.units.find(other => other.id === unit.onslaughtTargetId);
      if (target) add('attack', 'Натиск · ещё один удар по цели «' + units[target.kind].name + '»');
      else if (estate(state, 1 - unit.owner).courier?.id === unit.onslaughtTargetId) add('attack', 'Натиск · повтор по маноносителю');
    } else if (!unit.spent) add('attack', researched('unstoppable') ? 'Неудержимость · повтор при 25% HP и выше, за добивание — действие' : 'Натиск · повтор при 50% HP цели и выше', true);
  }
  if (units[unit.kind].group === 'Магия') {
    if (researched('magic')) add('magic', 'Магия · урон +10%');
    if (researched('alchemy')) add('magic', 'Алхимия · обычное зелье лечит на снятые HP');
    if (researched('freshPrey')) add('magic', 'Свежая добыча · лечение ×1,5 от цели с полным здоровьем');
    if (researched('recovery')) add('magic', unit.recoveryUsed ? 'Восстановление · использовано' : 'Восстановление · за убийство навыком +' + (50 * healingFactor(state)).toLocaleString('ru') + '% HP и повтор раз за жизнь', Boolean(unit.recoveryUsed));
    if (researched('magicReserve')) add('magic', 'Магический запас · перезарядка −1 ход');
  }
  return effects;
}

export function unitCondition(state, unit, viewer = state.turn) {
  return fighterEffects(state, unit, viewer).filter(effect => !effect.waiting).map(effect => effect.label).join(' · ');
}

export function showFighterStats(container, state, unit, viewer = state.turn) {
  const spec = units[unit.kind];
  const role = document.createElement('p');
  role.className = 'fighter-class';
  role.textContent = spec.group;
  const stats = document.createElement('dl');
  stats.className = 'fighter-stats';
  function addStat(key, name, value) {
    const row = document.createElement('div');
    const label = document.createElement('dt');
    const number = document.createElement('dd');
    row.title = name + ' · ' + value;
    label.append(createStatIcon(key), document.createTextNode(name));
    number.textContent = value;
    row.append(label, number);
    stats.append(row);
  }
  addStat('health', 'Здоровье', points(unit.hp) + '/' + spec.hp);
  if (spec.passive) {
    addStat('income', 'Доход', state.blockade === unit.owner ? 'Блокада · 1 на всех' : miningPaused(state, unit.owner) ? 'Пауза' : '+' + minerYield(state, unit.owner));
    addStat('time', 'Начислений', String(shiftLength(unit) - unit.worked));
  } else {
    const base = points(attackDamage(state, unit));
    addStat('damage', 'Урон', spec.rangedDamage ? base + ' / ' + points(attackDamage(state, unit, 2)) : base);
    addStat('range', 'Дистанция', unit.kind === 'guard' && !unit.woodenShield ? '1–2' : spec.range === 1 ? '1' : '1–' + spec.range);
    if (unit.kind === 'guard') addStat('durability', 'Прочность удара', (unit.woodenShield ? spec.strength : spec.unarmed.strength) + '%');
  }
  const fragments = [role, stats];

  const effects = fighterEffects(state, unit, viewer);
  for (const waiting of [false, true]) {
    const group = effects.filter(effect => effect.waiting === waiting);
    if (!group.length) continue;
    const label = document.createElement('span');
    label.className = 'fighter-effects-heading';
    label.textContent = waiting ? 'При выполнении условия' : 'Действует';
    fragments.push(label);
    for (const { type, label } of group) {
      const tag = document.createElement('span');
      tag.className = 'fighter-trait ' + type;
      tag.textContent = label;
      fragments.push(tag);
    }
  }
  container.replaceChildren(...fragments);
}
