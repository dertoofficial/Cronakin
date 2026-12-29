import { assetList, shiftLength, towers } from '../game/infrastructure.js';
import { thrones } from '../map/board.js';
import { playSpellArt } from './spell-art.js';

const magnitude = new Intl.NumberFormat('ru', { maximumFractionDigits: 2 });
const sign = value => (value > 0 ? '+' : '−') + magnitude.format(Math.abs(value));

export function animateBattleChanges(layer, previous, current, earlier, place, makeSprite, reduceMotion, shieldLanded = false) {
  if (!previous || previous === current) return;
  const survivors = new Set();
  const action = current.combatCue;
  const newStrike = action && action.seq !== previous.combatCue?.seq;
  let impactDelay = 0;
  // A room may send the same snapshot several times. Animate each action once.
  if (!reduceMotion && newStrike && !shieldLanded) {
    const healed = (action.kind === 'heal' || action.kind === 'self')
      ? current.units.filter(unit => unit.hp > (earlier.get(unit.id)?.hp ?? unit.hp))
      : [];
    if (action.kind === 'heal') {
      for (const asset of assetList(current)) {
        if (asset.kind === 'courier' && asset.hp > previous.estates?.[asset.owner]?.courier?.hp) healed.push(asset);
      }
    }
    impactDelay = playSpellArt(layer, action, healed);
  }

  function cue(cell, type, label = '', delay = 0) {
    const effect = document.createElement('span');
    effect.className = 'battle-effect ' + type;
    if (label) effect.textContent = label;
    if (delay) effect.style.animationDelay = delay + 'ms';
    place(effect, cell);
    layer.append(effect);
    setTimeout(() => effect.remove(), 1000 + delay);
    return effect;
  }

  if (newStrike && action.repeatAttack && !action.blocked) {
    if (reduceMotion) cue(action.from, 'onslaught', 'Повторный удар');
    else cue(action.to, 'onslaught-strike', '', impactDelay);
  }
  if (newStrike && action.counterattack) cue(action.from, 'counter-strike', 'Контратака', impactDelay);

  if (newStrike) {
    if (action.reflections?.length) cue(action.from, 'shield-upgrade', 'Отражение', impactDelay + 120).classList.add('second-line');
    if (action.momentum) cue(action.to, 'attack-bonus', 'Штурм +1', impactDelay);
    if (action.support) cue(action.from, 'attack-bonus', 'Поддержка');
    if (action.recovery) cue(action.from, 'onslaught', 'Навык готов', impactDelay).classList.add('second-line');
    if (action.unstoppable) cue(action.from, 'onslaught', 'Ещё действие', impactDelay);
  }
  for (const old of assetList(previous)) {
    const next = current.estates?.[old.owner]?.[old.kind];
    if (!next && old.kind === 'site' && current.estates?.[old.owner]?.expanded) cue(old, 'recovery', '+3 места');
    else if (!next || next.hp < old.hp) cue(old, 'damage', next ? sign(next.hp - old.hp) : 'Потеря', impactDelay);
    else if (next.hp > old.hp) cue(next, 'recovery', sign(next.hp - old.hp) + ' HP', impactDelay);
  }
  for (const unit of current.units) {
    survivors.add(unit.id);
    const old = earlier.get(unit.id);
    if (!old && !reduceMotion) cue(unit, 'arrival');
    if (!old) continue;
    const delta = unit.hp - old.hp;
    const shieldDelta = (unit.shield ?? 0) - (old.shield ?? 0);
    const leech = delta > 0 && newStrike && action.actorId === unit.id && action.healing > 0;
    if (leech) cue(unit, 'alchemy-recovery', sign(delta) + ' HP', impactDelay);
    else if (delta) cue(unit, delta > 0 ? 'recovery' : 'damage', sign(delta), delta < 0 ? impactDelay : 0);
    if (unit.inspired && !old.inspired) cue(unit, 'recovery', '+1 ход');
    if (unit.shieldLevel === 3 && old.shieldLevel !== 3) cue(unit, 'shield-upgrade', 'Щит III');
    else if (unit.shieldLevel === 2 && old.shieldLevel !== 2) {
      cue(unit, 'shield-upgrade', 'Щит II', impactDelay).classList.toggle('second-line', Boolean(leech));
    } else if (shieldDelta > 0) cue(unit, 'shield-gain', 'Щит I');
    if (unit.onslaughtTargetId != null && unit.onslaughtTargetId !== old.onslaughtTargetId) {
      cue(unit, 'onslaught', 'Натиск', impactDelay).classList.toggle('second-line', Boolean(leech));
    }
    if (shieldDelta < 0) {
      const effect = cue(unit, 'shield-hit', old.woodenShield && !unit.woodenShield ? 'Щит разбит' : 'Щит ' + sign(shieldDelta), impactDelay);
      effect.classList.toggle('second-line', delta !== 0);
    }
    if (!old.attackBonusTurns && unit.attackBonusTurns > 0) cue(unit, 'attack-bonus', 'Урон +50%');
    if (reduceMotion && !old.guarding && unit.guarding) cue(unit, 'stance', 'Щит');
    if (reduceMotion && !old.aimed && unit.aimed) cue(unit, 'stance', 'Прицел');
  }

  if (!reduceMotion) {
    for (const old of previous.units) {
      if (survivors.has(old.id)) continue;
      const retired = old.kind === 'miner' && old.worked >= shiftLength(old) - 1 &&
        previous.turn !== current.turn && old.owner === current.turn;
      if (retired) {
        const walker = document.createElement('span');
        walker.className = 'returning-miner';
        const miner = makeSprite(old.kind, old.owner);
        miner.dataset.motion = 'walk';
        walker.append(miner);
        place(walker, old);
        const start = { left: walker.style.left, top: walker.style.top };
        place(walker, towers(old.owner)[0]);
        if (parseFloat(walker.style.left) < parseFloat(start.left)) miner.style.scale = '-1 1';
        layer.append(walker);
        const end = { left: walker.style.left, top: walker.style.top };
        const trip = walker.animate([{ ...start }, { ...end, scale:.85, offset:.89 },
          { ...end, opacity:0, scale:.28 }], { duration:1450, delay:old.x * 105, easing:'ease-in-out', fill:'both' });
        trip.onfinish = trip.oncancel = () => walker.remove();
      } else cue(old, 'defeat', '', impactDelay).append(makeSprite(old.kind, old.owner));
    }
  }
  for (const owner of [0, 1]) {
    const delta = current.walls[owner] - previous.walls[owner];
    if (delta < 0) {
      const cell = current.impactCell ?? { x: 9, y: owner === 0 ? 4 : 15 };
      cue(cell, current.walls[owner] ? 'damage' : 'breach', current.walls[owner] ? sign(delta) : 'Пролом', impactDelay);
    }
    if (current.holds[owner] > previous.holds[owner]) cue(thrones[1 - owner], 'capture');
  }
}
