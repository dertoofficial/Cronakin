import { units } from '../data/units.js';
import { owns } from './research.js';

// Keep combat at tenths of an HP even when a decimal arrives just below its
// intended value after floating-point subtraction.
const tenths = value => Math.floor(value * 10 + 1e-8);

export function attackDamage(state, actor, range = 1, baseDamage) {
  const bonus = actor.kind === 'bow' && actor.onWall ? 3 : 0;
  const spec = units[actor.kind];
  const base = (baseDamage ?? (range > 1 ? spec.rangedDamage : undefined) ?? spec.damage ?? 0) + bonus;
  const magicPercent = units[actor.kind].group === 'Магия' && owns(state, actor.owner, 'magic') ? 110 : 100;
  const attackPercent = actor.attackBonusTurns > 0 ? 150 : 100;
  return Math.floor(base * magicPercent * attackPercent / 1000) / 10;
}

export function previewHit(target, damage) {
  const incoming = Math.max(0, tenths(damage) - (target.guarding ? 10 : 0));
  const shield = tenths(target.shield ?? 0);
  const resistance = target.shieldLevel === 2 ? 2 : 1;
  const absorbed = Math.min(shield * resistance, incoming);
  const shieldLoss = Math.floor(absorbed / resistance);
  const hp = tenths(target.hp);
  const healthLoss = Math.min(hp, incoming - absorbed);
  return {
    damage: healthLoss / 10, remaining: (hp - healthLoss) / 10,
    shieldDamage: shieldLoss / 10, remainingShield: (shield - shieldLoss) / 10,
  };
}

export function hitUnit(state, actor, target, damage) {
  const hit = previewHit(target, damage);
  if (hit.remaining === 0 && target.hp > 0 && target.owner !== actor.owner) {
    if (owns(state, actor.owner, 'attack')) actor.attackBonusPending = true;
    if (actor.shield > 0 && owns(state, actor.owner, 'shield2')) actor.shieldLevel = 2;
  }
  target.hp = hit.remaining;
  if (hit.shieldDamage > 0) target.shield = hit.remainingShield;
  if (!hit.remainingShield) delete target.shieldLevel;
  delete target.guarding;
  return hit;
}

export function healUnit(target, fraction) {
  const max = units[target.kind].hp;
  target.hp = Math.min(max * 10, tenths(target.hp) + tenths(max * fraction)) / 10;
}

export function finishCombatTurn(state, owner) {
  if (!owns(state, owner, 'defense')) return;
  for (const unit of state.units) {
    if (unit.owner !== owner || units[unit.kind].passive) continue;
    unit.idleTurns = (unit.onWall || unit.spent || unit.usedAbilityThisTurn || unit.shield > 0)
      ? 0 : (unit.idleTurns ?? 0) + 1;
  }
}

export function startCombatTurn(unit) {
  delete unit.usedAbilityThisTurn;
  if (unit.attackBonusPending) {
    unit.attackBonusTurns = 2;
    delete unit.attackBonusPending;
  } else if (unit.attackBonusTurns > 0) {
    unit.attackBonusTurns--;
  }
  if (unit.onWall) {
    unit.idleTurns = 0;
  } else if (unit.idleTurns >= 2) {
    unit.shield = tenths(units[unit.kind].hp * 0.2) / 10;
    delete unit.shieldLevel;
    unit.idleTurns = 0;
  }
}
