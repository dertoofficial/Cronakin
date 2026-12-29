import { units, weaponFor } from '../data/units.js';
import { healingFactor, siegeDamage } from './siege.js';
import { owns } from './research.js';

// Keep combat at tenths of an HP even when a decimal arrives just below its
// intended value after floating-point subtraction.
const tenths = value => Math.floor(value * 10 + 1e-8);

export function attackDamage(state, actor, range = 1, baseDamage) {
  const bonus = actor.kind === 'bow' && actor.onWall ? 3 : 0;
  const spec = weaponFor(actor);
  const base = (baseDamage ?? (range > 1 ? spec.rangedDamage : undefined) ?? spec.damage ?? 0) + bonus;
  const magicPercent = units[actor.kind].group === 'Магия' && owns(state, actor.owner, 'magic') ? 110 : 100;
  const attackPercent = actor.attackBonusTurns > 0 ? 150 : 100;
  return Math.floor(base * magicPercent * attackPercent / 1000) / 10;
}

export function previewHit(target, damage) {
  const incoming = Math.max(0, tenths(damage) - (target.guarding ? 20 : 0));
  const shield = tenths(target.shield ?? 0);
  const resistance = target.shieldLevel >= 2 ? 2 : 1;
  const absorbed = Math.min(shield * resistance, incoming);
  const shieldLoss = Math.floor(absorbed / resistance);
  const hp = tenths(target.hp);
  const healthLoss = target.woodenShield && shield > 0 ? 0 : Math.min(hp, incoming - absorbed);
  return {
    damage: healthLoss / 10, remaining: (hp - healthLoss) / 10,
    shieldDamage: shieldLoss / 10, remainingShield: (shield - shieldLoss) / 10,
    // Only the extra half absorbed by resistance is reflected. Round the
    // final amount once, not the half-point before multiplying it by five.
    reflection: target.shieldLevel === 3 ? Math.floor(absorbed * 5 / 2) / 10 : 0,
  };
}

export function rewardKill(state, actor) {
  if (actor.hp <= 0) return;
  if (owns(state, actor.owner, 'attack')) actor.attackBonusPending = true;
  if (!actor.woodenShield && actor.shield > 0 && (actor.shieldLevel ?? 1) === 1 && owns(state, actor.owner, 'shield2')) actor.shieldLevel = 2;
}

function applyHit(state, target, hit) {
  target.hp = hit.remaining;
  if (hit.shieldDamage > 0) target.shield = hit.remainingShield;
  if (!hit.remainingShield) {
    delete target.woodenShield;
    if (hit.shieldDamage && target.shieldLevel === 2 && owns(state, target.owner, 'shield3')) {
      target.shield3Pending = true;
    }
    delete target.shieldLevel;
  }
  delete target.guarding;
}

// Siege damage can be blocked, but has no attacker for reflection or kill bonuses.
export function hitGarrison(state, unit) {
  applyHit(state, unit, previewHit(unit, siegeDamage(state, unit.owner)));
}

export function hitUnit(state, actor, target, damage) {
  const hit = previewHit(target, damage);
  const enemy = target.owner !== actor.owner;
  const killed = enemy && target.hp > 0 && !hit.remaining;
  applyHit(state, target, hit);
  if (enemy && hit.reflection && actor.hp > 0) {
    // Reflected damage is an impact, never a new attack or reflection chain.
    const reflected = previewHit(actor, hit.reflection);
    applyHit(state, actor, reflected);
    if (state.combatCue) {
      state.combatCue.reflections ??= [];
      state.combatCue.reflections.push({ from: { x: target.x, y: target.y },
        damage: reflected.damage, shieldDamage: reflected.shieldDamage });
    }
    if (!reflected.remaining) rewardKill(state, target);
  }
  if (killed) rewardKill(state, actor);
  return hit;
}

// Couriers count as living workers for attacks and healing, but aren't cards.
export const livingMaxHp = target => units[target.kind]?.hp ?? (target.kind === 'courier' ? 10 : 0);

export function alchemyHealing(state, actor, target, hit, availableHp) {
  if (actor.kind !== 'potion' || !owns(state, actor.owner, 'alchemy') || availableHp <= 0) return 0;
  const fresh = target.hp === livingMaxHp(target) && owns(state, actor.owner, 'freshPrey');
  const restored = Math.floor(tenths(hit.damage) * (fresh ? 1.5 : 1) * healingFactor(state));
  return Math.min(restored, tenths(units[actor.kind].hp - availableHp)) / 10;
}

export function healUnit(target, fraction, state) {
  const max = livingMaxHp(target);
  if (!max || target.hp <= 0) return;
  target.hp = Math.min(max * 10, tenths(target.hp) + tenths(max * fraction * (state ? healingFactor(state) : 1))) / 10;
}

export function finishCombatTurn(state, owner) {
  const defense = owns(state, owner, 'defense');
  for (const unit of state.units) {
    if (unit.owner !== owner || units[unit.kind].passive) continue;
    // Aim belongs to this turn only. An unused shot cannot make a later
    // counterattack ignore cover. Guard still lasts until the next own turn.
    delete unit.aimed;
    if (!defense) continue;
    unit.idleTurns = (unit.onWall || unit.spent || unit.unstoppableAction || unit.usedAbilityThisTurn || unit.shield > 0)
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
  if (unit.onWall || unit.woodenShield) {
    unit.idleTurns = 0;
  } else if (unit.idleTurns >= 2) {
    unit.shield = tenths(units[unit.kind].hp * 0.2) / 10;
    if (unit.shield3Pending) unit.shieldLevel = 3;
    else delete unit.shieldLevel;
    delete unit.shield3Pending;
    unit.idleTurns = 0;
  }
}
