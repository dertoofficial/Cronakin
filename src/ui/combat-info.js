import { units } from '../data/units.js';
import { attackDamage } from '../game/combat.js';
import { minerYield, owns } from '../game/research.js';
import { minerTenure } from '../game/match.js';
import { createStatIcon } from './stat-icons.js';

const numbers = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
export const points = value => numbers.format(value);

export function forecastFor(action) {
  if (action?.marker === 'splash') return 'Зона 3 × 3 · центр ' + points(action.rawDamage) + ' HP · вокруг ' +
    points(action.splashDamage) + ' HP';
  if (action?.marker !== 'attack') return '';
  if (action.wall != null) return 'Удар по стене · −' + points(action.damage) + ' HP · останется ' + points(action.remaining) + ' HP';
  const losses = [];
  if (action.shieldDamage > 0) losses.push('Щит −' + points(action.shieldDamage));
  if (action.damage > 0 || !losses.length) losses.push('−' + points(action.damage ?? 0) + ' HP');
  if (action.healing > 0) losses.push('лечение +' + points(action.healing) + ' HP');
  return (action.repeatAttack ? 'Натиск · ' : '') + losses.join(' · ') + ' · останется ' + points(action.remaining) + ' HP' +
    (action.miss ? ' при попадании · промах ' + action.miss + '%' : '') +
    (action.counterRisk ? ' · возможна контратака' : '');
}

function shieldStatus(unit) {
  return (unit.shieldLevel === 2 ? 'Щит II · защита 50% · ' : 'Щит I · ') + points(unit.shield) + ' прочности';
}

function attackStatus(unit) {
  if (unit.attackBonusTurns > 0) {
    const time = 'осталось ' + unit.attackBonusTurns + (unit.attackBonusTurns === 1 ? ' ход' : ' хода');
    return 'Атака +50% · ' + (unit.attackBonusPending ? 'обновится в следующий ход' : time);
  }
  if (unit.attackBonusPending) return 'Атака +50% со следующего хода';
  return '';
}

function fighterEffects(state, unit) {
  const effects = [];
  const add = (type, label, waiting = false) => effects.push({ type, label, waiting });
  const researched = id => owns(state, unit.owner, id);
  if (units[unit.kind].passive) {
    if (unit.kind === 'miner' && researched('economy')) add('magic', 'Экономика · добыча ×2');
    return effects;
  }
  if (unit.shield > 0) {
    add('defense', shieldStatus(unit));
    if (unit.shieldLevel !== 2 && researched('shield2')) add('defense', 'Щит II · после убийства с этим щитом', true);
  } else if (unit.onWall && researched('defense')) {
    add('ritual', 'Щит I · отсчёт только на земле', true);
  } else if (researched('defense')) {
    const quiet = !unit.spent && !unit.usedAbilityThisTurn;
    const turns = Math.max(0, 2 - (unit.idleTurns || 0));
    add('ritual', quiet ? (turns ? 'До щита I · ходов покоя: ' + turns : 'Щит I в начале своего хода')
      : 'Щит I · отсчёт начнётся заново', true);
  }
  if (unit.guarding) add('defense', 'Стойка · −1 урона от следующего удара');
  if (unit.aimed && !unit.spent) add('attack', 'Прицел · стрела пройдёт через укрытие');
  if (researched('counterattack')) {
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
  if (researched('onslaught')) {
    if (unit.onslaughtTargetId != null) {
      const target = state.units.find(other => other.id === unit.onslaughtTargetId);
      if (target) add('attack', 'Натиск · ещё один удар по цели «' + units[target.kind].name + '»');
    } else if (!unit.spent) add('attack', 'Натиск · повтор при 50% HP цели и выше', true);
  }
  if (units[unit.kind].group === 'Магия') {
    if (researched('magic')) add('magic', 'Магия · урон +10%');
    if (researched('alchemy')) add('magic', 'Алхимия · обычное зелье лечит на снятые HP');
    if (researched('magicReserve')) add('magic', 'Магический запас · перезарядка −1 ход');
  }
  return effects;
}

export function unitCondition(state, unit) {
  return fighterEffects(state, unit).filter(effect => !effect.waiting).map(effect => effect.label).join(' · ');
}

export function showFighterStats(container, state, unit) {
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
    addStat('income', 'Доход', '+' + minerYield(state, unit.owner));
    addStat('time', 'Начислений', String(minerTenure - unit.worked));
  } else {
    const base = points(attackDamage(state, unit));
    addStat('damage', 'Урон', spec.rangedDamage ? base + ' / ' + points(attackDamage(state, unit, 2)) : base);
    addStat('range', 'Дистанция', spec.range === 1 ? '1' : '1–' + spec.range);
  }
  const fragments = [role, stats];

  const effects = fighterEffects(state, unit);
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
