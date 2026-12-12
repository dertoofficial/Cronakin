import { minerTenure } from '../game/match.js';
import { thrones } from '../map/board.js';
import { playSpellArt } from './spell-art.js';

const magnitude = new Intl.NumberFormat('ru', { maximumFractionDigits: 2 });
const sign = value => (value > 0 ? '+' : '−') + magnitude.format(Math.abs(value));

export function animateBattleChanges(layer, previous, current, earlier, place, makeSprite, reduceMotion) {
  if (!previous || previous === current) return;
  const survivors = new Set();
  const action = current.combatCue;
  const newStrike = action && action.seq !== previous.combatCue?.seq;
  let impactDelay = 0;
  // A room may send the same snapshot several times. Animate each action once.
  if (!reduceMotion && newStrike) {
    const healed = (action.kind === 'heal' || action.kind === 'self')
      ? current.units.filter(unit => unit.hp > (earlier.get(unit.id)?.hp ?? unit.hp))
      : [];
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
    if (unit.shieldLevel === 2 && old.shieldLevel !== 2) {
      cue(unit, 'shield-upgrade', 'Щит II', impactDelay).classList.toggle('second-line', Boolean(leech));
    } else if (shieldDelta > 0) cue(unit, 'shield-gain', 'Щит I');
    if (unit.onslaughtTargetId != null && unit.onslaughtTargetId !== old.onslaughtTargetId) {
      cue(unit, 'onslaught', 'Натиск', impactDelay).classList.toggle('second-line', Boolean(leech));
    }
    if (shieldDelta < 0) {
      const effect = cue(unit, 'shield-hit', 'Щит ' + sign(shieldDelta), impactDelay);
      effect.classList.toggle('second-line', delta !== 0);
    }
    if (!old.attackBonusTurns && unit.attackBonusTurns > 0) cue(unit, 'attack-bonus', 'Урон +50%');
    if (reduceMotion && !old.guarding && unit.guarding) cue(unit, 'stance', 'Щит');
    if (reduceMotion && !old.aimed && unit.aimed) cue(unit, 'stance', 'Прицел');
  }

  if (!reduceMotion) {
    for (const old of previous.units) {
      if (survivors.has(old.id)) continue;
      const retired = old.kind === 'miner' && old.worked >= minerTenure - 1 &&
        previous.turn !== current.turn && old.owner === current.turn;
      const effect = cue(old, retired ? 'retreat' : 'defeat', '', retired ? 0 : impactDelay);
      effect.append(makeSprite(old.kind, old.owner));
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
